import {Light} from '@babylonjs/core/Lights/light';
import type {Effect} from '@babylonjs/core/Materials/effect';
import type {Scene} from '@babylonjs/core/scene';

/** 3-5 (`lightBindCache`): travel scenes run without uniform buffers, so Babylon sends every
 * light's values to the shader before every draw: Gangnam made about 7,000 light binds a
 * frame for about 400 draws. Uniform values stay on a WebGL program until they are set
 * again, and a light's values do not change within a frame, so once a light has been sent
 * to a program's slot in this frame the next draw with that program and slot needs only
 * its textures and shadow map rebound. The cache is per program, slot and render id, so
 * a different light in the slot, a new frame or a rebuilt program sends everything again. */

interface Slots{renderId:number;lights:(Light|undefined)[];specular:boolean[]}
type BindLight=(this:Light,lightIndex:number,scene:Scene,effect:Effect,useSpecular:boolean,receiveShadows?:boolean)=>void;
interface LightInternals{_bindLight:BindLight;_uniformBuffer:{useUbo:boolean;bindToEffect(effect:Effect,name:string):void}}

const scenes=new WeakSet<Scene>();
const bound=new WeakMap<object,Slots>();
const indexText=Array.from({length:32},(_,i)=>String(i)),blockText=indexText.map(i=>'Light'+i);
let original:BindLight|undefined;

function install():void{
 if(original)return;
 const proto=Light.prototype as unknown as LightInternals;
 const base=proto._bindLight;original=base;
 proto._bindLight=function(this:Light,lightIndex,scene,effect,useSpecular,receiveShadows=true){
  const uniforms=(this as unknown as LightInternals)._uniformBuffer;
  if(!scenes.has(scene)||uniforms.useUbo){base.call(this,lightIndex,scene,effect,useSpecular,receiveShadows);return;}
  const program=(effect as unknown as {_pipelineContext?:object})._pipelineContext??effect,renderId=scene.getRenderId();
  let slots=bound.get(program);
  if(!slots){slots={renderId,lights:[],specular:[]};bound.set(program,slots);}
  else if(slots.renderId!==renderId){slots.renderId=renderId;slots.lights.length=0;}
  if(slots.lights[lightIndex]!==this||slots.specular[lightIndex]!==useSpecular){
   slots.lights[lightIndex]=this;slots.specular[lightIndex]=useSpecular;
   base.call(this,lightIndex,scene,effect,useSpecular,receiveShadows);return;
  }
  // The program already holds this light's values; texture units are shared, so rebind those.
  // Shadow parameters go through the light's buffer, which must point at this program.
  const index=indexText[lightIndex]??String(lightIndex);
  uniforms.bindToEffect(effect,blockText[lightIndex]??'Light'+index);
  this.transferTexturesToEffect(effect,index);
  if(scene.shadowsEnabled&&this.shadowEnabled&&receiveShadows)(this.getShadowGenerator(scene.activeCamera)??this.getShadowGenerator())?.bindShadowLight(index,effect);
 };
}

/** Use the cache for one scene until it is disposed. */
export function enableLightBindCache(scene:Scene):void{
 install();scenes.add(scene);
 scene.onDisposeObservable.addOnce(()=>scenes.delete(scene));
}
