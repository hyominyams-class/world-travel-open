import {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {CascadedShadowGenerator} from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type {Matrix} from '@babylonjs/core/Maths/math.vector';
import type {Place} from './state';
import {overlapsShadowXY} from './shadowClipXY';
export {overlapsShadowXY} from './shadowClipXY';

function isRigid(mesh:AbstractMesh):boolean{
 // Source bounds do not cover every instance or a vertex-deformed actor.
 // These PBR families receive TropicalWind's vertex deformation, so their
 // original CPU bounds alone cannot safely reject a caster near a clip edge.
 const wind=/SG (leaf|foliage)|^WP leaf /.test(mesh.material?.name??'');
 return !wind&&mesh instanceof Mesh&&!mesh.skeleton&&!mesh.morphTargetManager&&!mesh.bakedVertexAnimationManager&&
  !mesh.hasInstances&&!mesh.hasThinInstances&&mesh.material?.getClassName()!=='ShaderMaterial';
}
const surveyedRegionalPlaces:ReadonlySet<Place>=new Set(['rw_kinigi','rw_kigali','rw_musanze','ru_tiksi_town']);
export function regionalBuildingShadowScope(place:Place):Set<AbstractMesh>|undefined{
 return surveyedRegionalPlaces.has(place)?new Set<AbstractMesh>():undefined;
}
export function isRegionalBuildingCaster(mesh:AbstractMesh):boolean{
 const material=mesh.material;
 return mesh.name.startsWith('Spatial ')&&!!material&&
  /^(RW|RU) (facade(?: [123]| crafted)?|roof|glass|warm window|window trim)$/.test(material.name)&&
  !material.needAlphaBlendingForMesh(mesh)&&!material.needAlphaTestingForMesh(mesh)&&isRigid(mesh);
}
type Cascades=ShadowGenerator&{getCascadeTransformMatrix?:(layer:number)=>Matrix|null};
function layerTransform(shadow:ShadowGenerator,layer:number):Matrix|null{const cascades=shadow as Cascades;return cascades.getCascadeTransformMatrix?cascades.getCascadeTransformMatrix(layer):shadow.getTransformMatrix();}
// The shadow vertex shader displaces a point by at most normalBias world
// metres. Expand the clip guard by that displacement as well as two texels.
function shadowClipGuard(shadow:ShadowGenerator,size:number,m:ArrayLike<number>|undefined):number{
 return 4/size+(m?Math.abs(shadow.normalBias)*Math.max(Math.hypot(m[0],m[4],m[8]),Math.hypot(m[1],m[5],m[9])):0);
}
/** Query-only copies (rainforest lower LODs) stay in the caster list because exposure
 * rays read it, but never draw: their instanced LOD0 already casts. Babylon does not
 * apply layer masks to a shadow map's own list. */
export function skipQueryOnlyCasters(shadow:ShadowGenerator):void{
 const previous=shadow.customAllowRendering;
 shadow.customAllowRendering=subMesh=>!subMesh.getEffectiveMesh().metadata?.queryOnly&&(!previous||previous(subMesh));
}
/** Preserve caster lists, cascade depth, resolution and refresh rate. */
export function cullOutsideCascade(shadow:CascadedShadowGenerator,scope?:ReadonlySet<AbstractMesh>):void{cullOutsideShadow(shadow,scope);}
/** Skip rigid casters whose bounds lie wholly outside the X/Y clip of the layer being
 * drawn. Works for each cascade of a cascaded generator and for a single shadow map
 * (2-3 `shadowLite`); Babylon draws every listed caster into every layer otherwise. */
export function cullOutsideShadow(shadow:ShadowGenerator,scope?:ReadonlySet<AbstractMesh>):void{
 const map=shadow.getShadowMap();if(!map)return;
 const transform=(layer:number)=>layerTransform(shadow,layer);
 const guardFor=(m:Float32Array|undefined)=>shadowClipGuard(shadow,map.getSize().width,m);
 let layer=0,guard=4/map.getSize().width;
 const observer=map.onBeforeRenderObservable.add(index=>{layer=index;guard=guardFor(transform(layer)?.m as Float32Array|undefined);});
 const previous=shadow.customAllowRendering;
 shadow.customAllowRendering=subMesh=>{
  if(previous&&!previous(subMesh))return false;
  const mesh=subMesh.getEffectiveMesh();
  if((scope&&!scope.has(mesh))||!isRigid(mesh))return true;
  const matrix=transform(layer);if(!matrix)return true;
  const box=mesh.getBoundingInfo().boundingBox;
  return overlapsShadowXY(box.minimumWorld,box.maximumWorld,matrix,guard);
 };
 map.onDisposeObservable.addOnce(()=>map.onBeforeRenderObservable.remove(observer));
}

