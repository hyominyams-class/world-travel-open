import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {gizaTouch} from './gizaLayout';
/** The monument and a small tactile model share one geometry family and textures. */
export async function loadSphinx(scene:Scene,shadow:ShadowGenerator,isDead:()=>boolean):Promise<AbstractMesh[]>{
 const sources:AssetContainer[]=[];
 for(const level of ['v1','lod1','lod2']){
  const container=await LoadAssetContainerAsync(`/assets/egypt/landmarks/sphinx-meshy-${level}.glb`,scene);
  sources.push(container);if(isDead()){for(const c of sources)c.dispose();return [];}
 }
 const materials=sources[0].materials;for(const material of materials)if(material instanceof PBRMaterial){material.maxSimultaneousLights=4;material.metallic=0;for(const t of material.getActiveTextures())t.anisotropicFilteringLevel=4;}
 const meshes:AbstractMesh[]=[],roots:TransformNode[]=[];
 for(const spec of [{name:'Great Sphinx landmark',at:[229.1065,0,127.425],scale:1,distances:[140,280]},{name:'Sphinx tactile model',at:[...gizaTouch.sphinx.model],scale:.0167,distances:[10,28]}]){
  const root=new TransformNode(spec.name,scene);root.position.set(...spec.at as [number,number,number]);root.scaling.setAll(spec.scale);roots.push(root);
  const levels=sources.map((source,i)=>{const copy=source.instantiateModelsToScene(name=>`${spec.name} LOD${i} ${name}`,false,{doNotInstantiate:true});for(const n of copy.rootNodes)n.parent=root;return copy.rootNodes.flatMap(n=>n.getChildMeshes()).filter(m=>m.getTotalVertices()>0);});
  for(const level of levels)for(const [i,m]of level.entries()){m.material=materials[i%materials.length];m.isPickable=false;m.receiveShadows=true;m.metadata={...m.metadata,sphinx:true,tactile:spec.scale<1};}
  for(const [i,m]of levels[0].entries())if(m instanceof Mesh){for(const [j,distance]of spec.distances.entries())if(levels[j+1][i] instanceof Mesh)m.addLODLevel(distance,levels[j+1][i] as Mesh);if(spec.scale<1)shadow.addShadowCaster(m,false);}
  meshes.push(...levels[0]);
 }
 scene.onDisposeObservable.addOnce(()=>{for(const root of roots)root.dispose();for(const c of sources)c.dispose();});return meshes;
}
