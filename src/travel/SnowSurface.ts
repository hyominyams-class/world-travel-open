import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {UniformBuffer} from '@babylonjs/core/Materials/uniformBuffer';

/** Static exterior surfaces only. Roads retain dark cleared tracks and crossing paint. */
export function snowSurfaceKind(name:string):'road'|'surface'|null {
 if(/glass|window|lamp|light|led|skin|hair|coat|trouser|curtain|floor|ceiling|room/i.test(name))return null;
 if(/GN asphalt/.test(name))return 'road';
 return /paving|stone|concrete|roof|snow|sandstone/i.test(name)?'surface':null;
}
export class SnowSurface extends MaterialPluginBase {
 amount=0;
 constructor(material:PBRMaterial,private road:boolean){super(material,'TravelSnowSurface',230,{});this._enable(true);}
 getUniforms(){return {ubo:[{name:'travelSnowCover',size:1,type:'float'}],fragment:'uniform float travelSnowCover;'};}
 bindForSubMesh(buffer:UniformBuffer){buffer.updateFloat('travelSnowCover',this.amount);}
 getCustomCode(type:string){if(type!=='fragment')return null;return {
  CUSTOM_FRAGMENT_DEFINITIONS:`float travelSnowFragmentMask;
  float travelSnowMask(){
   float amount=clamp(travelSnowCover,0.0,1.0);
   if(amount==0.0)return 0.0;
   float up=0.0;
   #ifdef NORMAL
   up=smoothstep(.55,.88,normalize(vNormalW).y);
   #endif
   float grain=sin(vPositionW.x*2.1+sin(vPositionW.z*.9))*sin(vPositionW.z*2.7);
   float cover=${this.road?'smoothstep(.25,.8,grain)*.24':'.88+grain*.10'};
   return up*cover*amount;
  }`,
  // Albedo runs first. Later PBR hooks share the same mask for this fragment.
  CUSTOM_FRAGMENT_UPDATE_ALBEDO:'travelSnowFragmentMask=travelSnowMask();surfaceAlbedo=mix(surfaceAlbedo,vec3(.86,.92,.98),travelSnowFragmentMask);',
  CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS:'metallicRoughness.g=mix(metallicRoughness.g,.92,travelSnowFragmentMask);metallicRoughness.r*=1.0-travelSnowFragmentMask;',
  // A bounded sky-bounce approximation makes snow legible on older baked night surfaces.
  CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION:'finalEmissive+=vec3(.085,.105,.135)*travelSnowFragmentMask;',
  // Baked night maps include the original brown paving colour. Re-tint that contribution too.
  CUSTOM_FRAGMENT_BEFORE_FOG:'float travelSnowLight=clamp(dot(finalColor.rgb,vec3(.2126,.7152,.0722)),0.0,.6);finalColor.rgb=mix(finalColor.rgb,vec3(.18,.22,.28)+travelSnowLight*vec3(.52,.49,.44),travelSnowFragmentMask*.88);',
 };}
}
