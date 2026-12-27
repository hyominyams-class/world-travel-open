import {Frustum} from '@babylonjs/core/Maths/math.frustum';
import type {Matrix} from '@babylonjs/core/Maths/math.vector';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {SubMesh} from '@babylonjs/core/Meshes/subMesh';
import '@babylonjs/core/Culling/ray';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Camera} from '@babylonjs/core/Cameras/camera';
import type {Plane} from '@babylonjs/core/Maths/math.plane';

export interface GangnamFarArchitectureSpec {
 sourceUrl:string;
 sourceSha256:string;
 url:string;
 sha256:string;
 parts:{name:string;originalIndices:number;totalIndices:number;cells:{start:number;count:number;lodStart?:number;lodCount?:number;errorM?:number}[]}[];
}
type Part={mesh:Mesh;original:SubMesh;cells:{exact:SubMesh;reduced?:SubMesh;errorM:number}[];selected:SubMesh[]};
const legalRange=(start:number,count:number,part:{originalIndices:number;totalIndices:number})=>
 Number.isInteger(start)&&Number.isInteger(count)&&start%3===0&&count%3===0&&count>0&&start>=part.originalIndices&&start+count<=part.totalIndices;

/** Cull complete spatial groups while retaining original mesh identity and draw ranges. */
export class GangnamFarArchitecture {
 private readonly parts:Part[];
 private planes?:Plane[];
 private cachedCamera?:Camera;
 private cachedView?:Matrix;
 private cachedProjection?:Matrix;
 private cachedHeight=0;
 constructor(meshes:AbstractMesh[],spec:GangnamFarArchitectureSpec){
  if(!spec.parts.length||new Set(spec.parts.map(part=>part.name)).size!==spec.parts.length)throw Error('Invalid Gangnam architecture parts');
  const verified=spec.parts.map(part=>{
   const mesh=meshes.find(m=>m.name===part.name);
   if(!(mesh instanceof Mesh)||mesh.subMeshes.length!==1||mesh.getTotalIndices()!==part.totalIndices||
    mesh.subMeshes[0].indexCount!==part.totalIndices||mesh.subMeshes[0].indexStart!==0||part.originalIndices%3||part.originalIndices<=0||
    part.cells.reduce((sum,c)=>sum+c.count,0)!==part.originalIndices||part.cells.some(c=>!legalRange(c.start,c.count,part)||
     (c.lodStart!==undefined||c.lodCount!==undefined)&&(!legalRange(c.lodStart??0,c.lodCount??0,part)||c.lodCount!>=c.count||!Number.isFinite(c.errorM)||c.errorM!<0))){
    throw Error('Invalid Gangnam architecture ranges: '+part.name);
   }
   return {mesh,part};
  });
  this.parts=verified.map(({mesh,part})=>{
   const original=mesh.subMeshes[0];original.indexCount=part.originalIndices;
   mesh.computeWorldMatrix(true);
   const world=mesh.getWorldMatrix();
   const create=(start:number,count:number)=>SubMesh.CreateFromIndices(original.materialIndex,start,count,mesh).updateBoundingInfo(world);
   const cells=part.cells.map(cell=>({exact:create(cell.start,cell.count),reduced:cell.lodStart!==undefined?create(cell.lodStart,cell.lodCount!):undefined,errorM:cell.errorM??0}));
   const selected=[original];mesh.subMeshes=selected;
   return {mesh,original,cells,selected};
  });
 }
 useOriginal(){this.cachedCamera=undefined;for(const part of this.parts)this.select(part,[part.original]);}
 private select(part:Part,selected:SubMesh[]){
  if(selected.length===part.selected.length&&selected.every((sub,i)=>sub===part.selected[i]))return;
  part.selected=selected;part.mesh.subMeshes=selected;
 }
 update(camera:Camera,renderHeight:number,pinned:boolean,performanceTier=false){
  if(pinned){this.useOriginal();return;}
  // Accept one projected pixel of error on the performance tier. Include
  // the effective projection in the cache key when switching quality.
  if(performanceTier)renderHeight*=.72;
  const view=camera.getViewMatrix(),projectionMatrix=camera.getProjectionMatrix();
  const frozen=this.parts.every(part=>part.mesh.isWorldMatrixFrozen);
  if(frozen&&this.cachedCamera===camera&&this.cachedHeight===renderHeight&&
    this.cachedView?.equals(view)&&this.cachedProjection?.equals(projectionMatrix))return;
  const projection=Math.abs(projectionMatrix.m[5])*renderHeight/2;
  const transform=camera.getTransformationMatrix();
  if(this.planes)Frustum.GetPlanesToRef(transform,this.planes);else this.planes=Frustum.GetPlanes(transform);
  const forward=camera.getForwardRay().direction,eye=camera.globalPosition;
  let pending=false;
  for(const part of this.parts){
   const selected:SubMesh[]=[];let indices=0;
   for(const cell of part.cells){
    if(!cell.exact.isInFrustum(this.planes))continue;
    const bound=cell.exact.getBoundingInfo().boundingSphere;
    const center=bound.centerWorld;
    const depth=(center.x-eye.x)*forward.x+(center.y-eye.y)*forward.y+(center.z-eye.z)*forward.z-bound.radiusWorld;
    const useLod=cell.reduced&&depth>24&&cell.errorM*projection<=.72*depth;
    const sub=useLod?cell.reduced!:cell.exact;selected.push(sub);indices+=sub.indexCount;
   }
   // A cell that saves little geometry does not justify extra draw submissions.
   if(selected.length>8||part.original.indexCount-indices<Math.max(30000,part.original.indexCount*.25)){
    this.select(part,[part.original]);continue;
   }
   const changed=selected.length!==part.selected.length||selected.some((sub,i)=>sub!==part.selected[i]);
   if(changed&&selected.some(sub=>{
    const material=sub.getMaterial();
    return material&&(material._storeEffectOnSubMeshes?!material.isReadyForSubMesh(part.mesh,sub,false):!material.isReady(part.mesh,false));
   })){pending=true;this.select(part,[part.original]);continue;}
   this.select(part,selected);
  }
  // A fallback while its shaders compile must retry at the same camera pose.
  this.cachedCamera=frozen&&!pending?camera:undefined;
  if(this.cachedCamera){
   if(this.cachedView)this.cachedView.copyFrom(view);else this.cachedView=view.clone();
   if(this.cachedProjection)this.cachedProjection.copyFrom(projectionMatrix);else this.cachedProjection=projectionMatrix.clone();
   this.cachedHeight=renderHeight;
  }
 }
 get stats(){return this.parts.map(part=>({name:part.mesh.name,original:part.selected.length===1&&part.selected[0]===part.original,
  draws:part.selected.length,triangles:part.selected.reduce((sum,s)=>sum+s.indexCount/3,0),originalTriangles:part.original.indexCount/3}));}
 dispose(){
  for(const part of this.parts){
   if(part.mesh.isDisposed())continue;
   const added=part.cells.flatMap(c=>c.reduced?[c.exact,c.reduced]:[c.exact]);
   part.mesh.subMeshes=[part.original,...added];
   for(const sub of added)sub.dispose();
  }
 }
}
