import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Material } from '@babylonjs/core/Materials/material';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Constants } from '@babylonjs/core/Engines/constants';
import '@babylonjs/core/Engines/Extensions/engine.rawTexture';
import type { Scene } from '@babylonjs/core/scene';
import type { GraphicsQuality } from './graphicsQuality';
import type { SensoryLevel } from '../travel/comfort';
import { ObservatoryLightShimmer } from './ObservatoryLightShimmer';
import { ObservatoryTrafficLights } from './ObservatoryTrafficLights';

export const observatoryNight = (night: number) => {
  const n = Math.max(0, Math.min(1, night));
  return { emission: n * 3.8, bloom: n * .42, windows: n * 3.8, enabled: n > .01 };
};

type Rgb = readonly [number, number, number];
/** The tower windows sit near the origin; glows are turned toward them once at load. */
export const OBSERVATORY_EYE = new Vector3(0, 1.5, -10);
export const STREET_LIGHT_LIMIT = 14000, ROOF_LIGHT_LIMIT = 500;
/** One fixture type per street run: older sodium, warm LED, neutral LED. */
const FIXTURES: readonly Rgb[] = [[1, .58, .24], [1, .76, .46], [.96, .9, .8]];
const ROOF: readonly Rgb[] = [[1, .86, .66], [.94, .9, .82]];

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Seeds come from the place itself, so every visit shows the same streets. */
const seedAt = (x: number, z: number, salt = 0) => (Math.imul(Math.round(x * 4) + salt, 73856093) ^ Math.imul(Math.round(z * 4) - salt, 19349663)) >>> 0;
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Distant light dims through the evening haze. */
const haze = (distance: number) => 1 - .38 * smooth(1800, 5600, distance);
/** World size of roughly one screen pixel in the window view. */
const pixel = (distance: number) => distance * .00105;

/** Two soft profiles in one 64×32 texture made at load: a lamp core and a wide street pool. */
function lightProfiles(scene: Scene) {
  const data = new Uint8Array(64 * 32 * 4);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) {
    const u = (x % 32 + .5) / 16 - 1, v = (y + .5) / 16 - 1, r2 = u * u + v * v, edge = 1 - smooth(.72, 1, Math.sqrt(r2));
    const value = (x < 32 ? .82 * Math.exp(-r2 * 16) + .18 * Math.exp(-r2 * 3.4) : Math.exp(-r2 * 3.2)) * edge;
    const i = (y * 64 + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = Math.round(value * 255); data[i + 3] = 255;
  }
  const texture = RawTexture.CreateRGBATexture(data, 64, 32, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.name = 'Observatory street light profiles';
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  return texture;
}

/** Street light for the north view, laid once on the existing Road and Roof geometry: lamp
 * heads along the kerbs turned toward the tower, soft pools that join into lit streets, sparse
 * a few rooftop lamps. Sparse shader glints and one batched moving traffic mesh remain in
 * standard quality. No real lights, shadows, or asset downloads. */
export class ObservatoryNightLights {
  readonly mesh: Mesh;
  readonly traffic: ObservatoryTrafficLights;
  readonly counts = { lamps: 0, pools: 0, vehicles: 0, roofs: 0 };
  private material: StandardMaterial;
  private shimmer: ObservatoryLightShimmer;
  private seconds = 0;
  private lastTime = -1;
  private lastQuality?: GraphicsQuality;
  private lastMotion = -1;
  private enabled = false;
  get animationSeconds() { return this.seconds; }
  constructor(scene: Scene, city: AbstractMesh[]) {
    const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [], pulses: number[] = [];
    const taken = new Set<string>();
    const streetFull = () => this.counts.lamps + this.counts.pools + this.counts.vehicles >= STREET_LIGHT_LIMIT;
    const quad = (corners: Vector3[], color: Rgb, gain: number, profile: 0 | 1, phase = 0, strength = 0) => {
      const i = positions.length / 3;
      corners.forEach((corner, k) => {
        positions.push(corner.x, corner.y, corner.z);
        colors.push(color[0] * gain, color[1] * gain, color[2] * gain, 1);
        pulses.push(phase, strength);
        uvs.push(profile * .5 + (k === 1 || k === 2 ? .5 : 0), k > 1 ? 1 : 0);
      });
      indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    // Lifted so the ground never cuts off the lower half of a glow facing the tower.
    const glow = (p: Vector3, radius: number, color: Rgb, gain: number, lift: number) => {
      const centre = new Vector3(p.x, p.y + Math.max(lift, radius * 1.05), p.z);
      const toEye = OBSERVATORY_EYE.subtract(centre).normalize();
      const right = Vector3.Cross(Vector3.Up(), toEye).normalize().scaleInPlace(radius), up = Vector3.Cross(toEye, right);
      const phase = random(seedAt(p.x, p.z, 18))();
      quad([centre.subtract(right).subtractInPlace(up), centre.add(right).subtractInPlace(up), centre.add(right).addInPlace(up), centre.subtract(right).addInPlace(up)], color, gain, 0, phase, phase < .22 ? .55 : .035);
    };
    // Lies on the carriageway; neighbouring pools overlap into one continuously lit street.
    const pool = (p: Vector3, along: Vector3, across: Vector3, color: Rgb, gain: number) => {
      const centre = new Vector3(p.x, p.y + 1.4, p.z);
      quad([centre.subtract(along).subtractInPlace(across), centre.add(along).subtractInPlace(across), centre.add(along).addInPlace(across), centre.subtract(along).addInPlace(across)], color, gain, 1);
    };
    for (const mesh of city) {
      const name = mesh.material?.name;
      if (name !== 'Road' && name !== 'Roof') continue;
      const vertices = mesh.getVerticesData(VertexBuffer.PositionKind), faces = mesh.getIndices();
      if (!vertices || !faces) continue;
      const world = mesh.computeWorldMatrix(true);
      const at = (i: number) => Vector3.TransformCoordinates(Vector3.FromArray(vertices, i * 3), world);
      if (name === 'Roof') {
        // A few lamps on horizontal roof caps; never light whole roofs.
        for (let f = 0; f + 2 < faces.length && this.counts.roofs < ROOF_LIGHT_LIMIT; f += 3) {
          const a = at(faces[f]), b = at(faces[f + 1]), c = at(faces[f + 2]);
          if (Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y) > .1) continue;
          const roof = a.addInPlace(b).addInPlace(c).scaleInPlace(1 / 3), distance = Math.hypot(roof.x, roof.z), rand = random(seedAt(roof.x, roof.z, 7));
          if (distance < 200 || distance > 7500 || rand() > .03) continue;
          glow(roof, Math.max(.5, pixel(distance) * 1.5), ROOF[rand() < .7 ? 0 : 1], (.55 + rand() * .35) * haze(distance), 0);
          this.counts.roofs++;
        }
        continue;
      }
      let previousEnd: Vector3 | undefined, fixture = FIXTURES[1], kerb = 1, lampAt = 0, poolAt = 0;
      // Exported roads are one quad per OSM segment in way order: (a,b,c), (a,c,d). Spacing carries
      // across joined segments so short curved segments never bunch lights at their joints.
      for (let f = 0; f + 5 < faces.length && !streetFull(); f += 6) {
        if (faces[f] !== faces[f + 3] || faces[f + 2] !== faces[f + 4]) continue;
        const a = at(faces[f]), b = at(faces[f + 1]), c = at(faces[f + 2]), d = at(faces[f + 5]);
        const start = a.add(b).scaleInPlace(.5), end = d.add(c).scaleInPlace(.5);
        const length = Vector3.Distance(start, end), width = Vector3.Distance(a, b);
        // Joined segments share a node but not an exact height, since each kerb samples the terrain.
        const continued = !!previousEnd && Math.hypot(previousEnd.x - start.x, previousEnd.z - start.z) < .5;
        previousEnd = end;
        const mid = start.add(end).scaleInPlace(.5), distance = Math.hypot(mid.x, mid.z);
        if (length < .2 || width < 4 || distance < 200 || distance > 7500) continue;
        const rand = random(seedAt(start.x, start.z, f));
        const major = width >= 14, busy = width >= 9.5;
        const spacing = major ? 34 : busy ? 38 : width >= 6.5 ? 46 : 60;
        const poolSpacing = (major ? 26 : busy ? 30 : 40) * (distance > 4200 ? 1.6 : 1);
        if (!continued) {
          // A street keeps one fixture type; neighbouring districts differ.
          const pick = random(seedAt(Math.floor(mid.x / 380), Math.floor(mid.z / 380), Math.round(width)))();
          fixture = FIXTURES[pick < (major ? .28 : .42) ? 0 : pick < (major ? .8 : .88) ? 1 : 2];
          kerb = rand() < .5 ? -1 : 1;
          lampAt = rand() * spacing; poolAt = rand() * poolSpacing;
        }
        const dir = end.subtract(start).normalize(), side = a.subtract(b).normalize();
        const half = width / 2, fade = haze(distance), size = pixel(distance);
        const thinning = distance > 4600 ? .5 : distance > 3300 ? .3 : 0;
        // Busy streets alternate kerbs at half spacing, so each kerb keeps the full spacing.
        for (; lampAt < length; lampAt += (busy ? spacing / 2 : spacing) * (.8 + rand() * .4)) {
          if (busy) kerb = -kerb;
          if (rand() < .07 + thinning || streetFull()) continue;
          const p = start.add(dir.scale(lampAt)).addInPlace(side.scale(kerb * (half + .8)));
          const key = `${Math.round(p.x / 5)},${Math.round(p.z / 5)}`;
          if (taken.has(key)) continue;
          taken.add(key);
          glow(p, Math.max(.5, size * (major ? 2 : 1.75) * (.85 + rand() * .3)), fixture, (.78 + rand() * .42) * fade * (major ? 1.15 : busy ? 1 : .8), 7);
          this.counts.lamps++;
        }
        lampAt -= length;
        for (; poolAt < length && !streetFull(); poolAt += poolSpacing * (.85 + rand() * .3)) {
          pool(start.add(dir.scale(poolAt)), dir.scale(poolSpacing * .78), side.scale(half * .95 + 3), fixture, (major ? .3 : busy ? .24 : .16) * fade * (.8 + rand() * .4));
          this.counts.pools++;
        }
        poolAt -= length;
      }
    }
    this.mesh = new Mesh('Observatory street and rooftop lights', scene);
    const data = new VertexData();
    data.positions = positions; data.indices = indices; data.colors = colors; data.uvs = uvs;
    data.applyToMesh(this.mesh);
    this.mesh.setVerticesData('nightPulse', pulses, false, 2);
    this.material = new StandardMaterial('Observatory street light glow', scene);
    this.material.disableLighting = true;
    this.material.backFaceCulling = false;
    this.material.useLogarithmicDepth = true;
    // Added light must not also add fog colour; the haze is already in the vertex colours.
    this.material.fogEnabled = false;
    this.material.diffuseTexture = lightProfiles(scene);
    this.material.transparencyMode = Material.MATERIAL_ALPHABLEND;
    this.material.alphaMode = Constants.ALPHA_ONEONE;
    this.material.disableDepthWrite = true;
    this.shimmer = new ObservatoryLightShimmer(this.material);
    this.mesh.material = this.material;
    this.mesh.isPickable = false;
    this.mesh.freezeWorldMatrix();
    this.traffic = new ObservatoryTrafficLights(scene, city, this.material);
    this.counts.vehicles = this.traffic.vehicles.length;
    this.update(0);
  }
  update(night: number) {
    const light = observatoryNight(night), level = Math.min(1, light.emission);
    this.enabled = light.enabled;
    this.mesh.setEnabled(light.enabled);
    this.traffic.setNight(light.enabled);
    this.material.emissiveColor.set(level, level, level);
  }
  animate(dt: number, quality: GraphicsQuality, sensory: SensoryLevel = 'full', paused = false) {
    if (!this.enabled) return;
    const motion = sensory === 'off' ? 0 : sensory === 'reduced' ? .25 : 1;
    if (!paused) this.seconds += Math.max(0, Math.min(.15, dt)) * (motion === 0 ? 0 : sensory === 'reduced' ? .6 : 1);
    if (this.lastTime === this.seconds && this.lastQuality === quality && this.lastMotion === motion) return;
    this.shimmer.seconds = this.seconds; this.shimmer.strength = motion;
    this.traffic.update(this.seconds, quality, motion);
    this.lastTime = this.seconds; this.lastQuality = quality; this.lastMotion = motion;
  }
}
