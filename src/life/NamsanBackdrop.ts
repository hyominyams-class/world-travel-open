import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {loadFoliageAtlas} from './foliageAtlases';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {BoundingInfo} from '@babylonjs/core/Culling/boundingInfo';
import type {Scene} from '@babylonjs/core/scene';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';

export interface NamsanBackdropSpec {glb:string;forest:string;leavesAtlas:string;woodAtlas:string;groundTexture:string;}
type Tree=[number,number,number,number,number,number];
interface ForestData {trees:Tree[];frameWidth:number;bottom:number;views:number;}
export function validForestData(value:unknown):value is ForestData {
 const v=value as ForestData;
 return !!v&&v.views===8&&v.frameWidth===7.2&&v.bottom===-.5&&Array.isArray(v.trees)&&v.trees.length<=1800&&v.trees.every(t=>Array.isArray(t)&&t.length===6&&t.every(Number.isFinite)&&t[3]>0&&t[3]<4&&(t[5]===0||t[5]===1));
}
const vertex=`precision highp float;
attribute vec3 position;attribute vec2 uv;attribute vec3 treeCenter;attribute vec3 treeSeed;
uniform mat4 viewProjection;uniform vec3 eye;varying vec2 vUV;varying float vView;varying float vDistance;
void main(){
 vec2 toward=eye.xz-treeCenter.xz;float angle=atan(toward.x,toward.y);vec3 right=vec3(cos(angle),0.0,-sin(angle));
 vec3 at=treeCenter+right*((uv.x-.5)*7.2*treeSeed.x)+vec3(0.0,(-.5+uv.y*7.2)*treeSeed.x,0.0);
 vView=mod(angle-treeSeed.y+6.2831853,6.2831853)*1.27323954+treeSeed.z*8.0;vUV=uv;vDistance=distance(at,eye);
 gl_Position=viewProjection*vec4(at,1.0);
}`;
const fragment=`precision highp float;
varying vec2 vUV;varying float vView;varying float vDistance;uniform sampler2D woodAtlas;uniform sampler2D leavesAtlas;uniform vec3 fogDisplayColor;uniform float fogDensity;uniform float brightness;uniform float leaves;uniform float autumn;
vec2 viewUV(float index){vec2 tile=vec2(mod(index,4.0),floor(index/4.0));vec2 local=vec2(vUV.x,1.0-vUV.y)*.9375+.03125;return (tile+local)*.25;}
void main(){
 float species=floor(vView/8.0)*8.0;float a=floor(mod(vView,8.0));float b=mod(a+1.0,8.0);
 vec2 first=viewUV(species+a),second=viewUV(species+b);vec4 c=vec4(0.0);bool foliage=false;
 if(leaves>.5){c=mix(texture2D(leavesAtlas,first),texture2D(leavesAtlas,second),fract(vView));foliage=c.a>=.25;}
 if(!foliage)c=mix(texture2D(woodAtlas,first),texture2D(woodAtlas,second),fract(vView));if(c.a<.25)discard;
 if(foliage&&autumn<.5){float l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=vec3(.42,.60,.24)*clamp(l*1.35,.25,1.2);}
 vec3 color=c.rgb*brightness;float densityDistance=vDistance*fogDensity;
 float fog=clamp(exp(-densityDistance*densityDistance),0.0,1.0);
 color=mix(fogDisplayColor,color,fog);gl_FragColor=vec4(color,1.0);
}`;

/** Unreachable scenery: shared atlas, eight view interpolation, no physics/shadows. */
export class NamsanBackdrop {
 readonly meshes:AbstractMesh[]=[];readonly treeCount:number;
 private materials:ShaderMaterial[]=[];private textures:Texture[]=[];private cardMeshes:Mesh[]=[];private leavesEnabled=true;
 get leafCardCount():number{return this.leavesEnabled?this.cardMeshes.length:0;}
 private terrainMaterials:{material:PBRMaterial;color:Color3}[]=[];
 private readonly lastFogColor=new Color3(NaN,NaN,NaN);
 private readonly fogDisplayColor=new Color3();
 private constructor(private scene:Scene,private terrain:AssetContainer,data:ForestData,spec:NamsanBackdropSpec,atlases:{wood:Texture;leaves:Texture}){
  this.treeCount=data.trees.length;this.meshes.push(...terrain.meshes);
  for(const m of terrain.meshes){m.isPickable=false;m.receiveShadows=false;m.metadata={...m.metadata,role:'distant-scenery'};}
  for(const m of terrain.materials)if(m instanceof PBRMaterial){m.maxSimultaneousLights=2;m.metallic=0;m.roughness=1;this.terrainMaterials.push({material:m,color:m.albedoColor.clone()});}
  const ground=new Texture(spec.groundTexture,scene,false,false);ground.wrapU=ground.wrapV=Texture.WRAP_ADDRESSMODE;ground.anisotropicFilteringLevel=4;this.textures.push(ground);
  for(const material of scene.materials)if(material instanceof PBRMaterial&&['Forest floor','Backdrop earth'].includes(material.name)){material.albedoTexture=ground;material.albedoColor.set(.58,.59,.39);}
  for(const record of this.terrainMaterials)record.color.copyFrom(record.material.albedoColor);
  for(const texture of Object.values(atlases)){
   texture.wrapU=texture.wrapV=Texture.CLAMP_ADDRESSMODE;
   texture.hasAlpha=true;
   this.textures.push(texture);
  }
  // Leaves cover wood at the same alpha cutoff as the former two passes. The
  // shared card keeps both authored layers but submits each tree only once.
  const material=new ShaderMaterial('Namsan background forest',scene,{vertexSource:vertex,fragmentSource:fragment},{attributes:['position','uv','treeCenter','treeSeed'],uniforms:['viewProjection','eye','fogDisplayColor','fogDensity','brightness','leaves','autumn'],samplers:['woodAtlas','leavesAtlas'],needAlphaTesting:true});material.backFaceCulling=false;material.setTexture('woodAtlas',atlases.wood);material.setTexture('leavesAtlas',atlases.leaves);this.materials.push(material);
   for(let sector=0;sector<4;sector++){
    const trees=data.trees.filter(t=>(t[0]>=0?1:0)+(t[2]>=165?2:0)===sector);if(!trees.length)continue;
    const positions:number[]=[],uvs:number[]=[],centers:number[]=[],seeds:number[]=[],indices:number[]=[];
    for(const t of trees){const base=positions.length/3;for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){positions.push(t[0]+(u-.5)*7.2*t[3],t[1]+(-.5+v*7.2)*t[3],t[2]);uvs.push(u,v);centers.push(t[0],t[1],t[2]);seeds.push(t[3],t[4],t[5]);}indices.push(base,base+1,base+2,base,base+2,base+3);}
    const mesh=new Mesh('Namsan backdrop forest '+sector,scene),geometry=new VertexData();geometry.positions=positions;geometry.uvs=uvs;geometry.indices=indices;geometry.applyToMesh(mesh);mesh.setVerticesData('treeCenter',centers,false,3);mesh.setVerticesData('treeSeed',seeds,false,3);mesh.material=material;mesh.isPickable=false;mesh.receiveShadows=false;mesh.metadata={role:'distant-scenery'};
    const b=mesh.getBoundingInfo().boundingBox;mesh.setBoundingInfo(new BoundingInfo(b.minimum.subtract(new Vector3(20,0,20)),b.maximum.add(new Vector3(20,0,20))));mesh.freezeWorldMatrix();this.meshes.push(mesh);this.cardMeshes.push(mesh);
   }
  this.update(Vector3.Zero(),'autumn',960,0);
 }
 static async create(scene:Scene,spec:NamsanBackdropSpec,isDead:()=>boolean):Promise<NamsanBackdrop|undefined>{
  const response=await fetch(spec.forest);if(!response.ok)throw Error('Namsan forest unavailable');const data:unknown=await response.json();if(!validForestData(data))throw Error('Invalid Namsan forest');
  const terrain=await LoadAssetContainerAsync(spec.glb,scene);
  if(isDead()){terrain.dispose();return;}
  const [wood,leaves]=await Promise.all([loadFoliageAtlas(scene,spec.woodAtlas,false),loadFoliageAtlas(scene,spec.leavesAtlas,false)]);
  if(isDead()||!wood||!leaves){
   wood?.dispose();leaves?.dispose();terrain.dispose();
   if(isDead())return;
   throw Error('Forest atlas unavailable');
  }
  terrain.addAllToScene();
  return new NamsanBackdrop(scene,terrain,data,spec,{wood,leaves});
 }
 update(eye:Vector3,season:string,minute:number,overcast:number){
  const night=Math.max(0,Math.min(1,(minute-1060)/80));
  this.leavesEnabled=season!=='winter';
  const fogColor=this.scene.fogColor;
  if(!this.lastFogColor.equals(fogColor)){
   this.lastFogColor.copyFrom(fogColor);
   this.fogDisplayColor.set(
    Math.pow(Math.max(0,fogColor.r),.454545),
    Math.pow(Math.max(0,fogColor.g),.454545),
    Math.pow(Math.max(0,fogColor.b),.454545)
   );
   for(const material of this.materials)material.setColor3('fogDisplayColor',this.fogDisplayColor);
  }
  for(const material of this.materials){material.setVector3('eye',eye);material.setFloat('fogDensity',this.scene.fogDensity);material.setFloat('brightness',(.72-.12*overcast)*(1-night*.82));material.setFloat('autumn',season==='autumn'?1:0);material.setFloat('leaves',this.leavesEnabled?1:0);}
  for(const {material,color}of this.terrainMaterials)material.albedoColor=season==='winter'?new Color3(.52,.55,.49):color;
 }
 dispose(){for(const m of this.meshes)if(!m.isDisposed())m.dispose();for(const m of this.materials)m.dispose();for(const t of this.textures)t.dispose();this.terrain.dispose();}
}
