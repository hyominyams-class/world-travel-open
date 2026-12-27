import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Scene } from '@babylonjs/core/scene';

/** Small, repeatable weave maps authored from yarn profiles; built once per viewmodel.
 * Mipmaps prevent the fine threads from shimmering at walking distance.
 */
export function createFabricSurface(scene: Scene, coarse = false) {
  const size = 256, normal = new Uint8Array(size * size * 4), packed = new Uint8Array(normal.length);
  const frequency = coarse ? 24 : 32;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * Math.PI * 2, v = y / size * Math.PI * 2;
    const warp = Math.sin(u * frequency), weft = Math.sin(v * frequency);
    const crossing = Math.cos(u * frequency / 2) * Math.cos(v * frequency / 2);
    const strength = coarse ? .24 : .12;
    const nx = warp * (1 + crossing * .28) * strength, ny = weft * (1 - crossing * .28) * strength;
    const nz = 1 / Math.sqrt(1 + nx * nx + ny * ny), i = (y * size + x) * 4;
    normal[i] = Math.round((.5 - nx * nz * .5) * 255);
    normal[i + 1] = Math.round((.5 - ny * nz * .5) * 255);
    normal[i + 2] = Math.round((.5 + nz * .5) * 255); normal[i + 3] = 255;
    const grain = Math.sin(u * 61 + v * 37) * Math.cos(u * 19 - v * 43);
    packed[i] = 255; packed[i + 1] = Math.round(228 + crossing * 12 + grain * 9); packed[i + 2] = 0; packed[i + 3] = 255;
  }
  const make = (data: Uint8Array, label: string) => {
    const texture = RawTexture.CreateRGBATexture(data, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    texture.name = `Authored ${coarse ? 'cuff knit' : 'shell weave'} ${label}`;
    texture.gammaSpace = false; texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
    texture.uScale = coarse ? 3 : 6; texture.vScale = coarse ? 4 : 10; texture.anisotropicFilteringLevel = 8;
    return texture;
  };
  return { normal: make(normal, 'normal'), packed: make(packed, 'roughness') };
}
export function applyFabricSurface(material: PBRMaterial, surface: ReturnType<typeof createFabricSurface>, strength: number): void {
  // Texture objects are shared by material variants, so per-variant normal strength uses clones.
  material.bumpTexture = surface.normal.clone(); material.bumpTexture.level = strength;
  material.metallicTexture = surface.packed; material.metallic = 0;
  material.useRoughnessFromMetallicTextureAlpha = false; material.useRoughnessFromMetallicTextureGreen = true;
  material.useMetallnessFromMetallicTextureBlue = true;
}
