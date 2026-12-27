import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Place} from './state';
import {hasWorldPolish} from '../travel/worldPolishLayout';
import type {SingaporeAssetPlacement} from '../travel/singapore/SingaporeScenery';

export function polishSingaporePlanting(place:Place,existing:SingaporeAssetPlacement[]):SingaporeAssetPlacement[]{
 const items=existing.map((p,i)=>({...p,height:p.slug==='palm'?p.height*(.88+(i%5)*.065):p.height}));
 if(place==='sg_marina'){
  for(const x of [-36,-16,5,33])for(const dx of [-2.5,0,2.5])items.push({slug:'broadleaf-shrub',position:[x+dx,.58,6.1],height:1.05,yaw:x+dx});
  for(const [i,x]of [-46,-31,-12,9,28,45].entries())items.push({slug:'palm',position:[x,.08,35.2],height:6.8+(i%3)*.75,yaw:i*1.73});
  for(const [i,x]of [-44,-39,-4,1,25,29].entries())items.push({slug:'broadleaf-shrub',position:[x,.08,34.7],height:1.5+(i%2)*.35,yaw:i*2.4});
 }
 return items;
}

/** Authored geometry is partitioned by material and 32m sectors, loaded before
 * the ready screen and owned by the scene. Original landmark containers survive. */
export async function loadWorldPolish(scene:Scene,place:Place,isDead:()=>boolean):Promise<AbstractMesh[]>{
 if(!hasWorldPolish(place))return [];
 const container=await LoadAssetContainerAsync(`/assets/world-polish-v1/${place}.glb`,scene);
 if(isDead()){container.dispose();return [];}
 container.addAllToScene();scene.onDisposeObservable.addOnce(()=>container.dispose());
 for(const material of container.materials)if(material instanceof PBRMaterial){
  material.maxSimultaneousLights=4;material.backFaceCulling=false;material.twoSidedLighting=true;
  for(const texture of material.getActiveTextures())texture.anisotropicFilteringLevel=4;
 }
 for(const mesh of container.meshes){mesh.isPickable=false;mesh.receiveShadows=true;mesh.metadata={...mesh.metadata,worldPolish:true};mesh.freezeWorldMatrix();}
 // GLB texture RGB used to erase the authored facade palette. Tint the existing
 // seven shared materials rather than spawning one material per building.
 if(place==='eg_cairo'){
  const palette=['#ece0c9','#c4af95','#e0c6a4','#b7a08b','#d5cbb7','#dbc0a5','#bcc7bf'];
  for(const material of scene.materials)if(material instanceof PBRMaterial){
   const match=material.name.match(/city facade (\d)/);if(match)material.albedoColor=Color3.FromHexString(palette[Number(match[1])%palette.length]).toLinearSpace();
   if(material.name==='EG shutters')material.albedoColor=Color3.FromHexString('#5a7975').toLinearSpace();
  }
 }
 if(place==='eg_siwa')for(const material of scene.materials)if(material instanceof PBRMaterial){
  if(/mudbrick/.test(material.name))material.albedoColor=Color3.FromHexString('#c7ab83').toLinearSpace();
  if(/soil/.test(material.name))material.albedoColor=Color3.FromHexString('#aaa98b').toLinearSpace();
 }
 return container.meshes;
}
