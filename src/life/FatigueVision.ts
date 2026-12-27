import {Effect} from '@babylonjs/core/Materials/effect';
import {PostProcess} from '@babylonjs/core/PostProcesses/postProcess';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import type {Camera} from '@babylonjs/core/Cameras/camera';
import {fatigueVisionProfile} from './renderProfile';

// A normalized ellipse protects the central 60% at every aspect ratio.
// The nine-tap kernel is bounded in CSS pixels, not physical screen pixels.
Effect.ShadersStore.fatigueVisionFragmentShader=`
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform float strength;
uniform float heat;
uniform float clock;
uniform vec2 cssPixel;
uniform vec2 clearEdge;
uniform float radiusCss;
void main(void) {
 float peripheral=smoothstep(clearEdge.x,clearEdge.y,length(vUV-vec2(0.5)));
 vec4 sharp=texture2D(textureSampler,vUV);
 if(peripheral<=0.0){gl_FragColor=sharp;return;}
 vec2 shimmer=vec2(sin(vUV.y*34.0-clock*1.3),sin(vUV.x*26.0+clock*0.9))*heat*peripheral*cssPixel;
 vec2 uv=clamp(vUV+shimmer,cssPixel,vec2(1.0)-cssPixel);
 vec2 d=cssPixel*radiusCss;
 vec4 center=texture2D(textureSampler,uv);
 vec4 blurred=center*4.0;
 blurred+=2.0*(texture2D(textureSampler,uv+vec2(d.x,0.0))+texture2D(textureSampler,uv-vec2(d.x,0.0))+
  texture2D(textureSampler,uv+vec2(0.0,d.y))+texture2D(textureSampler,uv-vec2(0.0,d.y)));
 blurred+=texture2D(textureSampler,uv+d)+texture2D(textureSampler,uv-d)+
  texture2D(textureSampler,uv+vec2(d.x,-d.y))+texture2D(textureSampler,uv+vec2(-d.x,d.y));
 vec4 colour=mix(center,blurred/16.0,peripheral*strength);
 colour.rgb=mix(colour.rgb,colour.rgb*vec3(1.08,0.96,0.85),heat*peripheral*0.8);
 gl_FragColor=colour;
}`;

export class FatigueVision {
 private process:PostProcess;
 private strength=0;private heat=0;private clock=0;private attached=false;private disposed=false;
 constructor(private camera:Camera,private profile=fatigueVisionProfile){
  const engine=camera.getScene().getEngine();
  this.process=new PostProcess('Fatigue peripheral vision','fatigueVision',
   ['strength','heat','clock','cssPixel','clearEdge','radiusCss'],null,1,null,Texture.BILINEAR_SAMPLINGMODE,engine);
  this.process.onApply=effect=>{
   const canvas=engine.getRenderingCanvas(),scale=engine.getHardwareScalingLevel();
   const width=canvas?.clientWidth||engine.getRenderWidth()*scale,height=canvas?.clientHeight||engine.getRenderHeight()*scale;
   effect.setFloat2('cssPixel',1/Math.max(1,width),1/Math.max(1,height));
   effect.setFloat2('clearEdge',this.profile.clearRadius,this.profile.edgeRadius);
   effect.setFloat('radiusCss',this.profile.radiusCssPx);
   effect.setFloat('strength',this.strength*this.profile.blurScale);
   effect.setFloat('heat',this.heat*this.profile.heatScale);effect.setFloat('clock',this.clock);
  };
  camera.getScene().onDisposeObservable.addOnce(()=>this.dispose());
 }
 update(target:number,seconds:number,suspended=false,heat=0){
  if(this.disposed)return;
  const clamp=(v:number)=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
  const dt=Number.isFinite(seconds)?Math.max(0,seconds):0,blend=1-Math.exp(-dt*3);
  this.strength=suspended?0:this.strength+(clamp(target)-this.strength)*blend;
  this.heat=suspended?0:this.heat+(clamp(heat)-this.heat)*blend;
  if(!suspended)this.clock+=dt;
  const active=Math.max(this.strength,this.heat)>.001;
  if(active&&!this.attached){this.camera.attachPostProcess(this.process);this.attached=true;}
  else if(!active&&this.attached){this.camera.detachPostProcess(this.process);this.attached=false;}
 }
 get stats(){return {passes:this.attached?1:0,blur:this.strength*this.profile.blurScale,heat:this.heat*this.profile.heatScale};}
 dispose(){if(this.disposed)return;this.disposed=true;if(this.attached)this.camera.detachPostProcess(this.process);this.process.dispose();this.attached=false;}
}
