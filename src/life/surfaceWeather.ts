import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Place } from './state';

// Explicit surface assignments for the current exported material batches.
// Stone is also used by facades: the shader limits wetting to upward-facing ground.
export const rainSurfaces: Partial<Record<Place, Record<string, number>>> = {
  cafe: { cement:.46, stone:.46, 'Cafe street paving':.36, 'Public threshold stone':.42 },
  library: { 'Library exterior slab':.36, 'Library exterior mortar':.55, 'Library exterior asphalt':.44, 'Library exterior tactile':.48, 'Library exterior stone':.46, stone:.46, grout:.55 },
  cityhall: { 'Public threshold stone':.42, slab: .32, mortar: .53, asphalt: .40, tactile: .44, stone: .43 },
  myeongdong: { 'Public threshold stone':.42, stone: .37, grout: .53,
    'V3 paving 0':.35,'V3 paving 1':.39,'V3 paving 2':.36,'V3 paving 3':.42,'V3 paving 4':.38 },
  // Legacy `paving` is the sheltered pavilion floor, not the open approach.
  namsan: { 'Public threshold stone':.46, 'Public trail earth':.84, SummitStone: .42, soil: .76, 'Summit forest floor': .82 },
};
export const rainShelters: Partial<Record<Place, readonly (readonly [number, number, number, number])[]>> = {
  cafe: [[-4.1,4.1,-5.15,5.15],[-1.15,1.15,5.1,6.0]],
  library: [[-5.6,5.6,-4.6,4.6]],
  cityhall: [[-36.9, -34.5, 32.6, 38.2], [36.5, 39.5, 80.6, 84.2]],
  // Shop awnings face the street; the central walking strip remains exposed.
  myeongdong: [[-20, -3.8, -60, 60], [3.8, 20, -60, 60]],
};

export function isRainSheltered(place: Place, x: number, z: number): boolean {
  return rainShelters[place]?.some(([minX,maxX,minZ,maxZ]) => x >= minX && x <= maxX && z >= minZ && z <= maxZ) ?? false;
}

export function surfaceRainAmount(place: Place, x: number, y: number, z: number, up: number, rain: number): number {
  const ground = place === 'namsan' ? 26.77 + z * .095 : place === 'cityhall' ? .22 : place === 'library' && x < -5.6 ? -2.98 : 0;
  if (up < .75 || Math.abs(y - ground) > .28) return 0;
  if (isRainSheltered(place,x,z)) return 0;
  return Math.max(0, Math.min(1, rain));
}

/** Rain modifies texture-backed PBR inputs without overwriting the dry material.
 * Shared facade/ground batches stay dry above the ground and under authored roofs.
 */
export class SurfaceWeather extends MaterialPluginBase {
  amount = 0;
  constructor(material: PBRMaterial, private place: Place, private wetRoughness: number) {
    super(material, 'SurfaceWeather', 210, {});
    this._enable(true);
  }
  getUniforms() {
    return { ubo: [{ name: 'surfaceRain', size: 1, type: 'float' }], fragment: 'uniform float surfaceRain;' };
  }
  bindForSubMesh(buffer: UniformBuffer) { buffer.updateFloat('surfaceRain', this.amount); }
  getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    const ground = this.place === 'namsan' ? '(26.77 + vPositionW.z * 0.095)' : this.place === 'cityhall' ? '0.22' : this.place === 'library' ? '(vPositionW.x < -5.6 ? -2.98 : 0.0)' : '0.0';
    const shelter = (rainShelters[this.place] ?? []).map(([a,b,c,d]) =>
      `if (vPositionW.x >= ${a.toFixed(2)} && vPositionW.x <= ${b.toFixed(2)} && vPositionW.z >= ${c.toFixed(2)} && vPositionW.z <= ${d.toFixed(2)}) return 0.0;`).join('\n');
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `float surfaceRainFragmentMask;
      float exposedSurfaceRain() {
        float amount = clamp(surfaceRain, 0.0, 1.0);
        if (amount == 0.0) return 0.0;
        ${shelter}
        float groundMask = 1.0 - step(0.28, abs(vPositionW.y - ${ground}));
        #ifdef NORMAL
        groundMask *= step(0.75, normalize(vNormalW).y);
        #endif
        return amount * groundMask;
      }`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: 'surfaceRainFragmentMask = exposedSurfaceRain(); surfaceAlbedo *= mix(1.0, 0.78, surfaceRainFragmentMask);',
      // Babylon asks for injection point names during super(), before fields initialize.
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `metallicRoughness.g = mix(metallicRoughness.g, min(metallicRoughness.g, ${(this.wetRoughness ?? .4).toFixed(2)}), surfaceRainFragmentMask);`,
    };
  }
}
