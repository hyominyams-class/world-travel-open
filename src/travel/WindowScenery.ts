import {lawnTexture} from '../life/travelLite';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {Place} from '../life/state';

/** Human-scale window foregrounds, composed in the same coordinates as their rooms. */
export function addWindowScenery(scene:Scene,place:Place):Mesh[] {
 if(!['library','cafe','gangnam'].includes(place))return [];
 const result:Mesh[]=[],meshes:Mesh[]=[],materials:PBRMaterial[]=[];
 const planar=new Map<PBRMaterial,number>();
 const mat=(name:string,color:string,rough=.8,sourceName?:string)=>{const source=scene.materials.find(m=>m instanceof PBRMaterial&&m.name===sourceName) as PBRMaterial|undefined;const m=source?.clone('Travel window '+name)??new PBRMaterial('Travel window '+name,scene);m.albedoColor=Color3.FromHexString(color);m.metallic=0;m.roughness=rough;m.lightmapTexture=null;m.ambientTexture=null;materials.push(m);return m;};
 const stone=mat('garden limestone','#b3ad9b'),stoneCap=mat('garden limestone cap','#d0c9b6'),metal=mat('gutter','#354e4d',.56),soil=mat('garden soil','#3b2f25'),snow=mat('snow caps','#cad9de');
 const box=(name:string,x:number,y:number,z:number,w:number,h:number,d:number,m:PBRMaterial)=>{const mesh=MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);mesh.position.set(x,y,z);mesh.material=m;mesh.receiveShadows=true;mesh.isPickable=false;meshes.push(mesh);return mesh;};
 if(place==='library'){
  // Textured lawn and stone for the reading garden; the planting itself comes from the
  // scenery kit (libraryGardenBackdrop), so nothing here is a flat-coloured stand-in.
  const grass=new Texture(lawnTexture,scene);
  grass.anisotropicFilteringLevel=4;
  const turf=(name:string,tint:string)=>{const m=mat(name,tint,.96);m.albedoTexture=grass;planar.set(m,2.6);return m;};
  const lawn=turf('garden lawn','#e2efcd'),meadow=turf('meadow','#bcd79a');
  const brick=mat('garden brick','#f2e6dc',.9);const brickTexture=new Texture('/assets/new-map-nature-v1/warm-brick-640.jpg',scene);brickTexture.anisotropicFilteringLevel=8;brick.albedoTexture=brickTexture;planar.set(brick,1.5);
  const wall=brick,wallCap=mat('garden wall cap','#d8d1c1',.8),paving=mat('garden paving','#bdb5a3',.88);
  box('Library interior ceiling underside',0,3.59,0,11.2,.08,9.2,mat('ceiling plaster','#c5c1b2'));
  scene.getMeshByName('Travel courtyard grass')?.setEnabled(false);scene.getMeshByName('Travel courtyard boundary')?.setEnabled(false);
  box('Library meadow',-10,-.16,6,90,.1,90,meadow);
  box('Library courtyard lawn',-12,-.08,0,13,.12,29,lawn);
  box('Library entry lawn',4.5,-.085,9.4,20,.11,8,lawn);
  box('Library entry terrace',0,-.035,6.7,7.2,.07,5.0,paving);
  for(let i=0;i<18;i++)box('Library garden path stone',-7.25,-.005,-12.8+i*1.45,1.22,.045,1.37,paving);
  for(let i=0;i<6;i++)box('Library cross path stone',-8.5-i*1.25,.001,4,1.18,.045,1.24,paving);
  for(let i=0;i<9;i++)box('Library entry stepping stone',0,-.002,4.75+i*.9,1.35,.045,.82,paving);
  // Low brick garden walls with stone-capped piers; kit shrubs sit just inside them.
  for(const [z,len] of [[-8,13],[5.7,14.4]] as const){box('Library garden wall',-18.6,.33,z,.36,.66,len,wall);box('Library garden wall cap',-18.6,.69,z,.46,.06,len+.04,wallCap);}
  for(const z of [-14.4,-1.5,12.9]){box('Library garden pier',-18.6,.5,z,.52,1,.52,wall);box('Library garden pier cap',-18.6,1.03,z,.62,.07,.62,wallCap);}
  for(const [x,len] of [[-9.95,17.3],[7.85,13.3]] as const){box('Library entry wall',x,.33,13.4,len,.66,.36,wall);box('Library entry wall cap',x,.69,13.4,len+.04,.06,.46,wallCap);}
  for(const x of [-1.32,1.32]){box('Library gate pier',x,.6,13.4,.5,1.2,.5,wall);box('Library gate pier cap',x,1.23,13.4,.6,.07,.6,wallCap);}
  // Planting beds: stone kerbs and soil under the kit shrubs and grasses.
  for(const z of [-5.2,7.2]){box('Library planting edge',-10.8,.16,z,5.4,.32,1.7,brick);box('Library planting bed',-10.8,.32,z,5.08,.035,1.39,soil);}
  for(const x of [-2.75,2.75]){box('Library entry bed edge',x,.11,10.9,3.3,.22,2.5,wall);box('Library entry bed',x,.225,10.9,3.05,.03,2.25,soil);}
  box('Library courtyard slot drain',-5.72,.018,0,.16,.035,8.0,metal);
  for(let i=0;i<9;i++)box('Library entry drain slot',-2.4+i*.6,.012,8.85,.34,.02,.045,metal);
 }
 if(place==='cafe'){
  const canvas=mat('awning canvas','#52655b');const awning=box('Cafe window exterior awning',-4.46,3.06,0,1.17,.055,10.12,canvas);awning.rotation.z=-.12;
  box('Cafe window rain gutter',-5.04,2.985,0,.07,.09,10.16,metal);
  const pipe=MeshBuilder.CreateCylinder('Cafe exterior drain pipe',{height:2.97,diameter:.055,tessellation:12},scene);pipe.position.set(-5.04,1.495,-4.88);pipe.material=metal;meshes.push(pipe);
  for(const z of [-4,1,5])for(let i=0;i<7;i++)box('Cafe pavement drain slots',-4.94,.016,z+i*.055,.35,.009,.024,metal);
 }
 if(place==='gangnam'){
  box('Gangnam windbreak top snow',-48,1.88,-12.5,2.38,.045,.10,snow);
  box('Gangnam shelter seat snow',-48,.57,-12.95,1.74,.035,.34,snow);

  box('Gangnam rest shelf snow rim',-45.3,.974,-16.15,.47,.025,.10,snow);
 }
 for(const m of materials){const group=meshes.filter(mesh=>mesh.material===m);if(!group.length){m.dispose();continue;}const merged=Mesh.MergeMeshes(group,true,true,undefined,false,false);if(merged){merged.name='Travel window scenery '+m.name;const tile=planar.get(m);if(tile)planarUv(merged,tile);merged.isPickable=false;merged.receiveShadows=true;merged.freezeWorldMatrix();result.push(merged);}}
 return result;
}

/** World-space box mapping so textures keep one scale across differently sized slabs. */
function planarUv(mesh:Mesh,tile:number){
 const p=mesh.getVerticesData(VertexBuffer.PositionKind),n=mesh.getVerticesData(VertexBuffer.NormalKind);if(!p||!n)return;
 const uv=new Float32Array(p.length/3*2);
 for(let i=0;i<p.length/3;i++){const ax=Math.abs(n[i*3]),ay=Math.abs(n[i*3+1]),az=Math.abs(n[i*3+2]);
  const [u,v]=ay>=ax&&ay>=az?[p[i*3],p[i*3+2]]:ax>=az?[p[i*3+2],p[i*3+1]]:[p[i*3],p[i*3+1]];uv[i*2]=u/tile;uv[i*2+1]=v/tile;}
 mesh.setVerticesData(VertexBuffer.UVKind,uv,false);
}
