import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {SerializationHelper} from '@babylonjs/core/Misc/decorators.serialization';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Scene} from '@babylonjs/core/scene';
import {encodeGamma} from './rigidCrowdSkin';

/** 3-7 (`buildingMerge`): Myeongdong's street arrives as thirty shop buildings with one mesh
 * per material, and most of those materials are single colours that differ only in albedo,
 * roughness and metalness (six book colours, nine sign boards, steel, mortar, interior
 * shades). Each building's single-colour meshes become one mesh in world space whose
 * vertices point at a texel of a shared palette (albedo, roughness, metallic), so a shop
 * draws once instead of up to fifteen times. Materials are grouped by everything else
 * Babylon serialises (plugins included), so a palette only holds colours that could already
 * share one material. The merged mesh replaces its sources before shadows, picking,
 * camera occlusion and batching see the scene, so those systems use the same triangles
 * and no geometry is kept twice. Lamps, glass, emission and textured surfaces stay. */

export interface BuildingMergeOptions{
 /** The building a mesh belongs to, or undefined to leave it alone. */
 building:(mesh:AbstractMesh)=>string|undefined;
 /** Materials whose reflections come from a local probe added later; they get their own palette. */
 reflective?:(material:PBRMaterial)=>boolean;
 /** Materials the scene changes per material later (rain, night glow); left as they are. */
 keep?:(material:PBRMaterial)=>boolean;
 /** Re-attaches the scene's own material plugins, which Babylon cannot clone. */
 prepare?:(material:PBRMaterial)=>void;
}
export interface BuildingMerge{
 meshes:Mesh[];sources:Mesh[];
 /** Palette materials whose sources take a probe reflection; assign it to these as well. */
 reflective:PBRMaterial[];
 materials:PBRMaterial[];textures:RawTexture[];
}

const varying=['albedo','metallic','roughness','id','name','uniqueId','tags','metadata'];
/** Everything Babylon serialises about a material except its colour inputs and identity. */
export function colourSignature(material:PBRMaterial):string{
 const data=material.serialize() as Record<string,unknown>;
 for(const key of varying)delete data[key];
 return JSON.stringify([data,material.sideOrientation]);
}

export function mergeable(mesh:AbstractMesh):mesh is Mesh{
 const m=mesh.material;
 return mesh instanceof Mesh&&m instanceof PBRMaterial&&mesh.getClassName()==='Mesh'&&mesh.isEnabled()&&mesh.isVisible&&mesh.visibility===1&&
  !mesh.hasInstances&&!mesh.hasThinInstances&&!mesh.skeleton&&!mesh.morphTargetManager&&!mesh.bakedVertexAnimationManager&&!mesh.actionManager&&
  mesh.billboardMode===0&&!mesh.getLODLevels().length&&mesh.subMeshes?.length===1&&!mesh.getChildren().length&&
  mesh.isVerticesDataPresent('position')&&mesh.isVerticesDataPresent('normal')&&!mesh.isVerticesDataPresent('color')&&!!mesh.getIndices()?.length&&
  !m.getActiveTextures().length&&m.alpha===1&&!m.needAlphaBlendingForMesh(mesh)&&!m.needAlphaTestingForMesh(mesh)&&
  m.emissiveColor.r===0&&m.emissiveColor.g===0&&m.emissiveColor.b===0&&!/lamp|window|glass/i.test(m.name);
}

export function mergeBuildingColours(scene:Scene,meshes:readonly AbstractMesh[],options:BuildingMergeOptions):BuildingMerge{
 const result:BuildingMerge={meshes:[],sources:[],reflective:[],materials:[],textures:[]};
 // Palette classes: materials that differ only in colour, split by probe reflection.
 const classes=new Map<string,{materials:PBRMaterial[];reflective:boolean;buildings:Map<string,Mesh[]>}>();
 for(const mesh of meshes){
  const building=options.building(mesh);
  if(building===undefined||!mergeable(mesh)||options.keep?.(mesh.material as PBRMaterial))continue;
  const material=mesh.material as PBRMaterial,reflective=!!options.reflective?.(material),key=colourSignature(material)+(reflective?'|probe':'');
  const entry=classes.get(key)??{materials:[] as PBRMaterial[],reflective,buildings:new Map<string,Mesh[]>()};classes.set(key,entry);
  if(!entry.materials.includes(material))entry.materials.push(material);
  // Sources lit by different lights stay apart; the merged mesh takes over their light lists.
  const group=building+'|'+mesh.lightSources.map(l=>l.uniqueId).join(',');
  const list=entry.buildings.get(group)??[];list.push(mesh);entry.buildings.set(group,list);
 }
 let index=0;
 for(const entry of classes.values()){
  const groups=[...entry.buildings].filter(([,list])=>list.length>1);
  if(!groups.length)continue;
  const {materials}=entry,name=`Building colours ${index}`;
  const material=paletteMaterial(materials[0],name);options.prepare?.(material);
  // A scene plugin that `prepare` did not restore would change the look.
  if(pluginNames(material)!==pluginNames(materials[0])){material.dispose();continue;}
  index++;
  const albedo=new Uint8Array(materials.length*4),surface=new Uint8Array(materials.length*4);
  materials.forEach((m,i)=>{
   albedo.set([encodeGamma(m.albedoColor.r),encodeGamma(m.albedoColor.g),encodeGamma(m.albedoColor.b),255],i*4);
   surface.set([0,Math.round((m.roughness??1)*255),Math.round((m.metallic??1)*255),255],i*4);
  });
  const albedoTexture=RawTexture.CreateRGBATexture(albedo,materials.length,1,scene,false,false,Texture.NEAREST_SAMPLINGMODE);
  const surfaceTexture=RawTexture.CreateRGBATexture(surface,materials.length,1,scene,false,false,Texture.NEAREST_SAMPLINGMODE);
  albedoTexture.name=name+' palette';surfaceTexture.name=name+' surface';surfaceTexture.gammaSpace=false;
  for(const t of [albedoTexture,surfaceTexture])t.wrapU=t.wrapV=Texture.CLAMP_ADDRESSMODE;
  material.albedoColor.set(1,1,1);material.albedoTexture=albedoTexture;
  material.metallicTexture=surfaceTexture;material.useRoughnessFromMetallicTextureAlpha=false;
  material.useRoughnessFromMetallicTextureGreen=true;material.useMetallnessFromMetallicTextureBlue=true;
  material.metallic=1;material.roughness=1;
  result.materials.push(material);result.textures.push(albedoTexture,surfaceTexture);
  if(entry.reflective)result.reflective.push(material);
  for(const [group,sources] of groups){
   const building=group.slice(0,group.indexOf('|'));
   const mesh=mergeSources(scene,`${name} ${building}`,sources,materials);
   mesh.material=material;mesh.metadata={buildingMerge:{building,sources:sources.length}};
   for(const light of scene.lights){
    if(light.includedOnlyMeshes.includes(sources[0]))light.includedOnlyMeshes.push(mesh);
    if(light.excludedMeshes.includes(sources[0]))light.excludedMeshes.push(mesh);
   }
   result.meshes.push(mesh);result.sources.push(...sources);
  }
 }
 return result;
}

/** A copy of a source carrying its loader and scene settings (two-sided lighting, light limit)
 * and Babylon's own PBR plugins. Material.clone would also try to rebuild the scene's custom
 * plugins by class name, which they are not registered under; `prepare` attaches those. */
function paletteMaterial(source:PBRMaterial,name:string):PBRMaterial{
 const material=SerializationHelper.Clone(()=>new PBRMaterial(name,source.getScene()),source);
 material.id=name;material.name=name;source.stencil.copyTo(material.stencil);
 for(const plugin of source.pluginManager?._plugins??[]){const target=material.pluginManager?.getPlugin(plugin.name);if(target)plugin.copyTo(target);}
 return material;
}
const pluginNames=(material:PBRMaterial)=>(material.pluginManager?._plugins??[]).map(p=>p.name).sort().join(',');

/** World-space copy of the sources; each vertex carries the palette texel of its material. */
function mergeSources(scene:Scene,name:string,sources:readonly Mesh[],materials:readonly PBRMaterial[]):Mesh{
 // Babylon picks the front face from the mesh's side orientation and the sign of its world
 // determinant; keep the first source's orientation and flip the winding of any that differ.
 const side=sources[0].sideOrientation;
 let vertices=0,triangles=0;for(const mesh of sources){vertices+=mesh.getTotalVertices();triangles+=mesh.getIndices()!.length;}
 // Normals as normalised bytes and palette u as normalised shorts, 4 bytes each like the
 // loader's quantised sources; positions stay float in world space.
 const positions=new Float32Array(vertices*3),normals=new Int8Array(vertices*4),uvs=new Uint16Array(vertices*2);
 const indices=vertices<65536?new Uint16Array(triangles):new Uint32Array(triangles);
 const p=new Vector3(),n=new Vector3();let base=0,at=0;
 for(const mesh of sources){
  const world=mesh.computeWorldMatrix(true),normalMatrix=world.clone().invert().transpose();
  const flip=(world.determinant()<0)!==(mesh.sideOrientation!==side);
  const pos=mesh.getVerticesData('position')!,nor=mesh.getVerticesData('normal')!,idx=mesh.getIndices()!;
  const u=Math.round((materials.indexOf(mesh.material as PBRMaterial)+.5)/materials.length*65535);
  for(let i=0,v=base;i<pos.length;i+=3,v++){
   Vector3.TransformCoordinatesFromFloatsToRef(pos[i],pos[i+1],pos[i+2],world,p);positions[v*3]=p.x;positions[v*3+1]=p.y;positions[v*3+2]=p.z;
   Vector3.TransformNormalFromFloatsToRef(nor[i],nor[i+1],nor[i+2],normalMatrix,n);n.normalize();normals[v*4]=Math.round(n.x*127);normals[v*4+1]=Math.round(n.y*127);normals[v*4+2]=Math.round(n.z*127);
   uvs[v*2]=u;uvs[v*2+1]=32768;
  }
  for(let i=0;i<idx.length;i+=3){
   indices[at++]=base+idx[i];
   if(flip){indices[at++]=base+idx[i+2];indices[at++]=base+idx[i+1];}else{indices[at++]=base+idx[i+1];indices[at++]=base+idx[i+2];}
  }
  base+=pos.length/3;
 }
 const mesh=new Mesh(name,scene),engine=scene.getEngine();
 mesh.setVerticesData(VertexBuffer.PositionKind,positions,false);
 mesh.setVerticesBuffer(new VertexBuffer(engine,normals,VertexBuffer.NormalKind,{updatable:false,size:3,stride:4,useBytes:true,type:VertexBuffer.BYTE,normalized:true}));
 mesh.setVerticesBuffer(new VertexBuffer(engine,uvs,VertexBuffer.UVKind,{updatable:false,size:2,stride:4,useBytes:true,type:VertexBuffer.UNSIGNED_SHORT,normalized:true}));
 mesh.setIndices(indices,vertices);
 mesh.sideOrientation=side;mesh.isPickable=sources[0].isPickable;mesh.receiveShadows=sources[0].receiveShadows;
 mesh.layerMask=sources[0].layerMask;mesh.renderingGroupId=sources[0].renderingGroupId;
 mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();
 return mesh;
}
