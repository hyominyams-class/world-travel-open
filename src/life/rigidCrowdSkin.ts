import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {Skeleton} from '@babylonjs/core/Bones/skeleton';
import {Bone} from '@babylonjs/core/Bones/bone';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {BoundingInfo} from '@babylonjs/core/Culling/boundingInfo';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';

/** 3-1 (`residentSkin`): a crowd model is a hierarchy of rigid body parts (VisitorRoot,
 * Hips, Head, arms, legs), each holding up to five single-colour primitives, so one
 * person costs about 26 draws. The template folds every primitive into one mesh whose
 * vertices each follow their part through a one-bone rigid skin; every source material
 * becomes one texel of a palette (albedo, roughness, metallic). A person keeps its own
 * part nodes, which the pose code turns as before, and its skeleton copies them every
 * frame. Models with textures, alpha, emission or differing material settings are not
 * converted and keep their original primitives. */
export interface RigidSkinTemplate{
 mesh:Mesh;material:PBRMaterial;textures:RawTexture[];
 /** Parts in skeleton order; a parent always precedes its children. */
 bones:{name:string;parent:number;bind:Matrix}[];
 /** Name of the node that holds the skinned mesh (the glTF root), or undefined for none. */
 holder?:string;
 bounds:{min:Vector3;max:Vector3};
 dispose():void;
}
export interface RigidSkin{mesh:Mesh;skeleton:Skeleton;dispose():void}

/** Babylon decodes gamma albedo with pow(x, 2.2); encoding with the inverse keeps 8-bit
 * palette colours within one step of the linear source colour. */
export const encodeGamma=(linear:number)=>Math.round(Math.min(1,Math.max(0,linear))**(1/2.2)*255);
/** Limb swings and seated legs leave the rest-pose box; culling uses this margin (m). */
export const RIGID_SKIN_MARGIN=.6;

const materialSignature=(m:PBRMaterial)=>JSON.stringify([m.backFaceCulling,m.twoSidedLighting,m.alpha,m.transparencyMode,m.sideOrientation,m.emissiveColor.asArray(),
 m.environmentIntensity,m.directIntensity,m.specularIntensity,m.metallicF0Factor,m.enableSpecularAntiAliasing,m.useRadianceOverAlpha,m.useSpecularOverAlpha,m.fillMode,m.disableLighting,m.unlit]);

function ancestorIn(node:TransformNode,set:ReadonlySet<TransformNode>):TransformNode|undefined{
 for(let p=node.parent;p;p=p.parent)if(set.has(p as TransformNode))return p as TransformNode;
 return undefined;
}

export function buildRigidSkinTemplate(container:AssetContainer,name:string):RigidSkinTemplate|undefined{
 const scene=container.scene,parts=new Set<TransformNode>(container.transformNodes.filter(n=>n.getClassName()==='TransformNode'));
 if(parts.size<2)return undefined;
 const roots=[...parts].filter(n=>!n.parent||!parts.has(n.parent as TransformNode));
 if(roots.length!==1)return undefined;
 const holder=roots[0].parent as TransformNode|null;
 // Parent before child, so each bone can be created after its parent.
 const order:TransformNode[]=[],visit=(n:TransformNode)=>{order.push(n);for(const c of n.getChildren(undefined,true))if(parts.has(c as TransformNode))visit(c as TransformNode);};
 visit(roots[0]);
 if(order.length!==parts.size)return undefined;
 for(const n of [...container.transformNodes,...container.meshes])n.computeWorldMatrix(true);
 const toHolder=holder?holder.getWorldMatrix().clone().invert():Matrix.Identity();
 const index=new Map(order.map((n,i)=>[n,i]));
 const bones=order.map(n=>{
  const parent=n.parent&&parts.has(n.parent as TransformNode)?n.parent as TransformNode:undefined;
  const bind=parent?n.getWorldMatrix().multiply(parent.getWorldMatrix().clone().invert()):n.getWorldMatrix().multiply(toHolder);
  return {name:n.name,parent:parent?index.get(parent)!:-1,bind};
 });
 const drawables=container.meshes.filter((m):m is Mesh=>m instanceof Mesh&&m.getTotalVertices()>0);
 if(!drawables.length)return undefined;
 const materials:PBRMaterial[]=[];
 for(const mesh of drawables){
  const m=mesh.material;
  if(!(m instanceof PBRMaterial)||mesh.skeleton||mesh.morphTargetManager||mesh.hasThinInstances||!ancestorIn(mesh,parts)||m.getActiveTextures().length||
   m.alpha!==1||m.needAlphaBlendingForMesh(mesh)||m.needAlphaTestingForMesh(mesh)||!mesh.getVerticesData('position')||!mesh.getVerticesData('normal')||!mesh.getIndices())return undefined;
  if(!materials.includes(m))materials.push(m);
 }
 const signature=materialSignature(materials[0]);
 if(materials.some(m=>materialSignature(m)!==signature))return undefined;
 // Babylon picks the front face from the mesh's side orientation (the glTF loader sets
 // counter-clockwise; a new mesh in a right-handed scene defaults to clockwise) and the
 // sign of its world determinant. Two-sided lighting flips normals on back faces, so a
 // wrong front face lights a person from the opposite side.
 const side=drawables[0].sideOrientation;
 const positions:number[]=[],normals:number[]=[],uvs:number[]=[],indices:number[]=[],boneIndices:number[]=[],weights:number[]=[];
 const p=new Vector3(),q=new Vector3(),min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
 for(const mesh of drawables){
  const part=ancestorIn(mesh,parts)!,bone=index.get(part)!,slot=materials.indexOf(mesh.material as PBRMaterial);
  // Rest-pose holder space: the same space the skeleton's bind matrices describe.
  const local=mesh.getWorldMatrix().multiply(toHolder),flip=(local.determinant()<0)!==(mesh.sideOrientation!==side),normalMatrix=local.clone().invert().transpose();
  const pos=mesh.getVerticesData('position')!,nor=mesh.getVerticesData('normal')!,idx=mesh.getIndices()!,base=positions.length/3;
  for(let i=0;i<pos.length;i+=3){
   Vector3.TransformCoordinatesFromFloatsToRef(pos[i],pos[i+1],pos[i+2],local,p);positions.push(p.x,p.y,p.z);
   min.minimizeInPlace(p);max.maximizeInPlace(p);
   Vector3.TransformNormalFromFloatsToRef(nor[i],nor[i+1],nor[i+2],normalMatrix,q);q.normalize();normals.push(q.x,q.y,q.z);
   uvs.push((slot+.5)/materials.length,.5);boneIndices.push(bone,0,0,0);weights.push(1,0,0,0);
  }
  for(let i=0;i<idx.length;i+=3)if(flip)indices.push(base+idx[i],base+idx[i+2],base+idx[i+1]);else indices.push(base+idx[i],base+idx[i+1],base+idx[i+2]);
 }
 const albedo=new Uint8Array(materials.length*4),surface=new Uint8Array(materials.length*4);
 materials.forEach((m,i)=>{
  albedo.set([encodeGamma(m.albedoColor.r),encodeGamma(m.albedoColor.g),encodeGamma(m.albedoColor.b),255],i*4);
  surface.set([0,Math.round((m.roughness??1)*255),Math.round((m.metallic??1)*255),255],i*4);
 });
 const albedoTexture=RawTexture.CreateRGBATexture(albedo,materials.length,1,scene,false,false,Texture.NEAREST_SAMPLINGMODE);
 const surfaceTexture=RawTexture.CreateRGBATexture(surface,materials.length,1,scene,false,false,Texture.NEAREST_SAMPLINGMODE);
 albedoTexture.name=name+' palette';surfaceTexture.name=name+' surface';surfaceTexture.gammaSpace=false;
 for(const t of [albedoTexture,surfaceTexture]){t.wrapU=t.wrapV=Texture.CLAMP_ADDRESSMODE;}
 // Clone the source so loader settings (two-sided lighting, side orientation, AA) carry over.
 const material=materials[0].clone(name+' material');
 material.albedoColor.set(1,1,1);material.albedoTexture=albedoTexture;
 material.metallicTexture=surfaceTexture;material.useRoughnessFromMetallicTextureAlpha=false;
 material.useRoughnessFromMetallicTextureGreen=true;material.useMetallnessFromMetallicTextureBlue=true;
 material.metallic=1;material.roughness=1;
 const mesh=new Mesh(name,scene),data=new VertexData();
 // Typed arrays: the geometry keeps its CPU copy, which as number[] would take twice the heap.
 data.positions=new Float32Array(positions);data.normals=new Float32Array(normals);data.uvs=new Float32Array(uvs);
 data.indices=positions.length/3<65536?new Uint16Array(indices):new Uint32Array(indices);
 data.matricesIndices=new Float32Array(boneIndices);data.matricesWeights=new Float32Array(weights);
 data.applyToMesh(mesh,false);dropPointCache(mesh);mesh.sideOrientation=side;mesh.material=material;mesh.isPickable=false;mesh.receiveShadows=drawables[0].receiveShadows;mesh.setEnabled(false);
 const margin=new Vector3(RIGID_SKIN_MARGIN,RIGID_SKIN_MARGIN,RIGID_SKIN_MARGIN);
 const bounds={min:min.subtract(margin),max:max.add(margin)};
 return {mesh,material,textures:[albedoTexture,surfaceTexture],bones,holder:holder?.name,bounds,
  dispose(){mesh.dispose(false,false);material.dispose(false,false);albedoTexture.dispose();surfaceTexture.dispose();}};
}

/** Babylon's glTF loader raises every scene material's light limit to the scene's light
 * count whenever a later model finishes loading. The instanced part primitives keep the
 * program they first compiled (four lights), so a skin compiled afterwards would pick up
 * extra warm downlights and a costlier shader. Hold the skin at its configured limit. */
export function capLightLimit(material:PBRMaterial,limit=material.maxSimultaneousLights):void{
 let proto:object|null=Object.getPrototypeOf(material),accessor:PropertyDescriptor|undefined;
 while(proto&&!(accessor=Object.getOwnPropertyDescriptor(proto,'maxSimultaneousLights')))proto=Object.getPrototypeOf(proto);
 const get=accessor?.get,set=accessor?.set;if(!get||!set)return;
 set.call(material,Math.min(limit,get.call(material)));
 Object.defineProperty(material,'maxSimultaneousLights',{configurable:true,enumerable:accessor!.enumerable,
  get(){return get.call(this);},set(value:number){set.call(this,Math.min(limit,value));}});
}

/** Replace a person's part primitives with one skinned copy of the template. `nodes`
 * resolves a source node name to the person's instantiated node. */
/** Babylon's Mesh clone (and other bounding refreshes) keep one Vector3 per vertex on the
 * mesh for picking and collisions: about 0.5 MB of heap for a 6,000-vertex person, which is
 * neither pickable nor collidable. Drop it; Babylon rebuilds it from the shared geometry if
 * ever asked. */
function dropPointCache(mesh:Mesh):void{
 const info=(mesh as unknown as {_internalAbstractMeshDataInfo?:{_positions:unknown}})._internalAbstractMeshDataInfo;
 if(info)info._positions=null;
}

export function applyRigidSkin(template:RigidSkinTemplate,nodes:(name:string)=>TransformNode|undefined,name:string,primitives:readonly AbstractMesh[]):RigidSkin|undefined{
 const linked=template.bones.map(b=>nodes(b.name));
 if(linked.some(n=>!n))return undefined;
 const holder=template.holder?nodes(template.holder):linked[0]!.parent as TransformNode|null;
 if(template.holder&&!holder)return undefined;
 const scene=template.mesh.getScene(),skeleton=new Skeleton(name+' skeleton',name+' skeleton',scene),bones:Bone[]=[];
 template.bones.forEach((b,i)=>{const bone=new Bone(b.name,skeleton,b.parent>=0?bones[b.parent]:null,b.bind.clone(),b.bind.clone(),b.bind.clone());bone.linkTransformNode(linked[i]!);bones.push(bone);});
 const mesh=template.mesh.clone(name,holder??null,true);
 mesh.position.setAll(0);mesh.rotationQuaternion=null;mesh.rotation.setAll(0);mesh.scaling.setAll(1);
 mesh.sideOrientation=template.mesh.sideOrientation;mesh.skeleton=skeleton;mesh.numBoneInfluencers=1;mesh.isPickable=false;mesh.receiveShadows=template.mesh.receiveShadows;
 mesh.setBoundingInfo(new BoundingInfo(template.bounds.min,template.bounds.max));dropPointCache(mesh);
 mesh.setEnabled(true);
 for(const primitive of primitives)if(primitive!==mesh&&primitive.getTotalVertices()>0)primitive.dispose(false,false);
 return {mesh,skeleton,dispose(){mesh.dispose(false,false);skeleton.dispose();}};
}

/** Compile the skinned colour and shadow-depth programs while the loading screen covers
 * the scene, so the first visible or shadow-casting resident does not stall a frame. */
export async function warmRigidSkin(mesh:Mesh,shadow:ShadowGenerator|undefined,timeoutMs=4000):Promise<void>{
 const material=mesh.material;if(!material)return;
 await material.forceCompilationAsync(mesh).catch(()=>undefined);
 const sub=mesh.subMeshes?.[0];if(!shadow||!sub||!shadow.getShadowMap())return;
 const start=performance.now();
 while(!shadow.isReady(sub,false,false)&&performance.now()-start<timeoutMs)await new Promise(resolve=>setTimeout(resolve,16));
}
