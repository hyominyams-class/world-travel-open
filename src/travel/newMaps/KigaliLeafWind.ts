import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {UniformBuffer} from '@babylonjs/core/Materials/uniformBuffer';

/** Small leaf-only displacement. Trunks, roots and collision geometry stay fixed. */
export class KigaliLeafWind extends MaterialPluginBase {
 seconds=0;
 strength=1;
 constructor(material:PBRMaterial){super(material,'KigaliLeafWind',240,{});this._enable(true);}
 getUniforms(){return {ubo:[{name:'kigaliWind',size:2,type:'vec2'}],vertex:'uniform vec2 kigaliWind;'};}
 bindForSubMesh(buffer:UniformBuffer){buffer.updateFloat2('kigaliWind',this.seconds,this.strength);}
 getCustomCode(type:string):Record<string,string>|null{
  return type==='vertex'?{CUSTOM_VERTEX_UPDATE_POSITION:`
   float phase=0.;
   #ifdef INSTANCES
   phase=dot(world3.xz,vec2(.37,.23));
   #endif
   float breeze=.65+.35*sin(kigaliWind.x*.65+phase);
   float tip=smoothstep(0.,.65,positionUpdated.y);
   float flutter=sin(kigaliWind.x*2.1+phase+positionUpdated.x*9.+positionUpdated.z*7.);
   positionUpdated.x+=tip*flutter*breeze*.018*kigaliWind.y;
   positionUpdated.z+=tip*sin(kigaliWind.x*1.5+phase+positionUpdated.y*8.)*.009*kigaliWind.y;
  `}:null;
 }
}
