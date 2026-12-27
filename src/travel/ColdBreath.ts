import {Constants} from '@babylonjs/core/Engines/constants';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import type {Scene} from '@babylonjs/core/scene';

/** First-person exhalation in the lower part of the view. The oscillating
 * envelope comes from the same exposure, shelter and clothing as shivering. */
export function createColdBreath(scene:Scene){
 const mesh=MeshBuilder.CreatePlane('Cold exhalation',{size:2},scene);
 const material=new ShaderMaterial('Condensation',scene,{
  vertexSource:`precision highp float;
    attribute vec3 position;
    varying vec2 v;
    void main(){v=position.xy;gl_Position=vec4(position.x*.70,position.y*.48-.53,0.,1.);}`,
  fragmentSource:`precision highp float;
    varying vec2 v;
    uniform float clock,amount;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      float t=fract(clock/2.9);
      float breath=smoothstep(.0,.11,t)*(1.-smoothstep(.24,.76,t));
      vec2 p=v-vec2(.11*sin(2.*clock)*t,-1.02+1.99*t);
      float cloud=noise(p*vec2(10.,4.)-vec2(t,3.*t));
      vec2 q=p/vec2(.11+.69*t,.33+.61*t);
      float body=1.-smoothstep(.16,.95,length(q)+.46*(cloud-.5));
      float opacity=amount*breath*body*(.18+.54*cloud+.17*noise(p*vec2(23.,13.)+clock));
      if(opacity<.006)discard;
      gl_FragColor=vec4(.81,.89,1.,opacity);
    }`
 },{attributes:['position'],uniforms:['clock','amount'],needAlphaBlending:true});
 material.disableDepthWrite=true;
 material.backFaceCulling=false;
 material.depthFunction=Constants.ALWAYS; // WebGL ALWAYS. The vapour is in front of the camera.
 mesh.material=material;mesh.isPickable=false;mesh.alwaysSelectAsActiveMesh=true;
 mesh.alphaIndex=120;mesh.setEnabled(false);
 let seconds=0;
 return {update(amount:number,dt:number){
   const visible=amount>.005;
   if(mesh.isEnabled()!==visible)mesh.setEnabled(visible);
   if(!visible)return;
   seconds+=Math.min(.1,dt);
   material.setFloat('clock',seconds);material.setFloat('amount',Math.min(.58,amount*1.7));
 }};
}
