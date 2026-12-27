import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {AssetContainer,InstantiatedEntries} from '@babylonjs/core/assetContainer';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type {GraphicsQuality} from '../../life/graphicsQuality';
import {canUseKtx2Image,configureKtx2,registerSceneKtx2Profiles} from '../../life/ktx2';
import {DistanceAlbedoLod} from '../../life/DistanceAlbedoLod';
import type {OriginalAlbedoCapture} from '../../life/OriginalAlbedoCapture';
import {gizaPropLod,gizaPropWantsOriginal,selectGizaProps,type GizaPropAsset,type GizaPropKind,type GizaPropPlacement} from './gizaPropPolicy';
type Prop={spec:GizaPropPlacement;roots:TransformNode[];entries:InstantiatedEntries[];meshes:AbstractMesh[][];lod:number;visible:boolean;casting:boolean};
type TextureView={fov:number;height:number;locked:boolean};
export class GizaPropScenery{
 private sources:AssetContainer[]=[];private props:Prop[]=[];readonly meshes:AbstractMesh[]=[];private clock=1;private shadow?:ShadowGenerator;private dead=false;
 private textureLods=new Map<GizaPropKind,DistanceAlbedoLod>();
 static async create(scene:Scene,assets:GizaPropAsset[],placements:GizaPropPlacement[],isDead:()=>boolean,photos?:OriginalAlbedoCapture){
  const kit=new GizaPropScenery();scene.onDisposeObservable.addOnce(()=>kit.dispose());
  try{
  for(const asset of assets){
   const levels:AssetContainer[]=[];const materials=new Map<string,PBRMaterial>();
   const candidate=photos&&Array.isArray(asset.textureLod?.models)&&asset.textureLod.models.length===asset.urls.length?asset.textureLod:undefined;
   const engine=scene.getEngine(),caps=engine.getCaps();
   if(candidate){
    registerSceneKtx2Profiles(scene,{[candidate.textureUrl]:{width:1024,height:1024}});
    if(canUseKtx2Image(caps,candidate.textureUrl,scene))await configureKtx2(engine);
   }
   if(kit.dead||isDead()){kit.dispose();return kit;}
   const useVariant=candidate&&canUseKtx2Image(caps,candidate.textureUrl,scene);
   const loadLevel=async(url:string,level:number)=>{
    if(useVariant){
     try{return await LoadAssetContainerAsync(candidate.models[level].url,scene);}
     catch(error){
      if(kit.dead||isDead())return;
      console.warn('Giza prop texture variant unavailable; using original model',error);
     }
    }
    return LoadAssetContainerAsync(url,scene);
   };
   // Consume results in level order so the near model still supplies shared materials.
   for(let start=0;start<asset.urls.length;start+=2){
    const results=await Promise.allSettled(asset.urls.slice(start,start+2).map((url,i)=>loadLevel(url,start+i)));
    if(kit.dead||isDead()){
     for(const result of results)if(result.status==='fulfilled')result.value?.dispose();
     kit.dispose();return kit;
    }
    for(const result of results)if(result.status==='fulfilled'&&result.value){
     const c=result.value;
     kit.sources.push(c);levels.push(c);
     for(const m of c.meshes){m.receiveShadows=true;if(m.material instanceof PBRMaterial){const name=m.material.name;if(!materials.has(name))materials.set(name,m.material);const shared=materials.get(name)!;m.material=shared;shared.maxSimultaneousLights=4;}}
    }
    const failure=results.find(result=>result.status==='rejected');
    if(failure)throw failure.reason;
   }
   if(useVariant){
    const material=materials.get(candidate.material),low=material?.albedoTexture;
    if(material&&low instanceof Texture&&low.url?.endsWith(candidate.textureUrl)){
     const original={url:candidate.originalUrl,width:2048,height:2048};
     photos?.register(material,candidate.textureUrl,original);
     if(caps.maxTextureSize>=2048){
      kit.textureLods.set(asset.kind,new DistanceAlbedoLod(scene,material,low,{...original,originalUrl:original.url}));
     }
    }
   }
   for(const spec of placements.filter(p=>p.kind===asset.kind)){
    const roots:TransformNode[]=[],entries:InstantiatedEntries[]=[],meshes:AbstractMesh[][]=[];
    for(let i=0;i<3;i++){
     const e=levels[i].instantiateModelsToScene(n=>`${spec.id} LOD${i} ${n}`,false,{doNotInstantiate:false}),root=new TransformNode(`${spec.id} LOD${i}`,scene);root.position.copyFromFloats(spec.at[0],spec.at[1],spec.at[2]);root.rotation.y=spec.yaw;root.scaling.setAll(spec.scale);for(const n of e.rootNodes)n.parent=root;
     const group=root.getChildMeshes().filter(m=>m.getTotalVertices()>0);root.computeWorldMatrix(true);root.freezeWorldMatrix();for(const m of group){m.isPickable=false;m.metadata={...m.metadata,gizaProp:true};m.computeWorldMatrix(true);m.freezeWorldMatrix();m.doNotSyncBoundingInfo=true;kit.meshes.push(m);}root.setEnabled(false);roots.push(root);entries.push(e);meshes.push(group);
    }
    kit.props.push({spec,roots,entries,meshes,lod:-1,visible:false,casting:false});
   }
  }
  return kit;
  }catch(error){kit.dispose();throw error;}
 }
 async warm(){
  const representatives=new Map<string,AbstractMesh>();
  for(const p of this.props)for(const group of p.meshes)for(const mesh of group){const source=(mesh as AbstractMesh&{sourceMesh?:AbstractMesh}).sourceMesh??mesh;representatives.set(`${mesh.material?.uniqueId}-${source.uniqueId}`,mesh);}
  for(const mesh of representatives.values())await mesh.material?.forceCompilationAsync(mesh,{useInstances:true});
 }
 update(dt:number,viewer:Vector3,quality:GraphicsQuality,shadow:ShadowGenerator,textureView?:TextureView){
  if(this.dead)return;this.clock+=dt;
  if(shadow!==this.shadow){for(const p of this.props){if(p.casting)for(const m of p.meshes[p.lod]??[])this.shadow?.removeShadowCaster(m,false);p.casting=false;}this.shadow=shadow;this.clock=1;}
  if(this.clock<.5)return;this.clock=0;
  const rows=this.props.map(p=>({id:p.spec.id,kind:p.spec.kind,distance:Math.hypot(viewer.x-p.spec.at[0],viewer.z-p.spec.at[2]),visible:p.visible})),selected=new Set(selectGizaProps(rows,quality));let casters=0;
  for(let i=0;i<this.props.length;i++){
   const p=this.props[i],distance=rows[i].distance,visible=selected.has(p.spec.id),lod=gizaPropLod(p.spec.kind,distance),casting=visible&&distance<20&&(p.spec.kind==='canopy'||casters<(quality==='high'?4:2));
   if(casting&&p.spec.kind!=='canopy')casters++;
   if(p.casting&&(p.lod!==lod||!casting))for(const m of p.meshes[p.lod]??[])shadow.removeShadowCaster(m,false);
   if(p.visible!==visible||p.lod!==lod){for(let level=0;level<3;level++)p.roots[level].setEnabled(visible&&level===lod);}
   if(casting&&(!p.casting||p.lod!==lod))for(const m of p.meshes[lod])shadow.addShadowCaster(m,false);
   p.visible=visible;p.lod=lod;p.casting=casting;
  }
  if(textureView&&!textureView.locked){
   for(const [kind,lod] of this.textureLods){
    const nearest=rows.reduce((closest,row)=>row.kind===kind&&selected.has(row.id)?Math.min(closest,row.distance):closest,Infinity);
    lod.setNear(gizaPropWantsOriginal(kind,nearest,textureView.fov,textureView.height,lod.state.near));
   }
  }
 }
 get stats(){return{total:this.props.length,visible:this.props.filter(p=>p.visible).length,sourceLoads:this.sources.length,instanceMeshes:this.meshes.filter(m=>m.getClassName()==='InstancedMesh').length,lods:[0,1,2].map(i=>this.props.filter(p=>p.visible&&p.lod===i).length),shadowGroups:this.props.filter(p=>p.casting).length,
  textures:Object.fromEntries([...this.textureLods].map(([kind,lod])=>[kind,lod.state]))};}
 dispose(){if(this.dead)return;this.dead=true;for(const lod of this.textureLods.values())lod.dispose();this.textureLods.clear();for(const p of this.props){for(const e of p.entries)e.dispose();for(const r of p.roots)r.dispose();}for(const source of this.sources)source.dispose();this.props=[];this.sources=[];}
}
