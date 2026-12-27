import {PBRMaterial}from'@babylonjs/core/Materials/PBR/pbrMaterial';
import {Texture}from'@babylonjs/core/Materials/Textures/texture';
import type {AbstractMesh}from'@babylonjs/core/Meshes/abstractMesh';
import type {Scene}from'@babylonjs/core/scene';
import {MaterialPluginBase}from'@babylonjs/core/Materials/materialPluginBase';
import type {UniformBuffer}from'@babylonjs/core/Materials/uniformBuffer';
class WaterFront extends MaterialPluginBase{
 seconds=0;
 constructor(material:PBRMaterial){super(material,'EG irrigation filling',240,{});this._enable(true);}
 getUniforms(){return{ubo:[{name:'irrigationSeconds',size:1,type:'float'}],fragment:'uniform float irrigationSeconds;'};}
 bindForSubMesh(buffer:UniformBuffer){buffer.updateFloat('irrigationSeconds',this.seconds);}
 getCustomCode(type:string){return type==='fragment'?{CUSTOM_FRAGMENT_UPDATE_ALBEDO:`
 if(abs(vPositionW.x+15.0)<1.5){if(vPositionW.z<42.0-min(20.0,irrigationSeconds)*4.5)discard;}
 else{if(irrigationSeconds<14.67||vPositionW.x> -15.0+max(0.0,irrigationSeconds-14.67)*5.82)discard;}
 `}:null;}
}
/** The authored demonstration channel shares a moving normal map. The Egypt
 * reducer/World still owns when the valve opens and which water meshes show. */
export class EgyptIrrigation{
 private soil?:{material:PBRMaterial;dry:PBRMaterial['albedoColor']};
 private normal:Texture;private materials:PBRMaterial[]=[];private fronts:WaterFront[]=[];private phase=0;
 private readonly flowMeshes:AbstractMesh[];
 private opened?:boolean;
 constructor(scene:Scene,worldMeshes:AbstractMesh[]){
  this.normal=new Texture('/assets/egypt/textures/water-flow-normal-v1.webp',scene);this.normal.uScale=2;this.normal.vScale=5;this.normal.level=.65;
  const soilBeds=worldMeshes.filter(mesh=>mesh.material?.name==='EG soil');
  const source=soilBeds[0]?.material;
  if(source instanceof PBRMaterial){
   const material=source.clone('Siwa irrigated soil')!;
   this.materials.push(material);
   this.soil={material,dry:material.albedoColor.clone()};
   for(const mesh of soilBeds)mesh.material=material;
  }
  this.flowMeshes=worldMeshes.filter(mesh=>mesh.name.startsWith('EG Irrigation flow'));
  for(const mesh of this.flowMeshes){
   if(!(mesh.material instanceof PBRMaterial))continue;const material=mesh.material.clone(mesh.material.name+' moving '+mesh.uniqueId);material.bumpTexture=this.normal;material.roughness=.17;material.metallic=0;mesh.material=material;this.materials.push(material);this.fronts.push(new WaterFront(material));
  }
 }
 update(dt:number,opened:boolean,seconds=0){
  if(opened!==this.opened){
   this.opened=opened;
   for(const mesh of this.flowMeshes)mesh.setEnabled(opened);
  }
  for(const front of this.fronts)front.seconds=opened?seconds:0;
  if(this.soil){
   const wet=opened?Math.min(1,Math.max(0,(seconds-14.67)/5.33)):0;
   this.soil.dry.scaleToRef(1-wet*.28,this.soil.material.albedoColor);
  }
  if(!opened)return;this.phase=(this.phase+Math.min(dt,.1)*.055)%1;this.normal.vOffset=-this.phase;}
 dispose(){for(const m of this.materials)m.dispose();this.materials=[];this.normal.dispose();}
}
