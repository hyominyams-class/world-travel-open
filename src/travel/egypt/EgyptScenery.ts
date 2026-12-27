import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import {canUseKtx2Image,configureKtx2} from '../../life/ktx2';
import type {OriginalAlbedoCapture} from '../../life/OriginalAlbedoCapture';
import treeTextureVariants from './treeTextures.generated.json';
type TreeTextureVariant={url:string;textureUrl:string;originalTextureUrl:string};
export interface EgyptTree{slug:'date-palm'|'olive-tree';position:number[];height:number;yaw:number;prefix:string;detail?:'background';}
/** Shared materials and geometry; each species has three distance levels. */
export class EgyptScenery{
 private sources:AssetContainer[]=[];private roots:TransformNode[]=[];readonly meshes:AbstractMesh[]=[];
 static async create(scene:Scene,trees:EgyptTree[],shadow:ShadowGenerator,isDead:()=>boolean,photoAlbedos?:OriginalAlbedoCapture){
  const kit=new EgyptScenery();scene.onDisposeObservable.addOnce(()=>kit.dispose());
  const engine=scene.getEngine();
  for(const slug of new Set(trees.map(t=>t.slug))){
   const levels:AssetContainer[]=[];
   for(const suffix of ['v1','lod1','lod2']){
    const original=`/assets/egypt/models/${slug}-${suffix}.glb`;
    const variant=(treeTextureVariants as Record<string,TreeTextureVariant|undefined>)[original];
    let url=original;
    if(variant&&canUseKtx2Image(engine.getCaps(),variant.textureUrl)){
     await configureKtx2(engine,true,'etc1s');
     if(canUseKtx2Image(engine.getCaps(),variant.textureUrl))url=variant.url;
    }
    if(isDead()){kit.dispose();return kit;}
    let c:AssetContainer;
    try{c=await LoadAssetContainerAsync(url,scene);}
    catch(error){
     if(isDead()){kit.dispose();return kit;}
     if(url===original)throw error;
     c=await LoadAssetContainerAsync(original,scene);
    }
    kit.sources.push(c);levels.push(c);
    if(isDead()){kit.dispose();return kit;}
    for(const mesh of c.meshes)mesh.receiveShadows=true;
    for(const material of c.materials)if(material instanceof PBRMaterial){
     material.backFaceCulling=false;material.twoSidedLighting=true;material.maxSimultaneousLights=4;material.metallic=0;
     if(variant?.originalTextureUrl)photoAlbedos?.register(material,variant.textureUrl,
      {url:variant.originalTextureUrl,width:2048,height:2048});
    }
   }
   for(const tree of trees.filter(t=>t.slug===slug)){
    const root=new TransformNode(tree.prefix,scene);root.position.copyFromFloats(tree.position[0],tree.position[1],tree.position[2]);root.scaling.setAll(tree.height);root.rotation.y=tree.yaw;kit.roots.push(root);
    const selected=tree.detail==='background'?[levels[2]]:levels;
    const meshes=selected.map((c,i)=>{const instance=c.instantiateModelsToScene(name=>`${tree.prefix} LOD${tree.detail==='background'?2:i} ${name}`,false,{doNotInstantiate:tree.detail!=='background'});for(const node of instance.rootNodes)node.parent=root;return instance.rootNodes.flatMap(n=>n.getChildMeshes()).filter(m=>m.getTotalVertices()>0);});
    for(const m of meshes.flat()){m.isPickable=false;if(m instanceof Mesh)m.receiveShadows=true;}
    for(const [index,m]of meshes[0].entries()){if(m instanceof Mesh&&tree.detail!=='background'){for(const [level,distance]of [[1,24],[2,60]]){const low=meshes[level][index];if(low instanceof Mesh)m.addLODLevel(distance,low);}shadow.addShadowCaster(m,false);}}
    // The complete tree hierarchy is static, including every LOD. Preserve its
    // geometry, shading and distances while avoiding per-frame matrix/bounds work.
    root.computeWorldMatrix(true);root.freezeWorldMatrix();
    for(const node of root.getDescendants(false)){
     if(node instanceof TransformNode){node.computeWorldMatrix(true);node.freezeWorldMatrix();}
     if(node instanceof Mesh)node.doNotSyncBoundingInfo=true;
    }
    // Babylon selects lower geometry through the high mesh's LOD chain. Only
    // that reference belongs in the shared world/camera/shadow registry.
    kit.meshes.push(...meshes[0]);
   }
  }return kit;
 }
 dispose(){for(const root of this.roots)root.dispose();for(const source of this.sources)source.dispose();this.roots=[];this.sources=[];}
}
