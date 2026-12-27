import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {UniformBuffer} from '@babylonjs/core/Materials/uniformBuffer';
import type {Color3} from '@babylonjs/core/Maths/math.color';
/** Replace texture chroma, retaining leaf veins/alpha instead of multiplying green. */
export class AutumnFoliage extends MaterialPluginBase {
 amount=0;
 constructor(material:PBRMaterial,private coherentColor?:Color3){super(material,'AutumnFoliage',240,{});this._enable(true);}
 getUniforms(){return {ubo:[{name:'autumnAmount',size:1,type:'float'},{name:'autumnCoherent',size:1,type:'float'},{name:'autumnFixedColor',size:3,type:'vec3'}],fragment:'uniform float autumnAmount; uniform float autumnCoherent; uniform vec3 autumnFixedColor;'};}
 bindForSubMesh(buffer:UniformBuffer){buffer.updateFloat('autumnAmount',this.amount);buffer.updateFloat('autumnCoherent',this.coherentColor?1:0);buffer.updateFloat3('autumnFixedColor',this.coherentColor?.r??0,this.coherentColor?.g??0,this.coherentColor?.b??0);}
 getCustomCode(type:string){if(type!=='fragment')return null;return {CUSTOM_FRAGMENT_UPDATE_ALBEDO:`
 if(autumnCoherent>.5){
  float leafLuma=dot(surfaceAlbedo,vec3(.2126,.7152,.0722));
  surfaceAlbedo=mix(vec3(.13,.30,.045),autumnFixedColor,autumnAmount)*clamp(leafLuma*2.4,.45,1.25);
 }else if(autumnAmount!=0.0){
  float leafLuma=dot(surfaceAlbedo,vec3(.2126,.7152,.0722));
  float treeHue=fract(sin(floor(vPositionW.x*.30)*127.1+floor(vPositionW.z*.30)*311.7)*43758.5453);
  vec3 autumnColor=treeHue<.18?vec3(.34,.46,.14):treeHue<.48?vec3(.92,.65,.12):treeHue<.77?vec3(.81,.30,.06):vec3(.56,.075,.04);
  surfaceAlbedo=mix(surfaceAlbedo,autumnColor*clamp(leafLuma*2.6,.24,1.25),autumnAmount);
 }
 `};}
}
