import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Scene } from '@babylonjs/core/scene';
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial';

const coefficients=['x','y','z','xx','yy','zz','xy','yz','zx'] as const;
export function environmentWeights(night:number,overcast:number):[number,number,number] {
  const n=Math.max(0,Math.min(1,night)),c=Math.max(0,Math.min(1,overcast));
  return [(1-n)*(1-c),(1-n)*c,n];
}

/** Three immutable, offline-filtered maps. Weather blends radiance and diffuse SH. */
export class OutdoorEnvironment {
  readonly weights=new Vector3(1,0,0);
  readonly tint=new Vector3(1,1,1);
  readonly polynomial=Object.fromEntries(coefficients.map(k=>[k,new Vector3()])) as Record<typeof coefficients[number],Vector3>;
  private constructor(readonly maps:CubeTexture[]){}
  static async create(scene:Scene,urls:readonly [string,string,string]):Promise<OutdoorEnvironment> {
    const maps:CubeTexture[]=[];
    try {
      await Promise.all(urls.map(url=>new Promise<void>((resolve,reject)=>{
        const texture=new CubeTexture(url,scene,{
          prefiltered:true,createPolynomials:true,onLoad:()=>resolve(),onError:(message)=>reject(Error(message??'Environment load failed'))});
        // The offline reflection probe was rendered in a right-handed scene.
        texture.invertZ=true;maps.push(texture);
      })));
      const environment=new OutdoorEnvironment(maps);environment.update(0,0);return environment;
    } catch(error){for(const map of maps)map.dispose();throw error;}
  }
  update(night:number,overcast:number,dusk=0,winter=false):void {
    const warmth=dusk*(1-night)*(1-overcast),winterDay=(winter?1:0)*(1-night)*(1-overcast);
    this.tint.set(1+.12*warmth+.06*winterDay,1-.16*warmth,1-.30*warmth-.06*winterDay);
    const weights=environmentWeights(night,overcast);this.weights.copyFromFloats(...weights);
    for(const key of coefficients) {
      const v=this.polynomial[key];v.setAll(0);
      for(let i=0;i<3;i++) {
        const source=this.maps[i].sphericalPolynomial?.[key];
        if(source)v.addInPlaceFromFloats(source.x*weights[i],source.y*weights[i],source.z*weights[i]);
      }
      v.multiplyInPlace(this.tint);
    }
  }
  attach(material:PBRMaterial):void {if(!material.pluginManager?.getPlugin('Weather reflection'))new WeatherReflection(material,this);}
  dispose():void {for(const map of this.maps)map.dispose();}
}

/** Uses Babylon's reflection coordinate/LOD/RGBD routines and preserves its BRDF. */
class WeatherReflection extends MaterialPluginBase {
  /** readySkip (3-10): prepareDefines writes a constant and readiness is the base `true`. */
  static readonly readySkipStatic=true;
  constructor(material:PBRMaterial,private environment:OutdoorEnvironment){
    super(material,'Weather reflection',220,{USE_CUSTOM_REFLECTION:true});this._enable(true);
  }
  prepareDefines(defines:MaterialDefines):void {(defines as MaterialDefines&{USE_CUSTOM_REFLECTION:boolean}).USE_CUSTOM_REFLECTION=true;}
  getSamplers(samplers:string[]):void {samplers.push('overcastReflectionSampler','nightReflectionSampler');}
  getUniforms(){
    const names=['architectureWeights','architectureTint',...coefficients.map(k=>'architecturePoly_'+k)];
    return {ubo:names.map(name=>({name,size:3,type:'vec3'})),fragment:names.map(n=>`uniform vec3 ${n};`).join('\n')};
  }
  bindForSubMesh(buffer:UniformBuffer):void {
    buffer.updateVector3('architectureWeights',this.environment.weights);buffer.updateVector3('architectureTint',this.environment.tint);
    for(const k of coefficients)buffer.updateVector3('architecturePoly_'+k,this.environment.polynomial[k]);
    buffer.setTexture('overcastReflectionSampler',this.environment.maps[1]);buffer.setTexture('nightReflectionSampler',this.environment.maps[2]);
  }
  getCustomCode(shaderType:string){
    if(shaderType!=='fragment')return null;
    const sample=(sampler:string,weight:string)=>`if(architectureWeights.${weight}>0.00001){
      sampleReflectionTexture(alphaG,vReflectionMicrosurfaceInfos,vReflectionInfos,vReflectionColor,
      #if defined(LODINREFLECTIONALPHA) && !defined(REFLECTIONMAP_SKYBOX)
      NdotVUnclamped,
      #endif
      #ifdef LINEARSPECULARREFLECTION
      roughness,
      #endif
      ${sampler},reflectionOut.reflectionCoords,
      #ifndef LODBASEDMICROSFURACE
      reflectionSamplerLow,reflectionSamplerHigh,
      #endif
      #ifdef REALTIME_FILTERING
      vReflectionFilteringInfo,
      #endif
      architectureRadiance);
      reflectionOut.environmentRadiance+=architectureRadiance*architectureWeights.${weight};
    }`;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:'uniform samplerCube overcastReflectionSampler;\nuniform samplerCube nightReflectionSampler;',
      CUSTOM_REFLECTION:`
        createReflectionCoords(vPositionW,normalW,
        #ifdef ANISOTROPIC
        anisotropicOut,
        #endif
        reflectionOut.reflectionCoords);
        vec4 architectureRadiance=vec4(0.0);reflectionOut.environmentRadiance=vec4(0.0);
        ${sample('reflectionSampler','x')}
        ${sample('overcastReflectionSampler','y')}
        ${sample('nightReflectionSampler','z')}
        reflectionOut.environmentRadiance.rgb*=architectureTint;
        vec3 architectureNormal=normalize(vec3(reflectionMatrix*vec4(normalW,0.0)));
        #ifdef REFLECTIONMAP_OPPOSITEZ
        architectureNormal.z*=-1.0;
        #endif
        #ifdef INVERTCUBICMAP
        architectureNormal.y*=-1.0;
        #endif
        vec3 n=architectureNormal;
        reflectionOut.environmentIrradiance=max(vec3(0.0),
          architecturePoly_x*n.x+architecturePoly_y*n.y+architecturePoly_z*n.z+
          architecturePoly_xx*n.x*n.x+architecturePoly_yy*n.y*n.y+architecturePoly_zz*n.z*n.z+
          architecturePoly_xy*n.x*n.y+architecturePoly_yz*n.y*n.z+architecturePoly_zx*n.z*n.x
        )*vReflectionColor.rgb*vReflectionInfos.x;
        #if defined(SS_TRANSLUCENCY) && defined(USESPHERICALFROMREFLECTIONMAP) && (!defined(NORMAL) || !defined(USESPHERICALINVERTEX))
        reflectionOut.irradianceVector=architectureNormal;
        #endif
      `,
    };
  }
}
