import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Place} from '../life/state';
import {gizaTouch} from './egypt/gizaLayout';
/** Authored demonstrations of living trades, not reconstructions of named shops. */
export function heritageScenes(scene:Scene,place:Place):AbstractMesh[]{
 const meshes:AbstractMesh[]=[];
 if(!['eg_giza','eg_siwa','sg_kampong'].includes(place))return meshes;
 const material=(name:string,color:string)=>{const m=new PBRMaterial(name,scene);m.albedoColor=Color3.FromHexString(color);m.roughness=.85;return m;};
 const wood=material('Heritage wood','#795c40'),fiber=material('Heritage palm fibre','#c2a677'),stone=material('Heritage replica limestone','#c9b994'),indigo=material('Heritage textile indigo','#344958'),ochre=material('Heritage textile ochre','#ad793b'),chalk=material('Heritage wax motifs','#e8d9af');
 const box=(name:string,p:number[],size:number[],m:PBRMaterial)=>{const mesh=MeshBuilder.CreateBox(name,{width:size[0],height:size[1],depth:size[2]},scene);mesh.position.set(p[0],p[1],p[2]);mesh.material=m;mesh.isPickable=false;mesh.receiveShadows=true;meshes.push(mesh);return mesh;};
 const table=(x:number,z:number)=>{box('Heritage work table',[x,.8,z],[1.4,.10,.8],wood);for(const dx of[-.58,.58])for(const dz of[-.28,.28])box('Heritage table leg',[x+dx,.39,z+dz],[.07,.78,.07],wood);};
 if(place==='eg_giza'){
  const {sphinx,stone:sample}=gizaTouch;
  table(sphinx.table[0],sphinx.table[1]);
  table(sample.table[0],sample.table[1]);box('Sphinx tactile replica stone',[...sample.stone],[.8,.28,.5],stone);
  // The separate sample is safe to touch; the ancient monument stays untouched.
  for(let i=0;i<8;i++)box('Replica erosion ridge',[sample.stone[0]-.33+i*.09,1.14,sample.stone[2]],[.025,.014,.47],fiber);
 }
 if(place==='eg_siwa'){
  table(29.5,-46.5);
  for(const dx of[-1.25,1.25])for(const dz of[-1,1])box('Siwa date stall post',[29.5+dx,1.19,-46.5+dz],[.08,2.38,.08],wood);
  box('Siwa date stall roof',[29.5,2.40,-46.5],[2.9,.05,2.4],fiber);
  for(let i=0;i<9;i++)box('Siwa date stall frond',[29.5,2.44,-47.6+i*.275],[3.0,.03,.16],i%2?fiber:wood);
  table(26,-37);
  const stool=MeshBuilder.CreateCylinder('Siwa weaving stool',{diameter:.36,height:.45,tessellation:20},scene);stool.position.set(25.70,.225,-36.30);stool.material=wood;stool.isPickable=false;stool.receiveShadows=true;meshes.push(stool);
  for(let i=0;i<9;i++)box('Siwa palm weaving strip',[25.70+(i-4)*.054,.860,-36.86],[.026,.008,.40],i%3?fiber:wood);
  for(let j=0;j<7;j++)box('Siwa palm weaving strip',[25.70,.866,-36.86+(j-3)*.054],[.48,.008,.026],j%2?fiber:wood);
  for(let k=0;k<3;k++)box('Siwa palm weaving strip',[25.70+(k-1)*.054,.861,-37.15],[.022,.006,.18],fiber);
  for(const z of[-37.17,-36.80]){const basket=MeshBuilder.CreateTorus('Siwa woven basket rim',{diameter:.34,thickness:.035,tessellation:20},scene);basket.position.set(26.40,.96,z);basket.material=fiber;basket.isPickable=false;meshes.push(basket);box('Siwa woven basket body',[26.40,.9,z],[.29,.1,.29],fiber);}
 }
 if(place==='sg_kampong'){
  table(5.8,36);
  for(let cloth=0;cloth<3;cloth++){
   const x=7+cloth*.65;box('Kampong Gelam cloth rail',[x,2,36.5],[.06,2.8,.06],wood);box('Kampong Gelam batik panel',[x,1.55,36.4],[.57,1.65,.035],cloth%2?ochre:indigo);
   for(let row=0;row<6;row++)for(let col=0;col<2;col++){const flower=MeshBuilder.CreateTorus('Batik wax motif',{diameter:.13,thickness:.025,tessellation:10},scene);flower.rotation.x=Math.PI/2;flower.position.set(x-.14+col*.28,.92+row*.25,36.375);flower.material=chalk;flower.isPickable=false;meshes.push(flower);}
  }
  for(let i=0;i<3;i++){const hat=MeshBuilder.CreateCylinder('Songkok display',{height:.14,diameter:.22,tessellation:16},scene);hat.position.set(5.35+i*.4,.93,36);hat.scaling.z=.72;hat.material=indigo;hat.isPickable=false;meshes.push(hat);}
 }
 return meshes;
}
