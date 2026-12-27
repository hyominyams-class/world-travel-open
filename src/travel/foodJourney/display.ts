import type {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {groundHeight,type NavWorld} from '../../life/navigation';
import type {Place} from '../../life/state';
import {stops,type StopId} from '../culture/stops';

// Lightweight counter samples sit on existing furniture. No textures or food downloads.
type Display=[StopId,number,number,number,'cakes'|'drink'|'soup'|'rice'|'roll',string];
const displays:Display[]=[
 ['kr_truck',-51.56,1.14,-20.45,'cakes','#da8d36'],
 ['kr_tea',-3.27,1.02,-1.48,'drink','#c02438'],
 ['kr_shop',2.12,1.03,3.48,'roll','#233337'],
 ['sg_market',-10.65,1.025,11.67,'drink','#fd8ca7'],
 ['sg_taste',-9.41,.882,1.28,'soup','#ec7a23'],
 ['eg_breakfast',-10,1.005,12.32,'cakes','#9c531e'],
 ['eg_lunch',-8,.798,-6,'rice','#bc6627'],
 ['rw_harvest',-17,1.025,-16.38,'drink','#8c4217'],
 ['rw_dish',-8,.837,-30.64,'rice','#f0be5e'],
 ['ru_kitchen',-18,1.025,-10.38,'soup','#df9734'],
 ['ru_sweets',-12,.837,-18.64,'cakes','#e5ab58'],
];
export function createDisplays(scene:Scene,world:NavWorld,place:Place){
 const items:Mesh[]=[];
 for(const [stop,x,level,z,style,tint] of displays){
  if(stops[stop].place!==place)continue;
  const floor=level+groundHeight(world,z,x),parts:Mesh[]=[];
  function disk(dx:number,y:number,dz:number,d:number,height:number,color:string,base=d){
   const mesh=MeshBuilder.CreateCylinder('sample',{height,diameterTop:d,diameterBottom:base,tessellation:16},scene);
   mesh.position.set(dx,y+height/2,dz);
   const c=Color3.FromHexString(color),colors=new Float32Array(mesh.getTotalVertices()*4);
   for(let i=0;i<colors.length;i+=4)colors.set([c.r,c.g,c.b,1],i);
   mesh.setVerticesData(VertexBuffer.ColorKind,colors);
   parts.push(mesh);
  }
  disk(0,0,0,.29,.015,'#d3a466',.265);
  disk(0,.015,0,.273,.009,'#fff2d8');
  if(style==='drink'){
   disk(0,.024,0,.11,.137,tint,.08);
   disk(0,.161,0,.115,.008,'#ffefd6');
   disk(.019,.169,0,.007,.065,'#ffdf96');
  }else if(style==='soup'||style==='rice'){
   disk(0,.024,0,.22,.075,'#f7e7cb',.105);
   disk(0,.099,0,.199,.003,tint);
   for(let i=0;i<7;i++)disk(.055*Math.cos(i*2.4),.102,.052*Math.sin(i*2.4),.023,.01,i%2?'#679135':'#ffe7a6');
  }else if(style==='roll'){
   for(let i=0;i<6;i++){
    const a=(i%3-1)*.068,b=(i<3?-1:1)*.034;
    disk(a,.024,b,.066,.032,tint);disk(a,.056,b,.058,.002,'#fff3da');disk(a,.058,b,.034,.002,'#ef9331');
   }
  }else for(let i=0;i<3;i++){
   disk(.012*i,.024+.026*i,0,.162,.021,tint,.15);
   disk(.012*i,.045+.026*i,0,.151,.005,'#a85422',.162);
  }
  const item=Mesh.MergeMeshes(parts,true);
  if(!item)continue;
  item.name='Menu display '+stop;item.position.set(x,floor,z);item.isPickable=false;
  const mat=new StandardMaterial(item.name,scene);
  mat.specularColor.set(.07,.07,.07);
  mat.emissiveColor.set(.045,.028,.008);
  if(stop==='kr_truck'){
   // The night truck can be below the dynamic light budget. Bake the warm
   // counter tint into this small vertex-coloured display only.
   mat.disableLighting=true;
   mat.emissiveColor.set(.86,.73,.58);
  }
  item.material=mat;item.freezeWorldMatrix();item.setEnabled(false);items.push(item);
 }
 return items;
}
