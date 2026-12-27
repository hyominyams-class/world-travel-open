import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {Scene} from '@babylonjs/core/scene';
import {DistanceAlbedoLod} from './DistanceAlbedoLod';

export interface KhufuAlbedoLodSpec {
 sourceUrl:string;
 url?:string;
 textureUrl:string;
 fullUrl:string;
 originalUrl:string;
 center:readonly [number,number,number];
 strategy?:'image-alias';
}

const fullSize={width:4096,height:4096};
const referenceProjection=1080/Math.tan(.82/2);

/** Distance rescaled to the apparent size in the reference 1080p views. */
export function khufuWantsFull(distance:number,fov:number,renderHeight:number,alreadyNear:boolean){
 const apparentDistance=distance*Math.tan(fov/2)*referenceProjection/renderHeight;
 return apparentDistance<(alreadyNear?365:330);
}

export class KhufuAlbedoLod {
 static create(scene:Scene,material:PBRMaterial,spec:KhufuAlbedoLodSpec){
  const low=material.albedoTexture;
  if(!(low instanceof Texture)||!low.url?.endsWith(spec.textureUrl)||!spec.fullUrl||
    spec.center?.length!==3||!spec.center.every(Number.isFinite)||scene.getEngine().getCaps().maxTextureSize<4096)return;
  return new KhufuAlbedoLod(scene,material,low,spec);
 }

 private readonly image:DistanceAlbedoLod;
 private constructor(scene:Scene,material:PBRMaterial,low:Texture,private readonly spec:KhufuAlbedoLodSpec){
  this.image=new DistanceAlbedoLod(scene,material,low,{...fullSize,compressedUrl:spec.fullUrl,originalUrl:spec.originalUrl});
  scene.onDisposeObservable.addOnce(()=>this.image.dispose());
 }

 get state(){return this.image.state;}

 update(eye:{x:number;y:number;z:number},fov:number,height:number,locked:boolean){
  if(locked||height<=0)return;
  const [x,y,z]=this.spec.center;
  this.image.setNear(khufuWantsFull(Math.hypot(eye.x-x,eye.y-y,eye.z-z),fov,height,this.image.state.near));
 }
}
