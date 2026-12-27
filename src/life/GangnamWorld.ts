import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Scene } from '@babylonjs/core/scene';
import {graphicsBudget,type GraphicsQuality} from './graphicsQuality';
import {setWeatherDrawCount} from './weatherDrawRange';

/** World-anchored snow points. Rain remains a separate weather channel. */
export function createSnow(scene:Scene){
  const count=2400,positions=Float32Array.from({length:count*3},(_,n)=>{const i=Math.floor(n/3);return n%3===0?Math.sin(i*73.31):n%3===1?i*.731:Math.sin(i*37.17);}),flakeSizes=Float32Array.from({length:count},(_,i)=>.7+(Math.sin(i*17.31)*.5+.5)*1.3),mesh=new Mesh('Winter snow',scene);
  mesh.setVerticesData(VertexBuffer.PositionKind,positions,false);mesh.setIndices(Array.from({length:count},(_,i)=>i));
  mesh.setVerticesData('flakeSize',flakeSizes,false,1);
  mesh.alwaysSelectAsActiveMesh=true;mesh.isPickable=false;
  const material=new ShaderMaterial('Soft depth snow',scene,{
    vertexSource:`precision highp float;attribute vec3 position;attribute float flakeSize;uniform mat4 worldViewProjection;uniform vec3 snowCenter;uniform float seconds;varying float warm;varying float snowDepth;
    void main(){float span=flakeSize>1.5?24.0:60.0;vec3 p=vec3(position.x*span*.5+seconds*.32+sin(seconds*(.45+flakeSize*.14)+position.y)*.65,.14+mod(position.y-seconds*(.50+flakeSize*.48),20.0),position.z*span*.5+sin(seconds*.35+position.y)*.38+sin(seconds*1.1+position.x*8.0)*.09);
    p.xz=snowCenter.xz+mod(p.xz-snowCenter.xz+span*.5,span)-span*.5;
    snowDepth=1.0-smoothstep(span*.38,span*.5,max(abs(p.x-snowCenter.x),abs(p.z-snowCenter.z)));
    bool shelter=(p.x> -54.4&&p.x< -51.3&&p.z> -23.1&&p.z< -17.7&&p.y<3.6)||(p.x> -49.25&&p.x< -46.75&&p.z> -13.74&&p.z< -12.28&&p.y<1.95);
    gl_Position=shelter?vec4(2.0,2.0,2.0,1.0):worldViewProjection*vec4(p,1.0);gl_PointSize=clamp(90.0/max(1.0,gl_Position.w),1.2,7.0)*flakeSize;warm=1.0-smoothstep(1.0,6.0,distance(p,vec3(-51.4,2.15,-20.0)));}`,
    fragmentSource:'precision highp float;uniform float snowAmount;varying float warm;varying float snowDepth;void main(){float r=length(gl_PointCoord-vec2(.5));float a=(1.0-smoothstep(.12,.5,r))*.65*snowAmount*snowDepth;if(a<.015)discard;gl_FragColor=vec4(mix(vec3(.77,.85,.96),vec3(1.0,.87,.65),warm*.65),a);}'
  },{attributes:['position','flakeSize'],uniforms:['worldViewProjection','snowAmount','snowCenter','seconds'],needAlphaBlending:true});
  material.fillMode=Material.PointFillMode;material.disableDepthWrite=true;mesh.material=material;
  return {update(camera:Vector3,seconds:number,amount:number,quality:GraphicsQuality='high'){
    mesh.setEnabled(amount>0);if(amount<=0)return;
    setWeatherDrawCount(mesh,count*graphicsBudget[quality].snowDensity);
    material.setFloat('snowAmount',amount);material.setVector3('snowCenter',camera);material.setFloat('seconds',seconds);
  }};
}
