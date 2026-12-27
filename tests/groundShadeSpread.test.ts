import {afterEach,describe,expect,it,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {SubMesh} from '@babylonjs/core/Meshes/subMesh';
import '@babylonjs/core/Meshes/instancedMesh';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Ray} from '@babylonjs/core/Culling/ray';
import {configureShadeIndex,prepareShadeInWorker,readyIndexedShade,staticShadeRay} from '../src/life/staticShadeRay';
import {buildShadeTree,distanceToShadeSurface,packShadeTree,type ShadeTree} from '../src/life/shadeTriangleIndex';
import {GROUND_SHADE_OFFSETS,GroundShadeSampler,inGroundShade,type GroundShadeQuery} from '../src/life/groundShade';

afterEach(()=>{configureShadeIndex({partialRanges:false});vi.unstubAllGlobals();});

/** Two dense canopies merged into one buffer; the mesh draws only the second one,
 * as split material families from one exported buffer do. */
function partialCanopy(scene:Scene){
 const first=MeshBuilder.CreateSphere('first',{diameter:6,segments:48},scene),second=MeshBuilder.CreateSphere('second',{diameter:6,segments:48},scene);
 first.position.set(-12,6,0);second.position.set(0,6,0);
 const half=first.getTotalIndices();
 const merged=Mesh.MergeMeshes([first,second],true)!;merged.material=new StandardMaterial('oak',scene);
 const total=merged.getTotalIndices();
 merged.subMeshes=[];new SubMesh(0,0,merged.getTotalVertices(),half,total-half,merged);
 merged.computeWorldMatrix(true);
 return {mesh:merged,range:{start:half,count:total-half}};
}

describe('1-0 shade index for partial index ranges',()=>{
 it('indexes only the drawn range and matches native picking when enabled',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try{
   const {mesh}=partialCanopy(scene);
   configureShadeIndex({partialRanges:true});
   const shade=staticShadeRay([mesh]),down=new Vector3(.1,-1,.05).normalize();
   let hits=0;
   for(let x=-16;x<=4;x+=.5)for(let z=-4;z<=4;z+=.5){
    const ray=new Ray(new Vector3(x,14,z),down,20),native=!!ray.intersectsMesh(mesh,true).hit;
    expect(readyIndexedShade(ray,mesh)).toBe(native);
    expect(shade(ray,mesh)).toBe(native);
    if(native)hits++;
   }
   expect(hits).toBeGreaterThan(20);
   // The undrawn first canopy never shades.
   expect(readyIndexedShade(new Ray(new Vector3(-12,0,0),Vector3.Up(),20),mesh)).toBe(false);
  }finally{scene.dispose();engine.dispose();}
 });
 it('keeps native picking for partial ranges when the flag is off',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try{
   const {mesh}=partialCanopy(scene);
   const shade=staticShadeRay([mesh]),ray=new Ray(new Vector3(0,0,0),Vector3.Up(),20);
   expect(readyIndexedShade(ray,mesh)).toBeUndefined();
   expect(shade(ray,mesh)).toBe(true);
  }finally{scene.dispose();engine.dispose();}
 });
 it('builds the drawn range in the worker one geometry per task',async()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  class FakeWorker{
   pending:{id:number;positions:Float32Array;indices:Uint32Array;packed?:boolean}[]=[];
   onmessage?:(event:MessageEvent<{id:number;tree:ShadeTree}>)=>void;
   postMessage(job:(typeof this.pending)[number]){this.pending.push(job);}
   terminate=vi.fn();
  }
  const worker=new FakeWorker();
  vi.stubGlobal('Worker',function Worker(){return worker;});
  try{
   configureShadeIndex({partialRanges:true});
   const {mesh,range}=partialCanopy(scene);
   const other=MeshBuilder.CreateSphere('other',{diameter:6,segments:48},scene);other.material=mesh.material;other.position.set(20,6,0);other.computeWorldMatrix(true);
   const handle=prepareShadeInWorker([mesh,other],{spread:true});
   expect(handle.status).toMatchObject({scheduled:2,pending:2});
   expect(worker.pending).toHaveLength(0);
   await new Promise(resolve=>setTimeout(resolve,0));
   expect(worker.pending).toHaveLength(1);
   await new Promise(resolve=>setTimeout(resolve,0));
   expect(worker.pending).toHaveLength(2);
   expect(worker.pending[0].indices).toHaveLength(range.count);expect(worker.pending.every(job=>job.packed)).toBe(true);
   for(const job of worker.pending)worker.onmessage?.({data:{id:job.id,tree:packShadeTree(buildShadeTree(job.positions,job.indices))}} as MessageEvent);
   expect(handle.status).toMatchObject({scheduled:2,prepared:2,pending:0});
   const down=new Vector3(.1,-1,.05).normalize();
   for(let x=-16;x<=4;x+=.5){const ray=new Ray(new Vector3(x,14,0),down,20);expect(readyIndexedShade(ray,mesh)).toBe(!!ray.intersectsMesh(mesh,true).hit);}
  }finally{scene.dispose();engine.dispose();}
 });
 it('never queues a range twice while an earlier pass is building it, and requeues after dispose',async()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const workers:{pending:{id:number}[]}[]=[];
  vi.stubGlobal('Worker',function Worker(){const w={pending:[] as {id:number}[],onmessage:undefined,postMessage(job:{id:number}){w.pending.push(job);},terminate(){}};workers.push(w);return w;});
  try{
   configureShadeIndex({partialRanges:true});
   const {mesh}=partialCanopy(scene);
   const early=prepareShadeInWorker([mesh]);expect(early.status).toMatchObject({scheduled:1,pending:1});
   const late=prepareShadeInWorker([mesh]);expect(late.status).toMatchObject({scheduled:0,pending:0});
   early.dispose();
   const again=prepareShadeInWorker([mesh]);expect(again.status).toMatchObject({scheduled:1,pending:1});again.dispose();
  }finally{scene.dispose();engine.dispose();}
 });
});

describe('1-0 packed shade trees',()=>{
 it('finds the same distances as the node tree for any and nearest hits',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try{
   const mesh=MeshBuilder.CreateSphere('terrain',{diameter:12,segments:40},scene);
   const positions=mesh.getVerticesData('position')!,indices=mesh.getIndices()!,tree=buildShadeTree(positions,indices),packed=packShadeTree(tree);
   expect(packed.faces).toHaveLength(indices.length/3);
   let hits=0;
   for(let k=0;k<400;k++){
    const a=k*2.399963,origin={x:Math.cos(a)*(k%9),y:9-(k%7),z:Math.sin(a)*(k%11)-4};
    const d=new Vector3(Math.sin(k)*.4,-1,Math.cos(k*1.7)*.3).normalize();
    const ray={origin,direction:{x:d.x,y:d.y,z:d.z},length:30,epsilon:Ray.Zero().epsilon};
    for(const fast of [true,false]){
     const node=distanceToShadeSurface(ray,{positions,indices,tree},fast),flat=distanceToShadeSurface(ray,{positions,indices,tree:packed},fast);
     expect(flat).toBe(node);if(!fast&&Number.isFinite(node))hits++;
    }
   }
   expect(hits).toBeGreaterThan(50);
  }finally{scene.dispose();engine.dispose();}
 });
});

describe('1-0 ground shade spread across frames',()=>{
 function scene(){
  const engine=new NullEngine(),scene=new Scene(engine);
  const roof=MeshBuilder.CreateBox('roof',{width:6,height:.3,depth:4},scene);roof.position.set(-2,4,0);roof.rotation.y=.3;roof.computeWorldMatrix(true);
  const tree=MeshBuilder.CreateSphere('canopy',{diameter:3,segments:24},scene);tree.position.set(5,5,1);tree.computeWorldMatrix(true);
  return {engine,scene,casters:[roof,tree]};
 }
 it('reaches the same decision as the single-frame check',()=>{
  const {engine,scene:s,casters}=scene();
  try{
   const sun=new Vector3(.4,-1,.15).normalize(),sampler=new GroundShadeSampler();
   for(let x=-8;x<=8;x+=.2)for(const z of [-2,0,1.5]){
    const feet=new Vector3(x,0,z),query:GroundShadeQuery={scene:s,feet,sunDirection:sun,casters,excluded:new Set()};
    const expected=inGroundShade(s,feet,sun,casters,new Set());
    for(let frame=0;frame<GROUND_SHADE_OFFSETS.length;frame++)sampler.step(query);
    expect(sampler.take(query)).toBe(expected);
    // Too few frames before the tick: the rest is cast immediately.
    sampler.step(query);
    expect(sampler.take(query)).toBe(expected);
    expect(sampler.take(query)).toBe(expected);
   }
  }finally{s.dispose();engine.dispose();}
 });
 it('casts at most one ray per frame and none after the decision',()=>{
  const {engine,scene:s,casters}=scene();
  try{
   const pick=vi.spyOn(s,'pickWithRay'),sampler=new GroundShadeSampler();
   const query:GroundShadeQuery={scene:s,feet:new Vector3(30,0,0),sunDirection:new Vector3(.4,-1,.15).normalize(),casters,excluded:new Set()};
   for(let frame=1;frame<=8;frame++){sampler.step(query);expect(pick).toHaveBeenCalledTimes(Math.min(frame,GROUND_SHADE_OFFSETS.length));}
   expect(sampler.take(query)).toBe(false);
   expect(pick).toHaveBeenCalledTimes(GROUND_SHADE_OFFSETS.length);
  }finally{s.dispose();engine.dispose();}
 });
 it('never shades with the sun below the horizon, excluded casters or after reset',()=>{
  const {engine,scene:s,casters}=scene();
  try{
   const sampler=new GroundShadeSampler(),feet=new Vector3(-2,0,0);
   const query:GroundShadeQuery={scene:s,feet,sunDirection:new Vector3(.4,-1,.15).normalize(),casters,excluded:new Set()};
   expect(sampler.take(query)).toBe(true);
   expect(sampler.take({...query,sunDirection:new Vector3(.4,1,.15)})).toBe(false);
   expect(sampler.take({...query,excluded:new Set(casters)})).toBe(false);
   sampler.step(query);sampler.reset();
   expect(sampler.take({...query,excluded:new Set(casters)})).toBe(false);
  }finally{s.dispose();engine.dispose();}
 });
});
