import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {encodeHeightField} from '../life/heightField';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Vector2,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {Camera} from '@babylonjs/core/Cameras/camera';
import type {Place} from '../life/state';
import type {LifeWeatherFrame} from '../life/weather';
import {groundHeight,type NavWorld} from '../life/navigation';
import {graphicsBudget,type GraphicsQuality} from '../life/graphicsQuality';
import {setWeatherDrawCount} from '../life/weatherDrawRange';

export interface WeatherGeometry {roofs:{minX:number;maxX:number;minZ:number;maxZ:number;height:number}[];puddles:number[][];runoff:number[][];}
type WeatherBatch={mesh:Mesh;material:ShaderMaterial};
const rightAxis=Vector3.Right();
const rainParticles=3200,splashParticles=360;
const seed=(i:number,k:number)=>{const n=Math.sin(i*127.1+k*311.7)*43758.5453;return n-Math.floor(n);};
const vertex=`precision highp float;
attribute vec3 position;attribute vec2 uv;attribute vec3 rainSeed;
uniform mat4 worldViewProjection;uniform vec3 rainCenter;uniform vec3 rainExtent;uniform vec3 cameraRight;
uniform vec4 umbrella;uniform vec4 roofBounds[4];uniform vec4 roofHeights;uniform vec4 runoffPoints[4];uniform float runoffCount;uniform vec2 wind;uniform float roofCount;uniform float seconds;uniform float kind;uniform float floorY;uniform float placeCode;
varying vec2 vUV;varying float vDepth;
uniform sampler2D terrainHeights;uniform vec4 terrainGrid;uniform vec4 terrainDecode;uniform float terrainBaseY;
float heightSample(vec2 cell){vec4 encodedHeight=texture2D(terrainHeights,(cell+.5)/terrainDecode.zw);return terrainDecode.x+(encodedHeight.r*65280.0+encodedHeight.g*255.0)/65535.0*terrainDecode.y;}
float surfaceY(vec2 point){
 if(terrainGrid.w<.5)return floorY;
 vec2 cell=clamp((point-terrainGrid.xy)/terrainGrid.z,vec2(0.0),terrainDecode.zw-1.0),origin=min(floor(cell),terrainDecode.zw-2.0),f=cell-origin;
 float a=heightSample(origin),b=heightSample(origin+vec2(1.0,0.0)),c=heightSample(origin+vec2(0.0,1.0)),d=heightSample(origin+vec2(1.0,1.0));
 return terrainBaseY+(f.x>=f.y?a+(b-a)*f.x+(d-b)*f.y:a+(d-c)*f.x+(c-a)*f.y);
}
void main(){
 float speed=10.5+rainSeed.z*5.0;
 vec3 p=rainCenter+vec3(mod(rainSeed.x*rainExtent.x*2.0-rainCenter.x+seconds*(.22+wind.x*speed),rainExtent.x*2.0)-rainExtent.x,0.0,mod(rainSeed.z*rainExtent.z*2.0-rainCenter.z+seconds*(.08+wind.y*speed),rainExtent.z*2.0)-rainExtent.z);
 float localFloor=surfaceY(p.xz);p.y=localFloor+mod(rainSeed.y*rainExtent.y-seconds*speed,rainExtent.y);
 bool roof=(placeCode==1.0&&p.x> -5.0&&(kind>.5||p.y<3.2))||(placeCode==2.0&&abs(p.x)>3.8&&(kind>.5||p.y<3.5))||(placeCode==3.0&&p.x> -5.7&&(kind>.5||p.y<3.8))||(placeCode==4.0&&p.z<5.8&&(kind>.5||p.y<3.3));
 for(int i=0;i<4;i++){if(float(i)<roofCount){vec4 b=roofBounds[i];if(p.x>b.x&&p.x<b.y&&p.z>b.z&&p.z<b.w&&(kind>.5||p.y<roofHeights[i]))roof=true;}}
 bool canopy=umbrella.w>0.5&&distance(p.xz,umbrella.xz)<.78&&p.y<umbrella.y+.4;
 vUV=uv;vDepth=(.65+rainSeed.x*.35)*(1.0-smoothstep(.78,1.0,max(abs(p.x-rainCenter.x)/rainExtent.x,abs(p.z-rainCenter.z)/rainExtent.z)));
 if(kind>1.5){
  p.x=-5.045;p.z=rainSeed.z*9.9-4.95;p.y=2.98-fract(seconds*.95+rainSeed.y)*2.97;
  for(int i=0;i<4;i++){if(float(i)==floor(rainSeed.x*runoffCount)&&float(i)<runoffCount){vec4 outlet=runoffPoints[i];p.x=outlet.x+(rainSeed.z-.5)*.22;p.z=outlet.y;float dropHeight=max(.1,outlet.z-surfaceY(p.xz));p.y=outlet.z-fract(seconds*(1.5+rainSeed.z)+rainSeed.y)*dropHeight;}}
  roof=false;p+=cameraRight*position.x*.009+vec3(0.0,-1.0,0.0)*position.y*.10;
 }else if(kind>0.5){
  float phase=fract(seconds*(1.3+rainSeed.x*.7)+rainSeed.y);p.y=localFloor+.014;
  float radius=.025+phase*.12;p+=vec3(position.x*radius,0.0,position.y*radius);vDepth*=(1.0-phase)*.65;
 }else{float len=.18+rainSeed.y*rainSeed.y*.78;p+=cameraRight*position.x*(.006+rainSeed.x*.013)+vec3(.22/speed+wind.x,-1.0,.08/speed+wind.y)*position.y*len;}
 gl_Position=worldViewProjection*vec4(p,1.0);if(roof||canopy)gl_Position=vec4(2.0,2.0,2.0,1.0);
}`;
const fragment=`precision highp float;varying vec2 vUV;varying float vDepth;uniform float amount;uniform float kind;
void main(){float a;if(kind>.5&&kind<1.5){float d=length(vUV-.5)*2.0;a=(1.0-smoothstep(.08,.20,abs(d-.76)))*.46;}else{a=(1.0-smoothstep(.18,.5,abs(vUV.x-.5)))*(1.0-vUV.y*.65)*.66;}
 a*=amount*vDepth;if(a<.008)discard;gl_FragColor=vec4(.68,.79,.84,a);}`;
const glassFragment=`precision highp float;varying vec2 vUV;uniform float seconds;uniform float amount;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec2 grid=vUV*vec2(19.0,13.0);grid.x+=sin(grid.y*.61)*.35;vec2 cell=floor(grid);float h=hash(cell);vec2 q=fract(grid)-.5;q.x+=(h-.5)*.52;q.y=fract(q.y+seconds*(.018+h*h*.11)+h)-.5;
 float d=length(q/vec2(.07+h*.055,.12+h*.14));float bead=(1.0-smoothstep(.6,1.0,d));float rim=(1.0-smoothstep(.12,.4,abs(d-.78)));float trail=(1.0-smoothstep(.014,.045,abs(q.x)))*step(-.35,q.y)*step(q.y,0.0)*h;
 float a=(bead*.10+rim*.23+trail*.12)*amount*step(.18,h);if(a<.015)discard;gl_FragColor=vec4(.73,.84,.87,a);}`;

/** Batched rain, window surface flow and retained wet patches share the story weather. */
export class TravelWeatherEffects {
 private rain:WeatherBatch;private splash:WeatherBatch;private runoff?:WeatherBatch;private glass?:ShaderMaterial;
 private panes:Mesh[]=[];private puddles:Mesh[]=[];private puddleMaterial:PBRMaterial;
 private heightTexture:RawTexture;
 get terrainHeightTexture(){return this.heightTexture;}
 private time=0;private center=Vector3.Zero();private extent=new Vector3(19,12,19);private umbrellaVector=new Vector4(0,0,0,0);private code=0;private geometry?:WeatherGeometry;
 private right=Vector3.Zero();private wind=new Vector2(0,0);
 constructor(scene:Scene,place:Place,private world:NavWorld,geometry?:WeatherGeometry){
  this.geometry=geometry;
  const terrain=world.heightField,encoded=terrain?encodeHeightField(terrain):{data:new Uint8Array([0,0,0,255]),minimum:0,range:1};
  this.heightTexture=RawTexture.CreateRGBATexture(encoded.data,terrain?.columns??1,terrain?.rows??1,scene,false,false,Texture.NEAREST_SAMPLINGMODE);this.heightTexture.gammaSpace=false;this.heightTexture.wrapU=Texture.CLAMP_ADDRESSMODE;this.heightTexture.wrapV=Texture.CLAMP_ADDRESSMODE;
  this.code=place==='cafe'?1:place==='myeongdong'?2:place==='library'?3:place==='convenience'?4:0;
  if(place==='cafe'){this.center.set(-7,0,0);this.extent.set(2.8,10,17);}
  if(place==='library'){this.center.set(-10,0,0);this.extent.set(4.3,11,13);}
  if(place==='convenience'){this.center.set(0,0,11);this.extent.set(7,10,6);}
  const batch=(name:string,count:number,kind:number)=>{
   const mesh=new Mesh(name,scene),positions:number[]=[],uvs:number[]=[],indices:number[]=[],seeds:number[]=[];
   const corners=[[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,1,0,1]];
   for(let i=0;i<count;i++){
    const a=seed(i,1),b=seed(i,2),c=seed(i,3),base=i*4;
    for(const [x,y,u,v] of corners){positions.push(x,y,0);uvs.push(u,v);seeds.push(a,b,c);}
    indices.push(base,base+1,base+2,base,base+2,base+3);
   }
   const data=new VertexData();data.positions=positions;data.uvs=uvs;data.indices=indices;data.applyToMesh(mesh);mesh.setVerticesData('rainSeed',seeds,false,3);
   const mat=new ShaderMaterial(name+' material',scene,{vertexSource:vertex,fragmentSource:fragment},{attributes:['position','uv','rainSeed'],samplers:['terrainHeights'],uniforms:['terrainGrid','terrainDecode','terrainBaseY','roofBounds','roofHeights','runoffPoints','runoffCount','wind','roofCount','worldViewProjection','rainCenter','rainExtent','cameraRight','umbrella','seconds','kind','floorY','placeCode','amount'],needAlphaBlending:true});
   mat.setTexture('terrainHeights',this.heightTexture);mat.setVector4('terrainGrid',new Vector4(terrain?.originX??0,terrain?.originZ??0,terrain?.cellSize??1,terrain?1:0));mat.setVector4('terrainDecode',new Vector4(encoded.minimum,encoded.range,terrain?.columns??2,terrain?.rows??2));mat.setFloat('terrainBaseY',world.floorY);
   mat.backFaceCulling=false;mat.disableDepthWrite=true;mat.setFloat('kind',kind);mat.setFloat('placeCode',this.code);const roofs=geometry?.roofs.slice(0,4)??[];mat.setFloat('roofCount',roofs.length);mat.setArray4('roofBounds',Array.from({length:4},(_,i)=>roofs[i]?[roofs[i].minX,roofs[i].maxX,roofs[i].minZ,roofs[i].maxZ]:[0,0,0,0]).flat());mat.setVector4('roofHeights',new Vector4(...Array.from({length:4},(_,i)=>roofs[i]?.height??0) as [number,number,number,number]));mat.setVector2('wind',this.wind);mat.setVector3('rainExtent',this.extent);mesh.material=mat;mesh.isPickable=false;mesh.alwaysSelectAsActiveMesh=true;return {mesh,material:mat};
  };
  const outlets=geometry?.runoff.slice(0,4)??[];
  this.rain=batch('Travel weather rain',rainParticles,0);this.splash=batch('Travel weather splash',splashParticles,1);if(place==='cafe'||outlets.length)this.runoff=batch('Travel gutter drops',96,2);
  for(const effect of [this.rain,this.splash,this.runoff])if(effect){const {material}=effect;material.setFloat('runoffCount',outlets.length);material.setArray4('runoffPoints',Array.from({length:4},(_,i)=>outlets[i]?[outlets[i][0],outlets[i][1],geometry?.roofs[0]?.height??3.4,0]:[0,0,0,0]).flat());}
  if(place==='cafe'||place==='library'){
   const glass=new ShaderMaterial('Travel window rain flow',scene,{vertexSource:'precision highp float;attribute vec3 position;attribute vec2 uv;uniform mat4 worldViewProjection;varying vec2 vUV;void main(){vUV=uv;gl_Position=worldViewProjection*vec4(position,1.0);}',fragmentSource:glassFragment},{attributes:['position','uv'],uniforms:['worldViewProjection','seconds','amount'],needAlphaBlending:true});
   glass.backFaceCulling=false;glass.disableDepthWrite=true;this.glass=glass;
   for(const z of place==='cafe'?[-3.7,-1.25,1.25,3.7]:[-3,-1,1,3]){const pane=MeshBuilder.CreatePlane('Travel window water flow',{width:place==='cafe'?2.30:1.85,height:place==='cafe'?2.32:1.7},scene);pane.position.set(place==='cafe'?-3.939:-5.59,place==='cafe'?1.67:1.68,z);pane.rotation.y=Math.PI/2;pane.material=glass;pane.isPickable=false;this.panes.push(pane);}
  }
  this.puddleMaterial=new PBRMaterial('Travel retained rain pools',scene);this.puddleMaterial.albedoColor=Color3.FromHexString('#536767');this.puddleMaterial.metallic=.12;this.puddleMaterial.roughness=.19;this.puddleMaterial.alpha=.44;this.puddleMaterial.environmentIntensity=.28;this.puddleMaterial.backFaceCulling=false;
  const points=geometry?.puddles??(place==='cafe'?[[-6.1,-2],[-7.5,2.5],[-5.9,6],[-8.2,-7]]:place==='myeongdong'?[[0,10],[1.2,-5],[-1.2,-14],[.8,-24],[-.6,26]]:place==='library'?[[-7.1,-2],[-9,3]]:[]);
  for(const [i,p]of points.entries()){
   const d=new Mesh('Travel irregular wet pavement pool',scene),data=new VertexData(),positions=[0,0,0],indices:number[]=[];
   for(let k=0;k<36;k++){const a=k*Math.PI/18,r=(p[2]??(.65+i*.09))*(1+.15*Math.sin(a*3+i)+.09*Math.cos(a*7-i));positions.push(Math.cos(a)*r*1.5,0,Math.sin(a)*r);indices.push(0,(k+1)%36+1,k+1);}
   if(world.heightField)for(let k=0;k<positions.length;k+=3)positions[k+1]=groundHeight(world,p[1]+positions[k+2],p[0]+positions[k])-groundHeight(world,p[1],p[0]);
   data.positions=positions;data.indices=indices;data.normals=[];VertexData.ComputeNormals(positions,indices,data.normals);data.applyToMesh(d);
   d.position.set(p[0],groundHeight(world,p[1],p[0])+(world.heightField?.032:.012),p[1]);d.material=this.puddleMaterial;d.isPickable=false;this.puddles.push(d);
  }
 }
 update(frame:LifeWeatherFrame&{wetness?:number},camera:Camera,player:Vector3,umbrellaOpen:boolean,dt:number,quality:GraphicsQuality='high'){
  this.time+=dt;const rain=frame.rainIntensity,wet=frame.wetness??rain;
  const dripping=Math.max(rain,wet*.16);
  const raining=rain>0,splashing=rain>.05,runoff=!!this.runoff&&dripping>.02,wetSurfaces=wet>.05;
  this.rain.mesh.setEnabled(raining);this.splash.mesh.setEnabled(splashing);this.runoff?.mesh.setEnabled(runoff);
  if(raining||runoff){
   const density=graphicsBudget[quality].rainDensity;
   if(this.code===0||this.code===2)this.center.set(camera.position.x,0,camera.position.z);
   camera.getDirectionToRef(rightAxis,this.right);
   this.umbrellaVector.set(player.x,player.y+1.85,player.z,umbrellaOpen?1:0);
   const windAngle=(frame.windDirectionDeg??265)*Math.PI/180,windAmount=frame.windSpeedMps*.035*(1+(frame.gustStrength??0)*.6);
   this.wind.set(-Math.sin(windAngle)*windAmount,Math.cos(windAngle)*windAmount);
   const floorY=groundHeight(this.world,this.center.z,this.center.x);
   if(raining){setWeatherDrawCount(this.rain.mesh,Math.floor(rainParticles*density)*6);this.updateBatch(this.rain.material,rain,floorY);}
   if(splashing){setWeatherDrawCount(this.splash.mesh,Math.floor(splashParticles*density)*6);this.updateBatch(this.splash.material,rain,floorY);}
   if(runoff&&this.runoff)this.updateBatch(this.runoff.material,dripping,floorY);
  }
  const activePanes=raining||wetSurfaces;
  for(const pane of this.panes)pane.setEnabled(activePanes);
  if(activePanes&&this.glass){this.glass.setFloat('seconds',this.time);this.glass.setFloat('amount',Math.max(rain,wet*.18));}
  for(const p of this.puddles){p.setEnabled(wetSurfaces);if(wetSurfaces)p.visibility=Math.min(1,wet);}
 }
 private updateBatch(material:ShaderMaterial,amount:number,floorY:number){
  material.setFloat('seconds',this.time);material.setFloat('amount',amount);material.setVector3('rainCenter',this.center);
  material.setVector3('cameraRight',this.right);material.setVector4('umbrella',this.umbrellaVector);material.setFloat('floorY',floorY);
 }
 dispose(){
  this.heightTexture.dispose();
  for(const m of [...this.panes,...this.puddles])m.dispose();
  for(const batch of [this.rain,this.splash,this.runoff])if(batch){batch.mesh.dispose();batch.material.dispose();}
  this.glass?.dispose();this.puddleMaterial.dispose();
 }
}
