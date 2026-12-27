import { applyFabricSurface, createFabricSurface } from './fabricMaterials';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { ClothingState } from './clothing';

/** Garments share the animated skin's joints. The hood only frames the lens perimeter. */
export class FirstPersonClothing {
  private readonly rain: PBRMaterial;
  private readonly rainCuff: PBRMaterial;
  private readonly coat: PBRMaterial;
  private readonly hood: Mesh;
  private size = '';
  private style = '';
  private readonly sleeves;
  private readonly gloves;
  constructor(private readonly scene: Scene) {
    const cotton = scene.materials.find(m => m.name === 'Cotton') as PBRMaterial;
    const cuff = scene.materials.find(m => m.name === 'Cuff') as PBRMaterial;
    this.rain = cotton.clone('Raincoat sleeve'); this.rain.albedoColor = Color3.FromHexString('#7a8176').toLinearSpace(); this.rain.roughness = .49;
    this.rainCuff = cuff.clone('Raincoat cuff'); this.rainCuff.albedoColor = Color3.FromHexString('#41483e').toLinearSpace(); this.rainCuff.roughness = .8;
    this.coat = cotton.clone('Winter coat sleeve'); this.coat.albedoColor = Color3.FromHexString('#344052').toLinearSpace(); this.coat.roughness = .95;
    const shellSurface = createFabricSurface(scene), cuffSurface = createFabricSurface(scene, true);
    applyFabricSurface(cotton, shellSurface, .32); applyFabricSurface(cuff, cuffSurface, .60);
    applyFabricSurface(this.rain, shellSurface, .25); applyFabricSurface(this.rainCuff, cuffSurface, .55);
    applyFabricSurface(this.coat, cuffSurface, .48);
    this.rain.clearCoat.isEnabled = true; this.rain.clearCoat.intensity = .12; this.rain.clearCoat.roughness = .55;
    for (const material of [cotton, cuff, this.coat]) { material.sheen.isEnabled = true; material.sheen.intensity = .14; material.sheen.roughness = .8; }
    const canopy = scene.materials.find(m => m.name === 'UmbrellaFabric') as PBRMaterial | undefined;
    if (canopy) applyFabricSurface(canopy, shellSurface, .16);
    const gloveMaterial = scene.materials.find(m => m.name === 'WinterGlove') as PBRMaterial | undefined;
    if (gloveMaterial) { applyFabricSurface(gloveMaterial, cuffSurface, .42); gloveMaterial.sheen.isEnabled = true; gloveMaterial.sheen.intensity = .18; }

    this.sleeves = scene.meshes.filter(m => m.name.startsWith('Cotton sleeve')).map(mesh => ({ mesh, original: mesh.material, cuff: mesh.material?.name === 'Cuff' }));
    this.gloves = scene.meshes.filter(m => m.name.startsWith('Winter glove'));
    this.hood = MeshBuilder.CreateRibbon('Rain hood edge', { pathArray: this.paths(.95, 1.5), sideOrientation: Mesh.DOUBLESIDE, updatable: true }, scene);
    this.hood.material = this.rainCuff; this.hood.isPickable = false; this.hood.setEnabled(false);
  }
  private paths(fov: number, aspect: number): Vector3[][] {
    const z = .19, y = Math.tan(fov / 2) * z, x = y * aspect;
    return [1, 0].map(outer => Array.from({ length: 49 }, (_, i) => {
      const angle = -.45 + i / 48 * (Math.PI + .9);
      const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), .32);
      return new Vector3(curve(Math.cos(angle)) * x * (outer ? 1.18 : .985), (.10 + curve(Math.sin(angle)) * (outer ? 1.12 : .88)) * y, -z);
    }));
  }
  update(clothing: ClothingState, fov: number, aspect: number, preview: boolean): void {
    const style = clothing.raincoat ? 'rain' : clothing.coat ? 'coat' : 'cotton';
    if (style !== this.style) {
      this.style = style;
      for (const { mesh, original, cuff } of this.sleeves) mesh.material = style === 'rain' ? cuff ? this.rainCuff : this.rain : style === 'coat' ? this.coat : original;
    }
    for (const mesh of this.gloves) mesh.setEnabled(clothing.gloves && !preview);
    this.hood.setEnabled(clothing.raincoat && clothing.hood && !preview);
    const size = `${fov.toFixed(4)}/${aspect.toFixed(4)}`;
    if (size !== this.size) { this.size = size; MeshBuilder.CreateRibbon('Rain hood edge', { pathArray: this.paths(fov, aspect), instance: this.hood }); }
  }
}
