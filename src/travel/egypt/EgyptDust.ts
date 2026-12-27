import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Camera} from '@babylonjs/core/Cameras/camera';
import type {Scene} from '@babylonjs/core/scene';
import type {GraphicsQuality} from '../../life/graphicsQuality';
import {setWeatherDrawCount} from '../../life/weatherDrawRange';
const vertex=`precision highp float;
attribute vec3 position;attribute vec2 uv;attribute vec3 dustSeed;
uniform mat4 worldViewProjection;uniform vec3 center;uniform vec3 right;uniform vec3 up;uniform float seconds;
varying vec2 vUV;varying float density;
void main(){
 // World-anchored advection: walking does not drag the dust cloud with the camera.
 float travel=seconds*12.0+2.2*sin(seconds*.7);
 vec2 xz=center.xz+mod(vec2(dustSeed.x*70.0+travel,dustSeed.z*70.0+travel*.19)-center.xz+35.0,70.0)-35.0;
 float low=step(dustSeed.y,.62);
 float lift=.12+pow(dustSeed.y,2.0)*7.0;
 vec3 p=vec3(xz.x,mix(lift,.08+dustSeed.y*.75,low)+(.04+.14*(1.0-low))*sin(seconds*1.9+dustSeed.z*30.0),xz.y);
 float edge=1.0-smoothstep(27.0,35.0,max(abs(xz.x-center.x),abs(xz.y-center.z)));
 float size=.016+dustSeed.y*.035;
 // Low grains form short wind-aligned streaks; suspended dust stays softer.
 p+=mix(right,vec3(1.0,0.0,.19),low)*position.x*size*(1.0+low*3.0)+up*position.y*size;
 vUV=uv;density=(.3+dustSeed.z*.7)*edge*(.72+.28*sin(seconds*.7+dustSeed.z*12.0));
 gl_Position=worldViewProjection*vec4(p,1.0);
 if(p.x>92.0&&p.x<108.0&&p.z>100.0&&p.z<112.0&&p.y<3.4)gl_Position=vec4(2.0,2.0,2.0,1.0);
}`;
const fragment=`precision highp float;varying vec2 vUV;varying float density;uniform float amount;void main(){float alpha=(1.0-smoothstep(.05,.5,length(vUV-.5)))*amount*density*.48;if(alpha<.015)discard;gl_FragColor=vec4(.69,.51,.30,alpha);}`;
const rightAxis=Vector3.Right();
const upAxis=Vector3.Up();
/** One bounded particle draw plus distance haze, driven by the saved authored event. */
export class EgyptDust{
 private mesh:Mesh;private mat:ShaderMaterial;private seconds=0;
 private readonly right=new Vector3();
 private readonly up=new Vector3();
 private readonly fogColor=Color3.FromHexString('#b49a72');
 private quality?:GraphicsQuality;
 constructor(private scene:Scene){
  this.mesh=new Mesh('EG airborne dust',scene);const p:number[]=[],uv:number[]=[],seeds:number[]=[],indices:number[]=[];
  const corners=[[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,1,0,1]];
  for(let i=0;i<1600;i++){
   const seed=(k:number)=>{const n=Math.sin(i*127.1+k*311.7)*43758.5453;return n-Math.floor(n);};
   const seedX=seed(1),seedY=seed(2),seedZ=seed(3);
   for(const [x,y,u,v]of corners){p.push(x,y,0);uv.push(u,v);seeds.push(seedX,seedY,seedZ);}
   const b=i*4;indices.push(b,b+1,b+2,b,b+2,b+3);
  }
  const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=indices;data.applyToMesh(this.mesh);this.mesh.setVerticesData('dustSeed',seeds,false,3);this.mesh.isPickable=false;this.mesh.alwaysSelectAsActiveMesh=true;
  this.mat=new ShaderMaterial('EG dust particles',scene,{vertexSource:vertex,fragmentSource:fragment},{attributes:['position','uv','dustSeed'],uniforms:['worldViewProjection','center','right','up','seconds','amount'],needAlphaBlending:true});this.mat.backFaceCulling=false;this.mat.disableDepthWrite=true;this.mesh.material=this.mat;
 }
 update(amount:number,camera:Camera,dt:number,quality:GraphicsQuality){
  this.seconds+=dt;
  this.scene.fogColor=this.fogColor;
  this.scene.fogDensity=.00045+amount*.016;
  const visible=amount>.015;
  if(this.mesh.isEnabled(false)!==visible)this.mesh.setEnabled(visible);
  if(!visible)return;
  if(this.quality!==quality){
   this.quality=quality;
   setWeatherDrawCount(this.mesh,(quality==='high'?1600:750)*6);
  }
  camera.getDirectionToRef(rightAxis,this.right);
  camera.getDirectionToRef(upAxis,this.up);
  this.mat.setVector3('center',camera.position);
  this.mat.setVector3('right',this.right);
  this.mat.setVector3('up',this.up);
  this.mat.setFloat('seconds',this.seconds);
  this.mat.setFloat('amount',amount);
 }
 dispose(){this.mesh.dispose();this.mat.dispose();}
}
