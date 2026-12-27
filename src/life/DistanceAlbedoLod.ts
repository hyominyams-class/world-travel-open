import type {Texture} from '@babylonjs/core/Materials/Textures/texture';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {Scene} from '@babylonjs/core/scene';
import {loadCheckedTexture} from './checkedTexture';

type NearAlbedo={width:number;height:number;originalUrl:string;compressedUrl?:string};

export function copyAlbedoSampling(source:Texture,target:Texture){
 target.coordinatesIndex=source.coordinatesIndex;
 target.wrapU=source.wrapU;target.wrapV=source.wrapV;
 target.anisotropicFilteringLevel=source.anisotropicFilteringLevel;
 target.uOffset=source.uOffset;target.vOffset=source.vOffset;
 target.uScale=source.uScale;target.vScale=source.vScale;
 target.uAng=source.uAng;target.vAng=source.vAng;target.wAng=source.wAng;
 target.uRotationCenter=source.uRotationCenter;target.vRotationCenter=source.vRotationCenter;target.wRotationCenter=source.wRotationCenter;
 target.homogeneousRotationInUVTransform=source.homogeneousRotationInUVTransform;
}

/** Own only the optional near image. The material owner retains the far image. */
export class DistanceAlbedoLod {
 private near=false;
 private attempted=false;
 private disposed=false;
 private request?:AbortController;
 private full?:Texture;

 constructor(private readonly scene:Scene,private readonly material:PBRMaterial,
   private readonly low:Texture,private readonly spec:NearAlbedo){}

 get state(){return {near:this.near,loading:!!this.request,width:this.material.albedoTexture?.getSize().width};}

 setNear(near:boolean){
  if(this.disposed)return;
  this.near=near;
  if(!near){
   if(!this.attempted)return;
   this.request?.abort();this.request=undefined;
   if(this.full){
    if(!this.scene.isDisposed&&this.material.albedoTexture===this.full)this.material.albedoTexture=this.low;
    this.full.dispose();this.full=undefined;
   }
   this.attempted=false;
   return;
  }
  if(this.full){
   if(this.material.albedoTexture!==this.full)this.material.albedoTexture=this.full;
  }else if(!this.attempted){
   this.attempted=true;
   const controller=new AbortController();this.request=controller;
   void this.loadFull(controller).catch(()=>{
    if(this.request===controller)this.request=undefined;
   });
  }
 }

 private async loadFull(controller:AbortController){
  const low=this.low,{width,height,originalUrl,compressedUrl}=this.spec,signal=controller.signal;
  const options={gammaSpace:low.gammaSpace,invertY:low.invertY,useSRGBBuffer:low.getInternalTexture()?._useSRGBBuffer,
   samplingMode:low.samplingMode,size:{width,height},signal};
  const full=(compressedUrl?await loadCheckedTexture(this.scene,compressedUrl,{...options,compressed:true}):undefined)??
   await loadCheckedTexture(this.scene,originalUrl,options);
  if(this.request!==controller||this.scene.isDisposed||signal.aborted){full?.dispose();return;}
  this.request=undefined;
  if(!full)return;
  copyAlbedoSampling(low,full);
  this.full=full;
 }

 dispose(){
  this.setNear(false);
  this.disposed=true;
 }
}
