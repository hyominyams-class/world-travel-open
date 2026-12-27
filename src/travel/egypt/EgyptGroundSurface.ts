import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
/** Large, authored ground variation complements the metre-scale grain texture.
 * World coordinates avoid the repeated carpet pattern on the broad plateau. */
export class EgyptGroundSurface extends MaterialPluginBase{
 constructor(material:PBRMaterial){super(material,'Egypt ground variation',225,{});this._enable(true);}
 getCustomCode(type:string){return type==='fragment'?{CUSTOM_FRAGMENT_UPDATE_ALBEDO:`
 float egMacro=0.50+0.16*sin(vPositionW.x*0.083+sin(vPositionW.z*0.037)*2.0)+0.13*cos(vPositionW.z*0.062-vPositionW.x*0.021)+0.08*sin(vPositionW.x*0.21+vPositionW.z*0.13);
 surfaceAlbedo*=mix(vec3(0.82,0.79,0.72),vec3(1.06,1.03,0.96),clamp(egMacro,0.0,1.0));
 `}:null;}
}
