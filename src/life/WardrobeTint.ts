import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import type {UniformBuffer} from '@babylonjs/core/Materials/uniformBuffer';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Outfit} from '../travel/wardrobe';

const palette={
 coat:'#245354',ru_coat:'#294d87',rw_layer:'#6c815e',eg_prepare:'#e8d7bb',
 gloves:'#333f4b',ru_gloves:'#29354c'
};
const empty=new Color3(-1,-1,-1);

/** Apply wardrobe colors only to the skinned arms shown in first person. */
export class WardrobeTint extends MaterialPluginBase {
 private sleeve=empty;
 private hand=empty;
 constructor(material:PBRMaterial){super(material,'WardrobeTint',220,{},true,true);}
 set(outfit:Outfit){
  this.sleeve=outfit.layer?Color3.FromHexString(palette[outfit.layer]).toLinearSpace():empty;
  this.hand=outfit.gloves?Color3.FromHexString(palette[outfit.gloves]).toLinearSpace():empty;
 }
 getUniforms(){
  return {ubo:[{name:'wardrobeSleeve',size:3,type:'vec3'},{name:'wardrobeHand',size:3,type:'vec3'}],
   fragment:'uniform vec3 wardrobeSleeve; uniform vec3 wardrobeHand;'};
 }
 bindForSubMesh(buffer:UniformBuffer){
  buffer.updateColor3('wardrobeSleeve',this.sleeve);
  buffer.updateColor3('wardrobeHand',this.hand);
 }
 getCustomCode(type:string):Record<string,string>|null{
  if(type==='vertex')return {CUSTOM_VERTEX_DEFINITIONS:'varying vec3 vWardrobeRest;',CUSTOM_VERTEX_MAIN_BEGIN:'vWardrobeRest=position;'};
  if(type==='fragment')return {CUSTOM_FRAGMENT_DEFINITIONS:'varying vec3 vWardrobeRest;',CUSTOM_FRAGMENT_UPDATE_ALBEDO:`
    bool wardrobePalm=abs(vWardrobeRest.x)>0.174 && vWardrobeRest.y<0.953 && vWardrobeRest.y>0.70;
    vec3 wardrobeFabric=wardrobePalm?wardrobeHand:wardrobeSleeve;
    if(wardrobeFabric.r>=0.0 && vWardrobeRest.y<1.39 && vWardrobeRest.y>0.70)surfaceAlbedo=wardrobeFabric;
  `};
  return null;
 }
}
