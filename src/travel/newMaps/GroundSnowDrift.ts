import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {Constants} from '@babylonjs/core/Engines/constants';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector';
import type {Scene} from '@babylonjs/core/scene';
import {groundHeight,type NavWorld} from '../../life/navigation';
import {encodeHeightField} from '../../life/heightField';
import {protectionAt} from '../../life/roomVolumes';
import {setWeatherDrawCount} from '../../life/weatherDrawRange';
import {newMapRooms} from './rooms';
import type {GraphicsQuality} from '../../life/graphicsQuality';
import {DRIFT_PARTICLES,DRIFT_PHASE_SECONDS,driftParticles,driftCount,phaseAt,driftRoomShader,driftSurfaceShader,driftHeightCells,driftPosition} from './snowDriftModel';

const fragment='precision highp float;varying vec2 vUV;varying float edgeFade;uniform float amount;void main(){float x=abs(vUV.x-.5)*2.0;float y=abs(vUV.y-.5)*2.0;float a=(1.0-x*x)*(1.0-y*y)*amount*.76*edgeFade;if(a<.01)discard;gl_FragColor=vec4(.92,.96,1.,a);}';
const cpuVertex='precision highp float;attribute vec3 position;attribute vec2 uv;uniform mat4 worldViewProjection;uniform vec3 center;varying vec2 vUV;varying float edgeFade;void main(){vUV=uv;edgeFade=1.0-smoothstep(14.0,18.0,max(abs(position.x-center.x),abs(position.z-center.z)));gl_Position=worldViewProjection*vec4(position,1.0);}';
export interface SnowDriftOptions{forceCpu?:boolean;terrainTexture?:RawTexture;}
/** Static quads/seeds: position, height and room masking run on the GPU.
 * Original CPU equations remain the fallback for unsupported devices. */
export class GroundSnowDrift{
 private renderMode:'gpu'|'cpu';get mode(){return this.renderMode;}
 private mesh:Mesh;private material:ShaderMaterial;private time=0;private count=0;private dead=false;
 private positions=new Float32Array(DRIFT_PARTICLES*12);private seeds=new Float32Array(DRIFT_PARTICLES*16);
 private phaseBase=0;private phaseUploads=0;private positionUploads=0;
 private heightTexture?:RawTexture;private ownsTexture=false;
 private center=Vector3.Zero();private right=Vector3.Right();private up=Vector3.Up();private amount=0;private quality:GraphicsQuality='high';
 private preparation?:Promise<void>;private fallbackQueued=false;private compiling=false;
 private floatCells=false;
 constructor(scene:Scene,private world:NavWorld,private place:string,options:SnowDriftOptions={}){
  const rooms=newMapRooms[place]??[],field=world.heightField,caps=scene.getEngine().getCaps();
  this.renderMode=!options.forceCpu&&caps.maxVertexTextureImageUnits>0&&Math.max(field?.columns??1,field?.rows??1)<=caps.maxTextureSize&&rooms.reduce((n,r)=>n+r.polygon.length,0)<=64&&(world.surfaceLevels?.length??0)<=32?'gpu':'cpu';
  this.mesh=new Mesh('RU wind lifted surface snow',scene);this.mesh.isPickable=false;this.mesh.alwaysSelectAsActiveMesh=true;
  const gpu=this.mode==='gpu';
  this.floatCells=gpu&&!!field&&!!caps.textureFloat;
  const vertex=gpu?`precision highp float;attribute vec3 position;attribute vec2 uv;attribute vec4 driftSeed;attribute vec3 driftSize;
   uniform mat4 worldViewProjection;uniform vec3 center;uniform vec3 cameraRight;uniform vec3 cameraUp;uniform float seconds;uniform float flutterSeconds;
   uniform sampler2D terrainHeights;uniform vec4 terrainGrid;uniform vec4 terrainDecode;uniform vec3 terrainRamp;uniform float floorY;varying vec2 vUV;varying float edgeFade;
   ${driftSurfaceShader(world,this.floatCells)}
   ${driftRoomShader(rooms)}
   void main(){vUV=uv;vec3 p=vec3(center.x+mod(driftSeed.x+seconds*driftSeed.w-center.x+18.0,36.0)-18.0,0.0,center.z+mod(driftSeed.y+sin(flutterSeconds*.7+driftSize.z)*.18-center.z+18.0,36.0)-18.0);p.y=surfaceY(p.xz)+driftSeed.z+.035*sin(flutterSeconds*2.0+driftSeed.y);
    edgeFade=1.0-smoothstep(14.0,18.0,max(abs(p.x-center.x),abs(p.z-center.z)));bool hidden=blocksSnow(p);// Project the wind onto the view. Keep a small visible cross section when looking directly into it.
    p+=cameraRight*position.x*driftSize.x*(.42+.58*abs(cameraRight.x))+cameraUp*position.y*driftSize.y;gl_Position=worldViewProjection*vec4(p,1.0);if(hidden)gl_Position=vec4(2.0,2.0,2.0,1.0);
   }`:cpuVertex;
  this.material=new ShaderMaterial('RU surface snow particles',scene,{vertexSource:vertex,fragmentSource:fragment},{attributes:gpu?['position','uv','driftSeed','driftSize']:['position','uv'],uniforms:['worldViewProjection','amount','center',...(gpu?['center','cameraRight','cameraUp','seconds','flutterSeconds','terrainGrid','terrainDecode','terrainRamp','floorY']:[])],samplers:gpu?['terrainHeights']:[],needAlphaBlending:true});
  this.material.backFaceCulling=false;this.material.disableDepthWrite=true;this.mesh.material=this.material;
  const uv:number[]=[],indices:number[]=[],sizes:number[]=[];
  for(let i=0;i<DRIFT_PARTICLES;i++){
   const p=driftParticles[i];uv.push(0,0,1,0,1,1,0,1);const n=i*4;indices.push(n,n+1,n+2,n,n+2,n+3);
   for(let j=0;j<4;j++){const k=i*12+j*3;this.positions[k]=j===0||j===3?-1:1;this.positions[k+1]=j<2?-1:1;this.seeds.set([p.x,p.z,p.y,p.speed],i*16+j*4);sizes.push(p.width,p.height,p.x);}
  }
  const data=new VertexData();data.positions=this.positions;data.uvs=uv;data.indices=indices;data.applyToMesh(this.mesh,!gpu);this.mesh.setEnabled(false);
  if(gpu){
   this.mesh.setVerticesData('driftSeed',this.seeds,true,4);this.mesh.setVerticesData('driftSize',sizes,false,3);
   const encoded=field?encodeHeightField(field):{data:new Uint8Array([0,0,0,255]),minimum:0,range:1};
   this.heightTexture=this.floatCells?RawTexture.CreateRGBATexture(driftHeightCells(field!),field!.columns-1,field!.rows-1,scene,false,false,Texture.NEAREST_SAMPLINGMODE,Constants.TEXTURETYPE_FLOAT):options.terrainTexture??RawTexture.CreateRGBATexture(encoded.data,field?.columns??1,field?.rows??1,scene,false,false,Texture.NEAREST_SAMPLINGMODE);this.ownsTexture=this.floatCells||!options.terrainTexture;
   if(this.ownsTexture){this.heightTexture.gammaSpace=false;this.heightTexture.wrapU=Texture.CLAMP_ADDRESSMODE;this.heightTexture.wrapV=Texture.CLAMP_ADDRESSMODE;}
   this.material.setTexture('terrainHeights',this.heightTexture);this.material.setVector4('terrainGrid',new Vector4(field?.originX??0,field?.originZ??0,field?.cellSize??1,field?1:0));this.material.setVector4('terrainDecode',new Vector4(encoded.minimum,encoded.range,field?.columns??1,field?.rows??1));this.material.setVector3('terrainRamp',new Vector3(world.terrain?.northOffset??0,world.terrain?.slope??0,world.terrain?.maxHeight??0));this.material.setFloat('floorY',world.floorY);
   this.material.onError=()=>{if(this.compiling||this.fallbackQueued)return;this.fallbackQueued=true;queueMicrotask(()=>this.useCpu());};
  }
 }
 prepare():Promise<void>{return this.preparation??=this.compile();}
 private async compile(){const gpu=this.mode==='gpu';this.compiling=true;try{await this.material.forceCompilationAsync(this.mesh);}catch(error){if(this.dead||this.mesh.getScene().isDisposed)return;if(!gpu)throw error;this.useCpu();await this.material.forceCompilationAsync(this.mesh);}finally{this.compiling=false;}}
 private useCpu(){
  if(this.dead||this.renderMode!=='gpu'||this.mesh.getScene().isDisposed)return;
  const old=this.material;this.renderMode='cpu';
  this.mesh.removeVerticesData('driftSeed');this.mesh.removeVerticesData('driftSize');this.mesh.setVerticesData(VertexBuffer.PositionKind,this.positions,true,3);
  this.material=new ShaderMaterial('RU surface snow CPU fallback',this.mesh.getScene(),{vertexSource:cpuVertex,fragmentSource:fragment},{attributes:['position','uv'],uniforms:['worldViewProjection','amount','center'],needAlphaBlending:true});this.material.backFaceCulling=false;this.material.disableDepthWrite=true;this.mesh.material=this.material;old.dispose();
  if(this.ownsTexture)this.heightTexture?.dispose();this.heightTexture=undefined;this.ownsTexture=false;
  this.update(this.amount,this.center,this.right,this.up,0,false,this.quality);
 }
 update(amount:number,center:Vector3,right:Vector3,up:Vector3,seconds:number,paused:boolean,quality:GraphicsQuality){
  if(this.dead||paused)return;
  this.amount=amount;this.quality=quality;this.center.copyFrom(center);this.right.copyFrom(right);this.up.copyFrom(up);
  this.time+=Math.min(.05,Math.max(0,seconds));this.count=amount>.01?driftCount(amount,quality):0;this.mesh.setEnabled(this.count>0);if(!this.count)return;
  this.material.setFloat('amount',amount*(.82+.18*Math.sin(this.time*.62)));this.material.setVector3('center',this.center);setWeatherDrawCount(this.mesh,this.count*6);
  if(this.mode==='gpu'){
   const base=Math.floor(this.time/DRIFT_PHASE_SECONDS)*DRIFT_PHASE_SECONDS;
   if(base!==this.phaseBase){this.phaseBase=base;for(let i=0;i<DRIFT_PARTICLES;i++)for(let j=0;j<4;j++)this.seeds[i*16+j*4]=phaseAt(i,base);this.mesh.updateVerticesData('driftSeed',this.seeds,false,false);this.phaseUploads++;}
   this.material.setFloat('seconds',this.time-this.phaseBase);this.material.setFloat('flutterSeconds',this.time%(Math.PI*20));this.material.setVector3('center',this.center);this.material.setVector3('cameraRight',this.right);this.material.setVector3('cameraUp',this.up);return;
  }
  for(let i=0;i<this.count;i++){
   const p=driftParticles[i],sample=driftPosition(i,this.time,center.x,center.z),{x,z}=sample,y=groundHeight(this.world,z,x)+sample.lift;
   const hidden=protectionAt(newMapRooms[this.place]??[],[x,y,z]).blocksRain,length=hidden?0:p.width*(.42+.58*Math.abs(right.x)),height=hidden?0:p.height;
   for(let j=0;j<4;j++){const sx=j===0||j===3?-1:1,sy=j<2?-1:1,k=i*12+j*3;this.positions[k]=x+right.x*sx*length+up.x*sy*height;this.positions[k+1]=y+right.y*sx*length+up.y*sy*height;this.positions[k+2]=z+right.z*sx*length+up.z*sy*height;}
  }
  this.mesh.updateVerticesData(VertexBuffer.PositionKind,this.positions,false,false);this.positionUploads++;
 }
 get stats(){return {mode:this.mode,heightEncoding:this.mode==='cpu'?'cpu':this.floatCells?'float-cells':'packed16',count:this.count,time:this.time,center:this.center.asArray(),phaseUploads:this.phaseUploads,positionUploads:this.positionUploads,indexCount:this.mesh.subMeshes[0]?.indexCount??0,sharedHeightTexture:!!this.heightTexture&&!this.ownsTexture};}
 dispose(){if(this.dead)return;this.dead=true;this.mesh.dispose();this.material.dispose();if(this.ownsTexture)this.heightTexture?.dispose();}
}
