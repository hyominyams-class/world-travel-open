import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {Scene} from '@babylonjs/core/scene';
import type {Material} from '@babylonjs/core/Materials/material';
import type {TransformNode} from '@babylonjs/core/Meshes/transformNode';

/** Tabletop teaching models share the counter's collision footprint. One draw per room. */
export function buildExhibit(scene:Scene,root:TransformNode,material:Material,basket:boolean){
 const parts:Mesh[]=[];
 const paint=(mesh:Mesh,hex:string,x:number,y:number,z:number)=>{
  const c=Color3.FromHexString(hex).toLinearSpace();
  const colors=new Float32Array(mesh.getTotalVertices()*4);
  for(let i=0;i<colors.length;i+=4){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b;colors[i+3]=1;}
  mesh.setVerticesData(VertexBuffer.ColorKind,colors,false,4);
  mesh.position.set(x,y,z);
  parts.push(mesh);
  return mesh;
 };
 const box=(x:number,y:number,z:number,width:number,height:number,depth:number,c:string)=>
  paint(MeshBuilder.CreateBox('part',{width,height,depth},scene),c,x,y,z);
 if(basket){
  root.position.set(-17.77,1.02,-16.91);
  // Two small coiled vessels. The stepped lid sits over the rim.
  for(const [x,z,scale] of [[.09,-.04,1],[-.19,.09,.62]]){
   const dark='#553128',amber='#be7139',straw='#efd294';
   paint(MeshBuilder.CreateLathe('vessel',{tessellation:28,shape:[[0,0],[.091,0],[.15,.235],[.154,.25],[.142,.264],[.015,.47],[0,.476]].map(([r,y])=>new Vector3(r*scale,y*scale,0))},scene),straw,x,0,z);
   for(let i=0;i<24;i++){
    const y=.011+i*.019,r=y<.25?.092+.244*y:.154-.63*(y-.25);
    const color=[2,3,10,11,13,18,22].includes(i)?dark:i%2===0?amber:straw;
    paint(MeshBuilder.CreateTorus('coil',{diameter:2*r*scale,thickness:.012*scale,tessellation:18},scene),color,x,y*scale,z);
   }
   for(let i=0;i<18;i++){
    const a=i*Math.PI/9;
    const m=box(x+Math.sin(a)*.124*scale,.128*scale,z+Math.cos(a)*.124*scale,.023*scale,.077*scale,.009*scale,dark);
    m.rotation.set(.24,a,i%2===0?.5:-.5);
   }
  }
 }else{
  root.position.set(-17.24,1.02,-10.93);
  const timber='#874830',snow='#e5eff3',dark='#284353',glass='#ffd895';
  box(0,.018,0,.78,.036,.49,dark);
  box(0,.044,0,.77,.016,.48,snow);
  for(const x of [-.24,0,.24])for(const z of [-.12,.12])box(x,.117,z,.028,.13,.028,dark);
  box(0,.19,0,.61,.025,.36,dark);
  box(0,.298,0,.59,.195,.33,timber);
  for(const side of [-1,1]){
   for(const x of [-.22,-.11,0,.11,.22]){
    box(x,.307,.167*side,.079,.093,.009,dark);
    box(x,.307,.173*side,.061,.072,.006,glass);
    box(x,.307,.177*side,.005,.073,.003,dark);
   }
   box(0,.427,.1*side,.655,.024,.217,snow).rotation.x=side*.34;
   box(.296*side,.296,0,.012,.19,.077,dark);
  }
  box(0,.413,0,.592,.047,.15,timber);
  box(.19,.468,-.064,.05,.112,.05,dark);
  for(let i=0;i<5;i++)box(-.326,.065+i*.026,.174-i*.04,.072,.026,.045,timber);
 }
 const mesh=Mesh.MergeMeshes(parts,true,true);
 if(!mesh)throw Error('Invalid exhibit geometry');
 mesh.name=basket?'RW coiled basket study':'RU raised house study';
 mesh.material=material;mesh.parent=root;mesh.isPickable=false;mesh.receiveShadows=true;
 return mesh;
}
