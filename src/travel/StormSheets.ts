import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {Camera} from '@babylonjs/core/Cameras/camera';
import type {NavWorld} from '../life/navigation';
import {encodeHeightField} from '../life/heightField';
import type {GraphicsQuality} from '../life/graphicsQuality';
import {setWeatherDrawCount} from '../life/weatherDrawRange';
import {driftRoomShader,driftSurfaceShader} from './newMaps/snowDriftModel';
import {newMapRooms} from './newMaps/rooms';

/** Bounded, world-anchored gust sheets. Fine grains remain in the existing effects. */
export class StormSheets{
 private mesh:Mesh;private material:ShaderMaterial;private texture?:RawTexture;
 private seconds=0;private distance=0;private right=Vector3.Right();
 constructor(scene:Scene,world:NavWorld,place:string){
  const dust=place==='eg_giza',field=world.heightField,terrain=scene.getEngine().getCaps().maxVertexTextureImageUnits>0;
  const rooms=driftRoomShader(newMapRooms[place]??[]);
  const surface=terrain?driftSurfaceShader(world):'float surfaceY(vec2 p){return floorY;}';
  const vertex=`precision highp float;attribute vec3 position;attribute vec2 uv;attribute vec3 gustSeed;
   uniform mat4 worldViewProjection;uniform vec3 center;uniform vec3 cameraRight;uniform float travel;uniform float seconds;uniform float floorY;
   uniform sampler2D terrainHeights;uniform vec4 terrainGrid;uniform vec4 terrainDecode;uniform vec3 terrainRamp;
   varying vec2 vUV;varying vec3 worldPoint;varying float fade;
   ${surface}
   void main(){vec2 xz=center.xz+mod(gustSeed.xz*60.0+vec2(travel,travel*.12)-center.xz+30.0,60.0)-30.0;
    vec3 p=vec3(xz.x,surfaceY(xz)+.45+gustSeed.y*2.2,xz.y);
    float edge=1.0-smoothstep(22.0,30.0,max(abs(xz.x-center.x),abs(xz.y-center.z)));
    fade=edge*smoothstep(1.0,4.0,distance(p,center));
    p+=cameraRight*position.x*(3.1+gustSeed.y*5.5)+vec3(0.0,position.y*(.5+gustSeed.y*1.3),0.0);
    worldPoint=p;vUV=uv;gl_Position=worldViewProjection*vec4(p,1.0);
   }`;
  const fragment=`precision highp float;varying vec2 vUV;varying vec3 worldPoint;varying float fade;
   uniform float amount;uniform float seconds;uniform vec3 tint;
   ${rooms}
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
   void main(){if(blocksSnow(worldPoint))discard;
    ${dust?'if(worldPoint.x>92.0&&worldPoint.x<108.0&&worldPoint.z>100.0&&worldPoint.z<112.0&&worldPoint.y<3.4)discard;':''}
    vec2 q=vUV*vec2(5.0,3.0)+worldPoint.xz*.08-vec2(seconds*.55,seconds*.12);
    float plume=noise(q)*.56+noise(q*2.1)*.27+noise(q*5.1)*.17;
    float edge=pow(max(0.0,1.0-pow(abs(vUV.x-.5)*2.0,2.0)),2.0)*pow(max(0.0,1.0-pow(abs(vUV.y-.5)*2.0,2.0)),2.0);
    float alpha=edge*smoothstep(.16,.72,plume)*fade*amount*${dust?'.84':'.83'};
    if(alpha<.004)discard;gl_FragColor=vec4(tint,alpha);
   }`;
  this.mesh=new Mesh(dust?'EG rolling sand gusts':'RU windblown snow clouds',scene);
  const positions:number[]=[],uvs:number[]=[],seeds:number[]=[],indices:number[]=[];
  for(let i=0;i<72;i++){const random=(k:number)=>{const n=Math.sin(i*127.1+k*311.7)*43758.5453;return n-Math.floor(n);};for(const [x,y,u,v]of [[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,1,0,1]]){positions.push(x,y,0);uvs.push(u,v);seeds.push(random(1),random(2),random(3));}const b=i*4;indices.push(b,b+1,b+2,b,b+2,b+3);}
  const data=new VertexData();data.positions=positions;data.uvs=uvs;data.indices=indices;data.applyToMesh(this.mesh);this.mesh.setVerticesData('gustSeed',seeds,false,3);
  this.material=new ShaderMaterial('Storm gust sheets',scene,{vertexSource:vertex,fragmentSource:fragment},{attributes:['position','uv','gustSeed'],uniforms:['worldViewProjection','center','cameraRight','travel','seconds','floorY','terrainGrid','terrainDecode','terrainRamp','amount','tint'],samplers:terrain?['terrainHeights']:[],needAlphaBlending:true});
  if(terrain){const encoded=field?encodeHeightField(field):{data:new Uint8Array(4),minimum:0,range:1};this.texture=RawTexture.CreateRGBATexture(encoded.data,field?.columns??1,field?.rows??1,scene,false,false,Texture.NEAREST_SAMPLINGMODE);this.texture.gammaSpace=false;this.material.setTexture('terrainHeights',this.texture);this.material.setVector4('terrainGrid',new Vector4(field?.originX??0,field?.originZ??0,field?.cellSize??1,field?1:0));this.material.setVector4('terrainDecode',new Vector4(encoded.minimum,encoded.range,field?.columns??1,field?.rows??1));}
  this.material.setVector3('terrainRamp',new Vector3(world.terrain?.northOffset??0,world.terrain?.slope??0,world.terrain?.maxHeight??0));this.material.setFloat('floorY',world.floorY);
  this.material.setColor3('tint',Color3.FromHexString(dust?'#d5ab6c':'#deeaf5'));this.material.backFaceCulling=false;this.material.disableDepthWrite=true;
  this.mesh.material=this.material;this.mesh.isPickable=false;this.mesh.alwaysSelectAsActiveMesh=true;this.mesh.setEnabled(false);
 }
 update(amount:number,camera:Camera,dt:number,quality:GraphicsQuality){
  this.seconds+=dt;this.distance+=dt*(5+amount*8);this.mesh.setEnabled(amount>.03);if(amount<=.03)return;
  camera.getDirectionToRef(Vector3.Right(),this.right);
  setWeatherDrawCount(this.mesh,(quality==='standard'?44:72)*6);
  this.material.setVector3('center',camera.position);this.material.setVector3('cameraRight',this.right);this.material.setFloat('travel',this.distance%3000);this.material.setFloat('seconds',this.seconds);this.material.setFloat('amount',amount);
 }
 dispose(){this.mesh.dispose();this.material.dispose();this.texture?.dispose();}
}
