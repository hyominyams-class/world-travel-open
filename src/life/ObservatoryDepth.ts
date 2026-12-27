import { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Material } from '@babylonjs/core/Materials/material';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';

type WalkBounds = { minX:number; maxX:number; minZ:number; maxZ:number };
const cityGroup=1;
const roomGroup=2;
const ceiling=3.4;

/** Render the well-separated city first with a tighter, linear depth range. */
export class ObservatoryDepth {
 private readonly projection=Matrix.Identity();
 private readonly groups=new Map<AbstractMesh,number>();
 private readonly farMaterials:Material[];
 private readonly distance:number;
 private near=0;
 private projectedFrames=0;

 static create(scene:Scene,camera:Camera,sky:AbstractMesh,far:AbstractMesh[],bounds:WalkBounds) {
  const farMeshes=new Set(far.filter(mesh=>mesh.getTotalVertices()>0));
  if(!farMeshes.size||scene.meshes.some(mesh=>mesh.renderingGroupId!==0))return;
  const materials=new Set([...farMeshes].flatMap(mesh=>mesh.material?[mesh.material]:[]));
  if(scene.meshes.some(mesh=>!farMeshes.has(mesh)&&mesh.material&&materials.has(mesh.material)))return;
  return new ObservatoryDepth(scene,camera,sky,farMeshes,[...materials].filter(material=>material.useLogarithmicDepth),bounds);
 }

 private constructor(private readonly scene:Scene,private readonly camera:Camera,private readonly sky:AbstractMesh,
  private readonly far:ReadonlySet<AbstractMesh>,farMaterials:Material[],private readonly bounds:WalkBounds) {
  this.farMaterials=farMaterials;
  const {minX,maxX,minZ,maxZ}=bounds;
  this.distance=Math.min(...[...far].map(mesh=>{
   mesh.computeWorldMatrix(true);
   const {minimumWorld:min,maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
   return Math.hypot(Math.max(0,min.x-maxX,minX-max.x),Math.max(0,min.y-ceiling,-max.y),Math.max(0,min.z-maxZ,minZ-max.z));
  }));
  const engine=scene.getEngine();
  const before=scene.onBeforeRenderingGroupObservable.add(info=>{
   if(!this.near||info.camera!==camera||info.renderingManager!==scene.renderingManager)return;
   const project=scene.useRightHandedSystem?Matrix.PerspectiveFovRHToRef:Matrix.PerspectiveFovLHToRef;
   project(camera.fov,engine.getAspectRatio(camera),this.near,camera.maxZ,this.projection,
    camera.fovMode===0,engine.isNDCHalfZRange,camera.projectionPlaneTilt,engine.useReverseDepthBuffer);
   scene.setTransformMatrix(camera.getViewMatrix(),this.projection);
   this.projectedFrames++;
  },1<<cityGroup);
  const after=scene.onAfterRenderingGroupObservable.add(info=>{
   if(this.near&&info.camera===camera&&info.renderingManager===scene.renderingManager)this.restoreProjection();
  },1<<cityGroup);
  const added=scene.onNewMeshAddedObservable.add(mesh=>{if(this.near)this.assign(mesh);});
  const removed=scene.onMeshRemovedObservable.add(mesh=>{
   const group=this.groups.get(mesh);
   if(group!==undefined)mesh.renderingGroupId=group;
   this.groups.delete(mesh);
  });
  scene.onDisposeObservable.addOnce(()=>{
   this.useOriginal();
   scene.onBeforeRenderingGroupObservable.remove(before);
   scene.onAfterRenderingGroupObservable.remove(after);
   scene.onNewMeshAddedObservable.remove(added);
   scene.onMeshRemovedObservable.remove(removed);
  });
 }

 update(photo:boolean) {
  const {camera,scene,bounds}=this;
  const {x,y,z}=camera.position;
  if(photo||camera.mode!==0||camera.projectionPlaneTilt||scene.getEngine().useReverseDepthBuffer||
     x<bounds.minX||x>bounds.maxX||z<bounds.minZ||z>bounds.maxZ||y<0||y>ceiling){this.useOriginal();return;}
  // View-space depth can be less than the Euclidean distance at a screen corner.
  const m=camera.getProjectionMatrix().m;
  const near=Math.min(48,this.distance/Math.hypot(1,1/m[0],1/m[5])*.95);
  if(!(near>=8&&near<camera.maxZ)){this.useOriginal();return;}
  if(!this.near){
   for(const mesh of scene.meshes)this.assign(mesh);
   for(const material of this.farMaterials)material.useLogarithmicDepth=false;
  }
  this.near=near;
 }

 useOriginal() {
  if(!this.near)return;
  this.near=0;
  for(const [mesh,group] of this.groups)mesh.renderingGroupId=group;
  this.groups.clear();
  for(const material of this.farMaterials)material.useLogarithmicDepth=true;
  this.restoreProjection();
 }

 get stats(){return {active:this.near>0,near:this.near,projectedFrames:this.projectedFrames,distance:this.distance};}

 private assign(mesh:AbstractMesh) {
  // Babylon instances inherit the source render group.
  if(mesh.isAnInstance||this.groups.has(mesh))return;
  this.groups.set(mesh,mesh.renderingGroupId);
  mesh.renderingGroupId=mesh===this.sky?0:this.far.has(mesh)?cityGroup:roomGroup;
 }

 private restoreProjection(){this.scene.setTransformMatrix(this.camera.getViewMatrix(),this.camera.getProjectionMatrix());}
}
