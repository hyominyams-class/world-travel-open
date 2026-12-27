import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Material} from '@babylonjs/core/Materials/material';
import type {Scene} from '@babylonjs/core/scene';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import {isFineStaticDetail} from './FineDetailLod';

/** 2-2 (`shadowMerge`): the depth-only shadow pass ignores colour, so small opaque rigid
 * casters that share a cell and a culling state can be drawn as one mesh there
 * whatever their materials. The main pass, picking, ground-shade rays and the
 * caster list itself keep the original meshes. */
export interface ShadowOnlyOptions{staticMeshes?:ReadonlySet<AbstractMesh>;cellSize?:number;maxGeometryBytes?:number;
 /** Also merge rigid meshes that are not frozen but have not moved. They form their own
  * groups, and a group whose member ever moves returns to the originals for good. */
 observeUnfrozen?:boolean;
 /** Larger meshes stay native: their own bounds cull better than a cell, and a few of
  * them already cost little CPU per draw. */
 maxMeshVertices?:number;
 /** Drop the CPU copy once uploaded (default). The merged meshes are never picked or read back. */
 releaseCpuData?:boolean;
 /** 3-6 (`batchCheck`): decide a material's alpha state once per frame and compare a world
  * matrix only after Babylon marked it updated (same answer, less work per frame). */
 quickCheck?:boolean;
 /** 3-8 (`cityShadowMerge`): store a group in 12 bytes per vertex instead of 24 — positions as
  * normalised shorts inside the group's bounds (a scale and offset world matrix) and normals as
  * normalised bytes — with 16-bit indices when the group allows. */
 compact?:boolean}
export const SHADOW_MERGE={cellSize:24,maxGeometryBytes:4*1024*1024,maxMeshVertices:1500} as const;

type Member={mesh:Mesh;material:Material;world:Float32Array|number[];worldFlag?:number;geometry:Mesh['geometry'];vertices:number;indices:number};
type Group={mesh:Mesh;members:Member[];bytes:number;dead?:boolean};
type Selector=NonNullable<RenderTargetTexture['getCustomRenderList']>;
const wind=/SG (leaf|foliage)|^WP leaf /;
const fixedArchitecture=/^SG (Shophouses|heritage details|Sultan|OSM)/;

type Orientation={_getEffectiveOrientation?:(mesh:AbstractMesh)=>number};
const orientationOf=(material:Material,mesh:AbstractMesh)=>(material as Material&Orientation)._getEffectiveOrientation?.(mesh)??material.sideOrientation??(mesh as AbstractMesh&{sideOrientation?:number}).sideOrientation;

/** Casters whose shadow is fully described by position, normal, world matrix and face culling. */
const declaredStatic=(mesh:AbstractMesh,staticMeshes?:ReadonlySet<AbstractMesh>)=>mesh.isWorldMatrixFrozen||fixedArchitecture.test(mesh.name)||!!staticMeshes?.has(mesh);
export function shadowMergeable(mesh:AbstractMesh,staticMeshes?:ReadonlySet<AbstractMesh>,observeUnfrozen=false):mesh is Mesh{
 if(!(mesh instanceof Mesh)||mesh.isDisposed()||!mesh.isEnabled()||!mesh.isVisible||mesh.visibility!==1||mesh.isBlocked)return false;
 if(!observeUnfrozen&&!declaredStatic(mesh,staticMeshes))return false;
 if(!mesh.getTotalVertices()||!mesh.getTotalIndices()||mesh.billboardMode||mesh.skeleton||mesh.morphTargetManager||mesh.bakedVertexAnimationManager||
  mesh.hasInstances||mesh.hasThinInstances||mesh.getLODLevels().length||mesh._masterMesh||mesh.metadata?.queryOnly||mesh.metadata?.renderLod||
  !mesh.isVerticesDataPresent('normal')||mesh.getVertexBuffer('position')?.isUpdatable()||mesh.getVertexBuffer('normal')?.isUpdatable())return false;
 const material=mesh.material;if(!material)return false;const kind=material.getClassName();
 return (kind==='PBRMaterial'||kind==='StandardMaterial')&&material.fillMode===0&&!material.shadowDepthWrapper&&!wind.test(material.name)&&
  !material.needAlphaTestingForMesh(mesh)&&!material.needAlphaBlendingForMesh(mesh)&&!isFineStaticDetail(mesh);
}

export class ShadowOnlyBatches{
 enabled=true;
 private groups:Group[]=[];
 private replacements=new Map<AbstractMesh,Group>();
 private materials:StandardMaterial[]=[];
 private bound?:{map:RenderTargetTexture;previous:RenderTargetTexture['getCustomRenderList'];selector:Selector};
 private frame=-1;private valid=new Map<Group,boolean>();private translucent=new Map<Material,[boolean|undefined,boolean|undefined]>();private lost=false;private contextObserver?:{remove():void};
 constructor(private scene:Scene,casters:readonly AbstractMesh[],private options:ShadowOnlyOptions={}){
  const size=options.cellSize??SHADOW_MERGE.cellSize,buckets=new Map<string,Mesh[]>();
  const maxVertices=options.maxMeshVertices??SHADOW_MERGE.maxMeshVertices;
  for(const mesh of new Set(casters))if(shadowMergeable(mesh,options.staticMeshes,options.observeUnfrozen)&&mesh.getTotalVertices()<=maxVertices){
   mesh.computeWorldMatrix(true);const center=mesh.getBoundingInfo().boundingBox.centerWorld,material=mesh.material!;
   const key=[declaredStatic(mesh,options.staticMeshes)?'static':'observed',Math.floor(center.x/size),Math.floor(center.y/size),Math.floor(center.z/size),material.backFaceCulling,material.cullBackFaces,orientationOf(material,mesh)].join('|');
   const bucket=buckets.get(key)??[];bucket.push(mesh);buckets.set(key,bucket);
  }
  // Fewest bytes per saved draw first, within the geometry budget.
  const bytesOf=(meshes:Mesh[])=>{let vertices=0,indices=0;for(const m of meshes){vertices+=m.getTotalVertices();indices+=indexCount(m);}return geometryBytes(vertices,indices,!!options.compact);};
  const candidates=[...buckets.values()].filter(meshes=>meshes.length>=2).map(meshes=>({meshes,bytes:bytesOf(meshes)}))
   .sort((a,b)=>(b.meshes.length-1)/b.bytes-(a.meshes.length-1)/a.bytes);
  let reserved=0;const budget=options.maxGeometryBytes??SHADOW_MERGE.maxGeometryBytes;
  for(const {meshes,bytes} of candidates){
   if(reserved+bytes>budget)continue;
   const merged=this.merge(meshes);if(!merged)continue;
   reserved+=bytes;
   const group:Group={mesh:merged,bytes,members:meshes.map(mesh=>({mesh,material:mesh.material!,world:Array.from(mesh.computeWorldMatrix().m),geometry:mesh.geometry,vertices:mesh.getTotalVertices(),indices:mesh.getTotalIndices()}))};
   this.groups.push(group);for(const member of group.members)this.replacements.set(member.mesh,group);
  }
  // Released geometry cannot be rebuilt after a lost WebGL context: fall back to the originals for good.
  if(this.groups.length&&options.releaseCpuData!==false){
   for(const group of this.groups)group.mesh.geometry?.clearCachedData();
   const engine=scene.getEngine(),observer=engine.onContextLostObservable.add(()=>{this.lost=true;});
   this.contextObserver={remove:()=>engine.onContextLostObservable.remove(observer)};
  }
  scene.onDisposeObservable.addOnce(()=>this.dispose());
 }
 private material(source:Material,mesh:Mesh):StandardMaterial{
  const side=orientationOf(source,mesh);
  let found=this.materials.find(m=>m.backFaceCulling===source.backFaceCulling&&m.cullBackFaces===source.cullBackFaces&&m.sideOrientation===side);
  if(!found){
   found=new StandardMaterial('Shadow merge depth',this.scene);found.backFaceCulling=source.backFaceCulling;found.cullBackFaces=source.cullBackFaces;
   found.sideOrientation=side;found.disableLighting=true;found.freeze();this.materials.push(found);
  }
  return found;
 }
 private merge(meshes:Mesh[]):Mesh|undefined{
  let vertices=0,indices=0;for(const mesh of meshes){vertices+=mesh.getTotalVertices();indices+=indexCount(mesh);}
  const positions=new Float32Array(vertices*3),normals=new Float32Array(vertices*3),out=new Uint32Array(indices);
  const p=new Vector3(),n=new Vector3(),inverse=new Matrix(),normalMatrix=new Matrix();
  let base=0,cursor=0;
  for(const mesh of meshes){
   const source=mesh.getVerticesData('position'),sourceNormals=mesh.getVerticesData('normal'),sourceIndices=mesh.getIndices();
   if(!source||!sourceNormals||!sourceIndices)return undefined;
   const world=mesh.computeWorldMatrix(true),count=mesh.getTotalVertices();
   world.invertToRef(inverse);inverse.transposeToRef(normalMatrix);
   for(let i=0;i<count;i++){
    Vector3.TransformCoordinatesFromFloatsToRef(source[i*3],source[i*3+1],source[i*3+2],world,p);
    positions[(base+i)*3]=p.x;positions[(base+i)*3+1]=p.y;positions[(base+i)*3+2]=p.z;
    Vector3.TransformNormalFromFloatsToRef(sourceNormals[i*3],sourceNormals[i*3+1],sourceNormals[i*3+2],normalMatrix,n);n.normalize();
    normals[(base+i)*3]=n.x;normals[(base+i)*3+1]=n.y;normals[(base+i)*3+2]=n.z;
   }
   // A mirrored world matrix flips winding; bake the flip so face culling matches.
   const flip=world.determinant()<0;
   for(const sub of mesh.subMeshes??[])for(let i=sub.indexStart;i<sub.indexStart+sub.indexCount;i+=3){
    out[cursor++]=base+sourceIndices[i];
    out[cursor++]=base+sourceIndices[flip?i+2:i+1];
    out[cursor++]=base+sourceIndices[flip?i+1:i+2];
   }
   base+=count;
  }
  const merged=new Mesh('Shadow merge',this.scene);
  if(this.options.compact)compactGeometry(merged,positions,normals,out.subarray(0,cursor));
  else{const data=new VertexData();data.positions=positions;data.normals=normals;data.indices=out.subarray(0,cursor);data.applyToMesh(merged,false);}
  merged.material=this.material(meshes[0].material!,meshes[0]);
  // Never part of the main pass, picking or collisions; shadow maps take it from the custom list.
  merged.layerMask=0;merged.isPickable=false;merged.receiveShadows=false;
  merged.metadata={shadowMerge:true};merged.freezeWorldMatrix();
  return merged;
 }
 private groupValid(group:Group,present:ReadonlySet<AbstractMesh>):boolean{
  if(group.dead)return false;
  // Presence depends on the list of this pass; member state is cached per frame.
  for(const member of group.members)if(!present.has(member.mesh))return false;
  const frame=this.scene.getFrameId();if(frame!==this.frame){this.frame=frame;this.valid.clear();this.translucent.clear();}
  const cached=this.valid.get(group);if(cached!==undefined)return cached;
  let ok=!group.mesh.isDisposed();const quick=this.options.quickCheck;
  for(const member of group.members){
   if(!ok)break;
   const mesh=member.mesh;
   if(!mesh.isEnabled()||!mesh.isVisible||mesh.visibility!==1||mesh.isBlocked||
    (quick?this.seeThrough(member.material,mesh):member.material.needAlphaBlendingForMesh(mesh)||member.material.needAlphaTestingForMesh(mesh))){ok=false;break;}
   // Hidden or faded members return; a moved, rebuilt or re-materialled one does not.
   let changed=mesh.isDisposed()||mesh.material!==member.material||mesh.geometry!==member.geometry||mesh.getTotalVertices()!==member.vertices||mesh.getTotalIndices()!==member.indices;
   if(!changed){
    const world=mesh.computeWorldMatrix();
    if(!quick||world.updateFlag!==member.worldFlag){const m=world.m;for(let i=0;i<16;i++)if(m[i]!==member.world[i]){changed=true;break;}if(!changed)member.worldFlag=world.updateFlag;}
   }
   if(changed){group.dead=true;ok=false;break;}
  }
  this.valid.set(group,ok);return ok;
 }
 /** At visibility 1 a material's alpha state depends on the mesh only through vertex alpha. */
 private seeThrough(material:Material,mesh:Mesh):boolean{
  const key=mesh.hasVertexAlpha?1:0;let known=this.translucent.get(material);
  if(!known){known=[undefined,undefined];this.translucent.set(material,known);}
  return known[key]??=material.needAlphaBlendingForMesh(mesh)||material.needAlphaTestingForMesh(mesh);
 }
 bind(shadow:ShadowGenerator):void{
  this.unbind();const map=shadow.getShadowMap();if(!map||!this.groups.length)return;const previous=map.getCustomRenderList;
  const selector:Selector=(pass,list,length)=>{
   const prior=previous?.(pass,list,length);if(!this.enabled||this.lost)return prior??null;const selected=prior??list;if(!selected)return null;
   const count=prior?prior.length:length,present=new Set<AbstractMesh>();
   for(let i=0;i<count;i++)if(this.replacements.has(selected[i]))present.add(selected[i]);
   if(!present.size)return prior??null;
   const seen=new Set<AbstractMesh>(),result:AbstractMesh[]=[];
   for(let i=0;i<count;i++){
    const original=selected[i],group=this.replacements.get(original);
    const mesh=group&&this.groupValid(group,present)?group.mesh:original;
    if(!seen.has(mesh)){seen.add(mesh);result.push(mesh);}
   }
   return result;
  };
  map.getCustomRenderList=selector;this.bound={map,previous,selector};
 }
 unbind():void{if(this.bound){const {map,previous,selector}=this.bound;if(map.getCustomRenderList===selector)map.getCustomRenderList=previous;this.bound=undefined;}}
 get stats(){
  return {enabled:this.enabled&&!this.lost,groups:this.groups.length,sources:this.replacements.size,
   valid:this.groups.filter(g=>this.valid.get(g)).length,dead:this.groups.filter(g=>g.dead).length,
   triangles:this.groups.reduce((n,g)=>n+g.mesh.getTotalIndices()/3,0),bytes:this.groups.reduce((n,g)=>n+g.bytes,0)};
 }
 dispose():void{this.unbind();this.contextObserver?.remove();this.contextObserver=undefined;for(const group of this.groups)group.mesh.dispose(false,false);for(const m of this.materials)m.dispose();this.groups=[];this.materials=[];this.replacements.clear();this.valid.clear();}
}

function geometryBytes(vertices:number,indices:number,compact:boolean):number{
 return compact?vertices*12+indices*(vertices<65536?2:4):vertices*24+indices*4;
}
/** Quantises world-space geometry into the mesh's bounds. The shadow depth shader turns a
 * normal n into world space as S⁻¹·n under non-uniform scaling and S·n otherwise, so storing
 * the world normal scaled by the bounds S gives the world direction in both cases. */
function compactGeometry(mesh:Mesh,positions:Float32Array,normals:Float32Array,indices:Uint32Array):void{
 const count=positions.length/3,min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<count;i++)for(let k=0;k<3;k++){const v=positions[i*3+k];if(v<min[k])min[k]=v;if(v>max[k])max[k]=v;}
 const centre=[0,1,2].map(k=>(min[k]+max[k])/2),half=[0,1,2].map(k=>Math.max((max[k]-min[k])/2,1e-4));
 const quantised=new Int16Array(count*4),directions=new Int8Array(count*4);
 for(let i=0;i<count;i++){
  for(let k=0;k<3;k++)quantised[i*4+k]=Math.round(Math.max(-1,Math.min(1,(positions[i*3+k]-centre[k])/half[k]))*32767);
  const x=normals[i*3]*half[0],y=normals[i*3+1]*half[1],z=normals[i*3+2]*half[2],length=Math.hypot(x,y,z)||1;
  directions[i*4]=Math.round(x/length*127);directions[i*4+1]=Math.round(y/length*127);directions[i*4+2]=Math.round(z/length*127);
 }
 const engine=mesh.getScene().getEngine();
 mesh.setVerticesBuffer(new VertexBuffer(engine,quantised,VertexBuffer.PositionKind,{updatable:false,size:3,stride:8,useBytes:true,type:VertexBuffer.SHORT,normalized:true}));
 mesh.setVerticesBuffer(new VertexBuffer(engine,directions,VertexBuffer.NormalKind,{updatable:false,size:3,stride:4,useBytes:true,type:VertexBuffer.BYTE,normalized:true}));
 mesh.setIndices(count<65536?Uint16Array.from(indices):indices,count);
 mesh.position.set(centre[0],centre[1],centre[2]);mesh.scaling.set(half[0],half[1],half[2]);
}

function indexCount(mesh:Mesh):number{let n=0;for(const sub of mesh.subMeshes??[])n+=sub.indexCount;return n;}
