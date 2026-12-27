import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
/** Broad wet/dry variation over asphalt only; no effect on snow or wall materials. */
export class NightRoadSurface extends MaterialPluginBase{
 constructor(material:PBRMaterial){super(material,'NightRoadSurface',215,{});this._enable(true);}
 getCustomCode(type:string){if(type!=='fragment')return null;return {
  CUSTOM_FRAGMENT_DEFINITIONS:`float nightRoadGrain;
float nightRoadHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nightRoadNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(nightRoadHash(i),nightRoadHash(i+vec2(1.,0.)),f.x),mix(nightRoadHash(i+vec2(0.,1.)),nightRoadHash(i+vec2(1.)),f.x),f.y);}`,
  CUSTOM_FRAGMENT_UPDATE_ALBEDO:'nightRoadGrain = nightRoadNoise(vPositionW.xz*.34); surfaceAlbedo *= mix(0.72,1.0,nightRoadGrain);',
  CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS:'metallicRoughness.g = mix(0.30,0.66,smoothstep(0.28,0.72,nightRoadGrain));'
 };}
}
