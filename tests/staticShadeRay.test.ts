import {describe,it,expect,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/instancedMesh';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Ray} from '@babylonjs/core/Culling/ray';
import {prepareShadeInWorker,readyIndexedShade,staticShadeRay,staticCameraRay} from '../src/life/staticShadeRay';
import {buildShadeTree,type ShadeTree} from '../src/life/shadeTriangleIndex';
import {inGroundShade} from '../src/life/groundShade';

describe('exact static shadow intersection',()=>{
 it('retains every face when the spatial median has tied centroids',()=>{
  const positions=[0,0,0,4,0,0,0,4,0,5,0,0,9,0,0,5,4,0];
  const indices=Array.from({length:93},(_,face)=>face%3?[0,1,2]:[3,4,5]).flat();
  const tree=buildShadeTree(positions,indices);
  const leaves=(node:ShadeTree):number[]=>node.faces??[...leaves(node.left!),...leaves(node.right!)];
  expect(leaves(tree).sort((a,b)=>a-b)).toEqual(Array.from({length:93},(_,i)=>i));
  expect(tree.bounds).toEqual([0,0,0,9,4,0]);
 });
 it('preserves nearest contact and shade for shared instanced geometry at independent transforms',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),source=MeshBuilder.CreateTorus('shared planting',{diameter:3,thickness:.6,tessellation:48},scene);source.material=new StandardMaterial('bark',scene);
  const first=source.createInstance('first'),second=source.createInstance('second');first.position.set(5,2,-4);first.rotation.set(.36,.47,.18);first.scaling.set(2,.75,1.4);second.position.set(-6,3,8);second.rotation.y=1.2;second.scaling.setAll(1.7);
  first.computeWorldMatrix(true);second.computeWorldMatrix(true);source.isVisible=false;
  const pick=staticCameraRay([first,second],1500),shade=staticShadeRay([first,second]);
  for(const mesh of [first,second])for(let x=-4;x<=4;x+=.5)for(let z=-3;z<=3;z+=.5){
   const ray=new Ray(new Vector3(mesh.position.x+x,9,mesh.position.z+z),new Vector3(.12,-1,.03).normalize(),15),native=ray.intersectsMesh(mesh,false),actual=pick(ray,mesh);
   expect(actual.hit).toBe(native.hit);if(actual.hit){expect(actual.pickedMesh).toBe(mesh);expect(actual.distance).toBeCloseTo(native.distance,4);}
   expect(shade(ray,mesh)).toBe(!!ray.intersectsMesh(mesh,true).hit);
  }
  scene.dispose();engine.dispose();
 });
 it('indexes repeated medium forest surfaces without changing holes or nearest contact',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const ring=MeshBuilder.CreateTorus('medium forest surface',{diameter:3,thickness:.6,tessellation:24},scene);ring.material=new StandardMaterial('bark',scene);
  ring.rotation.set(.36,.47,.18);ring.scaling.set(2,.75,1.4);ring.computeWorldMatrix(true);
  expect(ring.getTotalIndices()).toBeGreaterThanOrEqual(1_500);expect(ring.getTotalIndices()).toBeLessThan(12_000);
  const pick=staticCameraRay([ring],1_500);
  for(let x=-4;x<=4;x+=.5)for(let z=-3;z<=3;z+=.5){
   const ray=new Ray(new Vector3(x,8,z),new Vector3(.12,-1,.03).normalize(),12),native=ray.intersectsMesh(ring,false),spy=vi.spyOn(ray,'intersectsMesh'),actual=pick(ray,ring);
   expect(spy).not.toHaveBeenCalled();expect(actual.hit).toBe(native.hit);if(actual.hit)expect(actual.distance).toBeCloseTo(native.distance,4);spy.mockRestore();
  }
  scene.dispose();engine.dispose();
 });
 it('matches Babylon on dense curved geometry with holes, rotation and nonuniform scale',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const ring=MeshBuilder.CreateTorus('dense ring',{diameter:3,thickness:.6,tessellation:80},scene);
  ring.material=new StandardMaterial('surface',scene);ring.position.set(5,2,-4);ring.rotation.set(.36,.47,.18);ring.scaling.set(2,.75,1.4);ring.computeWorldMatrix(true);
  const accelerated=staticShadeRay([ring]);
  for(let x=-4;x<=4;x+=.4)for(let z=-3;z<=3;z+=.4){
   const ray=new Ray(new Vector3(5+x,8,-4+z),new Vector3(.12,-1,.03).normalize(),30);
   expect(accelerated(ray,ring)).toBe(!!ray.intersectsMesh(ring,true).hit);
  }
  expect(accelerated(new Ray(new Vector3(5,8,-4),Vector3.Down(),1),ring)).toBe(false);
  scene.dispose();engine.dispose();
 });
 it('keeps footprint decisions and disabled/excluded casters unchanged',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const roof=MeshBuilder.CreateSphere('dense canopy',{diameter:6,segments:64},scene);roof.material=new StandardMaterial('canopy',scene);roof.position.set(-3,7,0);roof.computeWorldMatrix(true);
  const accelerated=staticShadeRay([roof]),direction=new Vector3(1,-2,0).normalize();
  for(let x=-7;x<8;x+=.3){const feet=new Vector3(x,0,0);expect(inGroundShade(scene,feet,direction,[roof],new Set(),accelerated)).toBe(inGroundShade(scene,feet,direction,[roof],new Set()));}
  expect(inGroundShade(scene,Vector3.Zero(),direction,[roof],new Set([roof]),accelerated)).toBe(false);
  roof.setEnabled(false);expect(inGroundShade(scene,Vector3.Zero(),direction,[roof],new Set(),accelerated)).toBe(false);
  scene.dispose();engine.dispose();
 });
 it('screens distant static casters before native picking without losing moved or scaled casters',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try{
   const roof=MeshBuilder.CreateBox('rotated roof',{width:6,height:.2,depth:4},scene);
   const distant=MeshBuilder.CreateBox('distant box',{size:4},scene);
   roof.position.y=3;roof.rotation.y=.42;roof.scaling.x=-1.5;
   distant.position.set(100,3,0);
   const spy=vi.spyOn(distant,'intersects'),casters=[roof,distant],excluded=new Set<typeof roof>();
   const sunlight=new Vector3(.1,-1,.2).normalize();
   for(let x=-8;x<=8;x+=.4){
    const feet=new Vector3(x,0,0),expected=inGroundShade(scene,feet,sunlight,casters,excluded);
    spy.mockClear();
    expect(inGroundShade(scene,feet,sunlight,casters,excluded,undefined,true)).toBe(expected);
    expect(spy).not.toHaveBeenCalled();
   }
   roof.setEnabled(false);
   distant.position.x=0;
   expect(inGroundShade(scene,Vector3.Zero(),sunlight,casters,excluded,undefined,true)).toBe(true);
  }finally{scene.dispose();engine.dispose();}
 });
 it('uses native shade until one shared geometry is indexed and ignores replies after disposal',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  class FakeWorker{
   pending:{id:number;positions:Float32Array;indices:Uint32Array}[]=[];
   onmessage?: (event:MessageEvent<{id:number;tree:ShadeTree}>)=>void;
   postMessage(job:(typeof this.pending)[number]){this.pending.push(job);}
   terminate=vi.fn();
  }
  const worker=new FakeWorker();
  vi.stubGlobal('Worker',function Worker(){return worker;});
  try{
   const roof=MeshBuilder.CreateSphere('worker canopy',{diameter:6,segments:64},scene);
   roof.material=new StandardMaterial('canopy',scene);
   roof.position.y=4;
   const second=roof.createInstance('shared geometry');second.position.set(10,4,0);
   const handle=prepareShadeInWorker([roof,second]);
   const ray=new Ray(new Vector3(0,0,0),Vector3.Up(),20);
   expect(handle.status).toMatchObject({scheduled:1,prepared:0,pending:1});
   expect(readyIndexedShade(ray,roof)).toBeUndefined();
   expect(inGroundShade(scene,Vector3.Zero(),Vector3.Down(),[roof,second],new Set(),undefined,true,readyIndexedShade)).toBe(true);
   const [job]=worker.pending;
   worker.onmessage?.({data:{id:job.id,tree:buildShadeTree(job.positions,job.indices)}} as MessageEvent);
   expect(handle.status).toMatchObject({scheduled:1,prepared:1,pending:0});
   expect(readyIndexedShade(ray,roof)).toBe(true);
   expect(readyIndexedShade(ray,second)).toBe(false);
   const nativeRange=roof.subMeshes[0],indexCount=nativeRange.indexCount;
   nativeRange.indexCount-=3;
   expect(readyIndexedShade(ray,roof)).toBeUndefined();
   expect(inGroundShade(scene,Vector3.Zero(),Vector3.Down(),[roof],new Set(),undefined,true,readyIndexedShade))
    .toBe(inGroundShade(scene,Vector3.Zero(),Vector3.Down(),[roof],new Set()));
   nativeRange.indexCount=indexCount;
   expect(readyIndexedShade(ray,roof)).toBe(true);
   const last=MeshBuilder.CreateSphere('aborted canopy',{diameter:6,segments:64},scene);
   last.material=roof.material;
   const cancelled=prepareShadeInWorker([last]);
   cancelled.dispose();
   const late=worker.pending.at(-1)!;
   worker.onmessage?.({data:{id:late.id,tree:buildShadeTree(late.positions,late.indices)}} as MessageEvent);
   expect(readyIndexedShade(ray,last)).toBeUndefined();
  }finally{vi.unstubAllGlobals();scene.dispose();engine.dispose();}
 });
 it('uses the original path for mutable geometry',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const mesh=MeshBuilder.CreateSphere('mutable',{diameter:4,segments:64,updatable:true},scene);mesh.computeWorldMatrix(true);
  const accelerated=staticShadeRay([mesh]),ray=new Ray(new Vector3(0,5,0),Vector3.Down(),10);
  expect(accelerated(ray,mesh)).toBe(!!ray.intersectsMesh(mesh,true).hit);
  mesh.scaling.y=.5;mesh.computeWorldMatrix(true);expect(accelerated(ray,mesh)).toBe(!!ray.intersectsMesh(mesh,true).hit);
  scene.dispose();engine.dispose();
 });
 it('preserves nearest camera distance and holes on dense transformed surfaces',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const ring=MeshBuilder.CreateTorus('camera surface',{diameter:3,thickness:.6,tessellation:80},scene);ring.material=new StandardMaterial('solid',scene);
  ring.position.set(5,2,-4);ring.rotation.set(.36,.47,.18);ring.scaling.set(2,.75,1.4);ring.computeWorldMatrix(true);
  const pick=staticCameraRay([ring]);
  for(let x=-4;x<=4;x+=.4)for(let z=-3;z<=3;z+=.4){
   const ray=new Ray(new Vector3(5+x,8,-4+z),new Vector3(.12,-1,.03).normalize(),9),expected=ray.intersectsMesh(ring,false),actual=pick(ray,ring);
   expect(actual.hit).toBe(expected.hit);
   if(actual.hit){expect(actual.distance).toBeCloseTo(expected.distance,4);expect(Vector3.Distance(actual.pickedPoint!,expected.pickedPoint!)).toBeLessThan(.001);}
  }
  scene.dispose();engine.dispose();
 });
 it('reuses a frozen world inverse and updates it when the mesh moves and freezes again',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try{
   const roof=MeshBuilder.CreateSphere('frozen canopy',{diameter:6,segments:64},scene);
   roof.material=new StandardMaterial('canopy',scene);roof.position.y=4;
   roof.freezeWorldMatrix();
   const shade=staticShadeRay([roof]),pick=staticCameraRay([roof]);
   const clone=vi.spyOn(roof.getWorldMatrix(),'clone');
   const ray=new Ray(new Vector3(0,0,0),Vector3.Up(),20);
   const farRay=new Ray(new Vector3(12,0,0),Vector3.Up(),20);
   expect(shade(ray,roof)).toBe(true);
   expect(pick(ray,roof).distance).toBeCloseTo(1,4);
   expect(shade(farRay,roof)).toBe(false);
   expect(clone).toHaveBeenCalledTimes(1);
   clone.mockRestore();
   roof.unfreezeWorldMatrix();roof.position.set(12,6,0);roof.freezeWorldMatrix();
   expect(shade(ray,roof)).toBe(false);
   expect(pick(farRay,roof).distance).toBeCloseTo(3,4);
   roof.unfreezeWorldMatrix();roof.position.y=8;roof.computeWorldMatrix(true);
   expect(pick(farRay,roof).distance).toBeCloseTo(5,4);
  }finally{scene.dispose();engine.dispose();}
 });
});
