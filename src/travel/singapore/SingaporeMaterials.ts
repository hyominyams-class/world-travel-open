import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';
import type { LifeWeatherFrame } from '../../life/weather';
/** Bounded vertex motion, no per-leaf JS updates. Trunks keep their anchored silhouette. */
class TropicalWind extends MaterialPluginBase {
 constructor(material:PBRMaterial,private state:{time:number;strength:number}){super(material,'Tropical wind',230,{});this._enable(true);}
 getUniforms(){return {ubo:[{name:'tropicalWind',size:2,type:'vec2'}],vertex:'uniform vec2 tropicalWind;'};}
 bindForSubMesh(buffer:UniformBuffer){buffer.updateFloat2('tropicalWind',this.state.time,this.state.strength);}
 getCustomCode(type:string){return type==='vertex'?{CUSTOM_VERTEX_UPDATE_POSITION:`float modelScale=1.0;
#ifdef INSTANCES
modelScale=max(.01,length(world0.xyz));
#else
modelScale=max(.01,length(world[0].xyz));
#endif
float anchor = smoothstep(0.25,1.0,positionUpdated.y);float sway=sin(tropicalWind.x*2.1+positionUpdated.x*.35+positionUpdated.z*.23);positionUpdated.x += sway*tropicalWind.y*anchor*.10/modelScale;positionUpdated.z += cos(tropicalWind.x*1.7+positionUpdated.x*.24)*tropicalWind.y*anchor*.055/modelScale;`}:null;}
}
export class SingaporeMaterials {
 private readonly wind={time:0,strength:.15};
 private wetMaterials:{mat:PBRMaterial;roughness:number}[]=[];
 private lastWetness?:number;
 private waterNormals?:Texture;
 constructor(scene:Scene){
  for(const mat of scene.materials)if(mat instanceof PBRMaterial){
   if(/SG (leaf|foliage)|^WP leaf /.test(mat.name)){mat.backFaceCulling=false;mat.twoSidedLighting=true;new TropicalWind(mat,this.wind);}
   if(/SG (paving|warm limestone|leaf|foliage|wood|sand)|^WP (warm stone|timber|leaf )/.test(mat.name))this.wetMaterials.push({mat,roughness:mat.roughness??.8});
   if(mat.name==='SG water'){
    // A shared procedural normal moves the existing sky/sun reflection. No
    // extra scene render pass or invented building reflection is introduced.
    this.waterNormals=new Texture('/assets/singapore/textures/water-ripple-normal-v1.webp',scene);
    this.waterNormals.uScale=.08;this.waterNormals.vScale=.08;this.waterNormals.level=.24;
    mat.bumpTexture=this.waterNormals;mat.environmentIntensity=.85;mat.roughness=.20;
   }
  }
  scene.onDisposeObservable.addOnce(()=>this.waterNormals?.dispose());
 }
 update(frame:LifeWeatherFrame,dt:number){
  this.wind.time+=dt;
  this.wind.strength=.15+(frame.gustStrength??0)*2.5;
  const wetness=frame.wetness??0;
  if(wetness!==this.lastWetness){
   this.lastWetness=wetness;
   const roughnessScale=1-wetness*.6;
   for(const {mat,roughness} of this.wetMaterials)mat.roughness=roughness*roughnessScale;
  }
  if(this.waterNormals){
   this.waterNormals.uOffset=(this.wind.time*.006)%1;
   this.waterNormals.vOffset=(this.wind.time*.003)%1;
  }
 }
}
