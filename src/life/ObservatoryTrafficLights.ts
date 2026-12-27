import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { GraphicsQuality } from './graphicsQuality';

export const OBSERVATORY_TRAFFIC_BUDGET = { standard: 420, high: 720 } as const;
type Point = readonly [number, number, number];
type Segment = { start: Point; end: Point; from: number; length: number; dx: number; dz: number; width: number };
export type NightTrafficRoute = { segments: Segment[]; length: number; seed: number };
type Vehicle = { route: NightTrafficRoute; offset: number; speed: number; lane: number; phase: number };
type TrafficSample = { x: number; y: number; z: number; dx: number; dz: number; fade: number };
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const random = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** OSM way order defines continuous runs. Never draw a shortcut between unrelated streets. */
export function observatoryTrafficRoutes(city: AbstractMesh[]): NightTrafficRoute[] {
  const routes: NightTrafficRoute[] = [];
  for (const mesh of city) {
    if (mesh.material?.name !== 'Road') continue;
    const vertices = mesh.getVerticesData(VertexBuffer.PositionKind), faces = mesh.getIndices();
    if (!vertices || !faces) continue;
    const matrix = mesh.computeWorldMatrix(true);
    const at = (i: number) => Vector3.TransformCoordinates(Vector3.FromArray(vertices, i * 3), matrix);
    let route: NightTrafficRoute | undefined;
    for (let f = 0; f + 5 < faces.length; f += 6) {
      if (faces[f] !== faces[f + 3] || faces[f + 2] !== faces[f + 4]) { route = undefined; continue; }
      const a = at(faces[f]), b = at(faces[f + 1]), c = at(faces[f + 2]), d = at(faces[f + 5]);
      const start = a.add(b).scaleInPlace(.5), end = d.add(c).scaleInPlace(.5);
      const length = Math.hypot(end.x - start.x, end.z - start.z), width = Vector3.Distance(a, b);
      const distance = Math.hypot((start.x + end.x) / 2, (start.z + end.z) / 2);
      if (length < .5 || width < 9.5 || distance < 200 || distance > 5600) { route = undefined; continue; }
      const last = route?.segments.at(-1)?.end;
      if (!last || Math.hypot(last[0] - start.x, last[2] - start.z) > .5) {
        route = { segments: [], length: 0, seed: random(start.x * .17 + start.z * .31) };
        routes.push(route);
      }
      route!.segments.push({ start: [start.x, start.y, start.z], end: [end.x, end.y, end.z],
        from: route!.length, length, dx: (end.x - start.x) / length, dz: (end.z - start.z) / length, width });
      route!.length += length;
    }
  }
  return routes.filter(route => route.length >= 90).sort((a, b) => a.seed - b.seed);
}

/** Distance sampling carries through bends. A smooth fade hides the ends of an exported way. */
export function sampleNightTraffic(route: NightTrafficRoute, distance: number, lane: number,
  result: TrafficSample = { x: 0, y: 0, z: 0, dx: 0, dz: 0, fade: 0 }) {
  const travel = ((distance % route.length) + route.length) % route.length;
  let lo = 0, hi = route.segments.length - 1;
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (route.segments[mid].from <= travel) lo = mid; else hi = mid - 1; }
  const segment = route.segments[lo], t = (travel - segment.from) / segment.length;
  const offset = lane * segment.width * .22;
  result.x = segment.start[0] + (segment.end[0] - segment.start[0]) * t - segment.dz * offset;
  result.y = segment.start[1] + (segment.end[1] - segment.start[1]) * t;
  result.z = segment.start[2] + (segment.end[2] - segment.start[2]) * t + segment.dx * offset;
  result.dx = segment.dx; result.dz = segment.dz;
  result.fade = smooth(0, 18, travel) * (1 - smooth(route.length - 18, route.length, travel));
  return result;
}

/** Paired headlights/tail lights and a short carriageway glow, batched into one draw call.
 * No vehicle models, real lights, shadows, downloads, or per-frame resource creation. */
export class ObservatoryTrafficLights {
  readonly mesh: Mesh;
  readonly vehicles: Vehicle[] = [];
  visibleCount = 0;
  private positions: Float32Array;
  private colors: Float32Array;
  private enabled = false;
  private sample: TrafficSample = { x: 0, y: 0, z: 0, dx: 0, dz: 0, fade: 0 };
  private lastVisibleCount = -1;
  constructor(scene: Scene, city: AbstractMesh[], material: StandardMaterial) {
    const routes = observatoryTrafficRoutes(city);
    // Round-robin gives both tiers the same districts, with more cars on longer ways.
    for (let pass = 0; this.vehicles.length < OBSERVATORY_TRAFFIC_BUDGET.high; pass++) {
      let added = false;
      for (const route of routes) {
        if (pass >= Math.min(16, Math.max(2, Math.floor(route.length / 95)))) continue;
        const phase = random(route.seed * 91 + pass * 3.7);
        this.vehicles.push({ route, offset: random(phase * 73) * route.length,
          speed: 7 + random(phase * 17) * 7, lane: (route.seed < .5 ? 1 : -1) * (pass % 2 ? -1 : 1), phase });
        added = true;
        if (this.vehicles.length >= OBSERVATORY_TRAFFIC_BUDGET.high) break;
      }
      if (!added) break;
    }
    this.mesh = new Mesh('Observatory moving headlights and tail lights', scene);
    this.positions = new Float32Array(this.vehicles.length * 36);
    this.colors = new Float32Array(this.vehicles.length * 48);
    const uvs: number[] = [], indices: number[] = [], pulses: number[] = [];
    for (let i = 0; i < this.vehicles.length * 3; i++) {
      const profile = i % 3 === 2 ? .5 : 0;
      uvs.push(profile, 0, profile + .5, 0, profile + .5, 1, profile, 1);
      pulses.push(0, 0, 0, 0, 0, 0, 0, 0);
      const v = i * 4; indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
    const data = new VertexData(); data.positions = this.positions; data.colors = this.colors; data.uvs = uvs; data.indices = indices;
    data.applyToMesh(this.mesh, true);
    if (routes.length) {
      const minimum = new Vector3(Infinity, Infinity, Infinity), maximum = new Vector3(-Infinity, -Infinity, -Infinity);
      for (const route of routes) for (const segment of route.segments) for (const point of [segment.start, segment.end]) {
        minimum.minimizeInPlaceFromFloats(point[0] - 24, point[1] - 24, point[2] - 24);
        maximum.maximizeInPlaceFromFloats(point[0] + 24, point[1] + 24, point[2] + 24);
      }
      this.mesh.setBoundingInfo(new BoundingInfo(minimum, maximum));
    }
    this.mesh.setVerticesData('nightPulse', pulses, false, 2);
    this.mesh.material = material; this.mesh.isPickable = false; this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.freezeWorldMatrix(); this.setNight(false);
  }
  setNight(enabled: boolean) { this.enabled = enabled; this.mesh.setEnabled(enabled && this.vehicles.length > 0); }
  update(seconds: number, quality: GraphicsQuality, glints = 1) {
    if (!this.enabled) return;
    this.visibleCount = Math.min(this.vehicles.length, OBSERVATORY_TRAFFIC_BUDGET[quality]);
    const subMesh = this.mesh.subMeshes?.[0];
    if (subMesh && this.lastVisibleCount !== this.visibleCount) {
      subMesh.indexCount = this.visibleCount * 18;
      // A shortened submesh no longer inherits its parent's bounding info.
      subMesh.setBoundingInfo(this.mesh.getBoundingInfo());
      this.lastVisibleCount = this.visibleCount;
    }
    const quad = (q: number, x: number, y: number, z: number, rx: number, ry: number, rz: number,
      ux: number, uy: number, uz: number, r: number, g: number, b: number, gain: number) => {
      for (let k = 0; k < 4; k++) {
        const right = k === 1 || k === 2 ? 1 : -1, up = k > 1 ? 1 : -1, p = q * 12 + k * 3, c = q * 16 + k * 4;
        this.positions[p] = x + rx * right + ux * up; this.positions[p + 1] = y + ry * right + uy * up;
        this.positions[p + 2] = z + rz * right + uz * up;
        this.colors[c] = r * gain; this.colors[c + 1] = g * gain; this.colors[c + 2] = b * gain; this.colors[c + 3] = 1;
      }
    };
    for (let i = 0; i < this.visibleCount; i++) {
      const car = this.vehicles[i], p = sampleNightTraffic(car.route, car.offset + seconds * car.speed * car.lane, car.lane, this.sample);
      const distance = Math.hypot(p.x, p.z), radius = Math.max(.65, distance * (quality !== 'high' ? .00145 : .0012));
      const y = p.y + radius * 1.1 + 1.7, tx = -p.x, ty = 1.5 - y, tz = -10 - p.z;
      const horizontal = Math.hypot(tx, tz), toEye = Math.hypot(tx, ty, tz);
      const rx = tz / horizontal, rz = -tx / horizontal;
      const ux = ty * rz / toEye, uy = (tz * rx - tx * rz) / toEye, uz = -ty * rx / toEye;
      const facing = (p.dx * tx + p.dz * tz) * car.lane / horizontal, head = facing > 0;
      const flare = Math.pow(Math.max(0, Math.sin(seconds * .42 + car.phase * 62.83)), 20) * glints;
      const gain = p.fade * (1 - .38 * smooth(1800, 5600, distance)) * (head ? 1.55 + Math.max(0, facing) * .85 + flare * 1.1 : 1.3);
      const r = 1, g = head ? .91 : .095, b = head ? .73 : .025;
      for (let lamp = 0; lamp < 2; lamp++) {
        const split = (lamp ? 1 : -1) * .95;
        quad(i * 3 + lamp, p.x - p.dz * split, y, p.z + p.dx * split,
          rx * radius, 0, rz * radius, ux * radius, uy * radius, uz * radius, r, g, b, gain);
      }
      // A modest road spill follows the car, rather than a long-exposure light ribbon.
      const trail = 4 + car.speed * .25;
      quad(i * 3 + 2, p.x - p.dx * car.lane * trail * .5, p.y + 1.4, p.z - p.dz * car.lane * trail * .5,
        p.dx * trail, 0, p.dz * trail, -p.dz * 2.3, 0, p.dx * 2.3, r, g, b, gain * .085);
    }
    this.mesh.updateVerticesData(VertexBuffer.PositionKind, this.positions, false, false);
    this.mesh.updateVerticesData(VertexBuffer.ColorKind, this.colors, false, false);
  }
}
