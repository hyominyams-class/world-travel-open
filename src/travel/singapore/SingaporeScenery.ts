import { countryDefinitions } from '../countries';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import {syncSharedSceneryLights} from './sharedSceneryLights';
import {configureKtx2,canUseKtx2Image,registerSceneKtx2Profiles,type Ktx2ImageProfile} from '../../life/ktx2';
export interface SingaporeAssetPlacement {slug:string;position:number[];height:number;yaw?:number;replace?:string;}
interface SingaporeSceneryAsset {
 url:string;
 sharedTextures?:string[];
 textureProfiles?:Record<string,Ktx2ImageProfile>;
 ktx2?:{version:number;originalPackedPath:string};
}
/** One source container per species, shared geometry/materials, three authored detail levels. */
export class SingaporeScenery {
 private containers:AssetContainer[]=[];private roots:TransformNode[]=[];
 private removeSharedLightSync:()=>void=()=>{};
 readonly meshes:AbstractMesh[]=[];
 static async create(scene:Scene,placements:SingaporeAssetPlacement[],base:AbstractMesh[],shadow:ShadowGenerator,isDead:()=>boolean,staticForest=false){
  const kit=new SingaporeScenery();scene.onDisposeObservable.addOnce(()=>kit.dispose());
  const manifest:Record<string,SingaporeSceneryAsset>=await fetch(countryDefinitions.sg.modelManifest).then(r=>{if(!r.ok)throw Error('Singapore asset manifest');return r.json();});
  for(const slug of new Set(placements.map(p=>p.slug))){
   if(isDead())return kit;const definition=manifest[slug];if(!definition)throw Error('Missing Singapore asset '+slug);
   if(definition.textureProfiles)registerSceneKtx2Profiles(scene,definition.textureProfiles);
   const variant=definition.ktx2?.version===1?definition.ktx2:undefined;
   const original=variant?.originalPackedPath.startsWith('public/assets/')?variant.originalPackedPath.slice('public'.length):definition.url;
   const candidates=definition.sharedTextures?.filter(url=>url.endsWith('.ktx2'))??[];
   const engine=scene.getEngine();
   const supportsVariant=()=>Boolean(variant&&candidates.length&&candidates.every(uri=>canUseKtx2Image(engine.getCaps(),uri,scene)));
   if(supportsVariant())await configureKtx2(engine);
   if(isDead()){kit.dispose();return kit;}
   const url=supportsVariant()?definition.url:original;
   let source:AssetContainer;
   try{source=await LoadAssetContainerAsync(url,scene);}
   catch(error){
    if(isDead()){kit.dispose();return kit;}
    if(url===original)throw error;
    console.warn('Singapore texture variant unavailable; using preserved original',error);
    source=await LoadAssetContainerAsync(original,scene);
   }
   kit.containers.push(source);if(isDead()){kit.dispose();return kit;}
   for(const m of source.materials)if(m instanceof PBRMaterial){m.maxSimultaneousLights=4;m.roughness=Math.max(.45,m.roughness??.7);m.backFaceCulling=false;m.twoSidedLighting=true;}
   if(staticForest)for(const mesh of source.meshes){
    mesh.receiveShadows=true;mesh.isPickable=false;
    if(mesh instanceof Mesh&&mesh.name.includes('LOD0'))for(const [level,distance]of (['broadleaf-shrub','fern'].includes(slug)?[[1,10],[2,24]]:[[1,24],[2,65]])){
     const low=source.meshes.find(m=>m.name===mesh.name.replace('LOD0','LOD'+level));if(low instanceof Mesh)mesh.addLODLevel(distance,low);
    }
   }
   for(const p of placements.filter(p=>p.slug===slug)){
    const prefix=slug==='merlion'?'SG Merlion':p.replace??'SG planting '+slug;
    const instance=source.instantiateModelsToScene(name=>prefix+' '+name,false,staticForest?{doNotInstantiate:false,predicate:node=>!/LOD[12](?:\b|_)/.test(node.name)}:{doNotInstantiate:true});
    const root=new TransformNode(prefix,scene);kit.roots.push(root);root.position.copyFromFloats(p.position[0],p.position[1],p.position[2]);root.scaling.setAll(p.height);root.rotation.y=p.yaw??0;
    for(const node of instance.rootNodes)node.parent=root;
    const meshes=root.getChildMeshes();kit.meshes.push(...meshes);
    if(staticForest){
     // Existing camera/exposure queries also include the authored lower LODs.
     // Keep their exact local surfaces, without drawing them alongside instances.
     const parentFor=(node:TransformNode|null):TransformNode=>{
      if(!node)return root;
      const name=prefix+' '+node.name,existing=root.getDescendants(false).find(n=>n.name===name);
      if(existing instanceof TransformNode)return existing;
      return node.clone(name,parentFor(node.parent instanceof TransformNode?node.parent:null),true)!;
     };
     for(const original of source.meshes)if(original instanceof Mesh&&original.getTotalVertices()>0&&/LOD[12](?:\b|_)/.test(original.name)){
      const query=original.clone(prefix+' '+original.name,parentFor(original.parent instanceof TransformNode?original.parent:null),true)!;
      query.layerMask=0;query.isPickable=false;query.metadata={...query.metadata,queryOnly:true};kit.meshes.push(query);
     }
    }
    for(const mesh of meshes){mesh.isPickable=false;mesh.receiveShadows=true;if(mesh.name.includes('LOD0')){
      if(!staticForest&&mesh instanceof Mesh)for(const [level,distance] of (['broadleaf-shrub','fern'].includes(slug)?[[1,10],[2,24]]:[[1,24],[2,65]])){const low=meshes.find(m=>m.name===mesh.name.replace('LOD0','LOD'+level));if(low instanceof Mesh)mesh.addLODLevel(distance,low);}
      shadow.addShadowCaster(mesh,false);
    }}
    for(const mesh of base)if(p.replace&&mesh.name.startsWith(p.replace))mesh.setEnabled(false);
    if(slug==='broadleaf-shrub'&&p.position[0]===5&&p.position[2]===-20){
      const leaf=meshes.find(m=>m.name.includes('LOD0')&&m.material?.name.includes('SG foliage'));
      const positions=leaf?.getVerticesData('position'),normals=leaf?.getVerticesData('normal');
      if(leaf&&positions){
        const glass=new PBRMaterial('SG foliage droplets',scene);glass.albedoColor=new Color3(.72,.88,.84);glass.metallic=0;glass.roughness=.055;glass.alpha=.6;glass.environmentIntensity=.8;glass.maxSimultaneousLights=4;
        const drops:Mesh[]=[];
        for(let i=0;i<positions.length/3&&drops.length<28;i+=Math.max(1,Math.floor(positions.length/120))){const k=i*3;if(positions[k+1]<.25)continue;const drop=MeshBuilder.CreateSphere('SG leaf droplet source',{diameter:.010,segments:6},scene);drop.position.set(positions[k]+(normals?.[k]??0)*.004,positions[k+1]+(normals?.[k+1]??1)*.004,positions[k+2]+(normals?.[k+2]??0)*.004);drop.material=glass;drops.push(drop);}
        const merged=drops.length?Mesh.MergeMeshes(drops,true,true):null;if(merged){merged.name='SG wet leaf droplets';merged.parent=leaf.parent;merged.position.copyFrom(leaf.position);merged.scaling.copyFrom(leaf.scaling);merged.rotationQuaternion=leaf.rotationQuaternion?.clone()??null;merged.isPickable=false;kit.meshes.push(merged);}scene.onDisposeObservable.addOnce(()=>glass.dispose());
      }
    }

    if(slug==='merlion'){
      const streamRoot=new TransformNode('SG fountain',scene);kit.roots.push(streamRoot);const water=new StandardMaterial('SG fountain water',scene);water.diffuseColor=new Color3(.7,.85,.9);water.emissiveColor.set(.12,.15,.16);water.alpha=.64;water.disableDepthWrite=true;
      const path=Array.from({length:32},(_,i)=>{const t=i/31;return new Vector3(20.55+10*t,7.85-8.05*t*t,-4);});const jet=MeshBuilder.CreateTube('SG Merlion fountain water flow',{path,radius:.095,tessellation:8},scene);jet.parent=streamRoot;jet.material=water;jet.isPickable=false;
      const splash=MeshBuilder.CreateTorus('SG fountain splash',{diameter:1.15,thickness:.035,tessellation:24},scene);splash.position.copyFrom(path.at(-1)!);splash.parent=streamRoot;splash.material=water;splash.isPickable=false;
      let time=0;const pulse=scene.onBeforeRenderObservable.add(()=>{time+=Math.min(.05,scene.getEngine().getDeltaTime()/1000);water.alpha=.60+.06*Math.sin(time*7);splash.scaling.setAll(1+.12*Math.sin(time*4));});scene.onDisposeObservable.addOnce(()=>{scene.onBeforeRenderObservable.remove(pulse);water.dispose();});
    }

    if(staticForest){
     root.computeWorldMatrix(true);root.freezeWorldMatrix();
     for(const node of root.getDescendants(false)){
      if(node instanceof TransformNode){node.computeWorldMatrix(true);node.freezeWorldMatrix();}
      if(node instanceof Mesh)node.doNotSyncBoundingInfo=true;
     }
    }

   }
  }
  if(staticForest)kit.removeSharedLightSync=syncSharedSceneryLights(scene,kit.containers.flatMap(container=>container.meshes.filter((mesh):mesh is Mesh=>mesh instanceof Mesh&&mesh.getTotalVertices()>0)));
  return kit;
 }
 dispose(){this.removeSharedLightSync();this.removeSharedLightSync=()=>{};for(const r of this.roots)r.dispose();for(const c of this.containers)c.dispose();this.roots=[];this.containers=[];}
}
