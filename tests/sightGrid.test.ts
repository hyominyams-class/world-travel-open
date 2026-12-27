import {describe,it,expect,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {SubMesh} from '@babylonjs/core/Meshes/subMesh';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {MultiMaterial} from '@babylonjs/core/Materials/multiMaterial';
import {Material} from '@babylonjs/core/Materials/material';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {Ray} from '@babylonjs/core/Culling/ray';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {Skeleton} from '@babylonjs/core/Bones/skeleton';
import {MorphTargetManager} from '@babylonjs/core/Morph/morphTargetManager';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import {SightGrid} from '../src/travel/sightGrid';

function random(seed=0x31151a7){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/0x100000000;};
}
function fixture(){
 const engine=new NullEngine(),scene=new Scene(engine);
 return {scene,dispose:()=>{scene.dispose();engine.dispose();}};
}
function native(scene:Scene,meshes:readonly AbstractMesh[]){
 const set=new Set(meshes),predicate=(mesh:AbstractMesh)=>set.has(mesh)&&mesh.isEnabled()&&mesh.isVisible;
 return (origin:Vector3,direction:Vector3,length:number)=>Boolean(scene.pickWithRay(new Ray(origin,direction,length),predicate,true)?.hit);
}
function segment(from:number[],to:number[]){
 const origin=Vector3.FromArray(from),direction=Vector3.FromArray(to).subtract(origin),length=direction.length();
 direction.normalize();return {origin,direction,length};
}

describe('interaction sight grid',()=>{
 it('matches Babylon over 4,000 seeded segments through transformed and merged geometry',async()=>{
  const f=fixture(),rng=random(),meshes:AbstractMesh[]=[];
  try{
   const transform=(mesh:AbstractMesh,i:number)=>{
    mesh.position.set((rng()-.5)*24,(rng()-.5)*12,(rng()-.5)*24);
    mesh.rotation.set(rng()*3,rng()*6,rng()*3);
    mesh.scaling.set((i%3===0?-1:1)*(.5+rng()*2),.3+rng()*3,.4+rng()*2);
    mesh.computeWorldMatrix(true);meshes.push(mesh);return mesh;
   };
   for(let i=0;i<36;i++){
    const mesh=i%3===0?MeshBuilder.CreateBox('box '+i,{size:1.5},f.scene):i%3===1?MeshBuilder.CreatePlane('plane '+i,{size:3},f.scene):MeshBuilder.CreateSphere('sphere '+i,{diameter:2,segments:8},f.scene);
    if(i%3===0)mesh.setIndices(i%2===0?new Uint16Array(mesh.getIndices()!):new Uint32Array(mesh.getIndices()!));
    transform(mesh,i);
   }
   for(let i=0;i<4;i++){
    const a=MeshBuilder.CreateBox('merge a',{width:2,height:.4},f.scene),b=MeshBuilder.CreateSphere('merge b',{segments:8},f.scene);
    a.position.set(1,2,0);a.rotation.z=.4;b.position.set(-1,1,.5);b.scaling.set(.7,1.5,1);
    transform(Mesh.MergeMeshes([a,b],true,true)!,i);
   }
   const source=meshes[0] as Mesh;source.isPickable=false;
   transform(source.createInstance('instance'),1);
   const sub=MeshBuilder.CreateBox('submesh ranges',{size:4},f.scene);
   sub.releaseSubMeshes();
   new SubMesh(0,0,24,0,6,sub);new SubMesh(0,0,24,12,6,sub);new SubMesh(0,0,24,24,12,sub);
   transform(sub,5);
   const unindexed=new Mesh('non-indexed ranges',f.scene);
   unindexed.setVerticesData(VertexBuffer.PositionKind,[-3,-2,0,-1,-2,0,-2,2,0, 0,-2,0,2,-2,0,1,2,0, 3,-2,0,5,-2,0,4,2,0]);
   unindexed.setIndices([]);unindexed.isUnIndexed=true;unindexed.releaseSubMeshes();
   new SubMesh(0,3,6,0,0,unindexed);transform(unindexed,7);
   const grid=await SightGrid.build(meshes,{sliceMs:1});expect(grid).toBeDefined();
   const expected=native(f.scene,meshes);let hits=0;
   for(let i=0;i<4000;i++){
    const origin=new Vector3((rng()-.5)*34,(rng()-.5)*18,(rng()-.5)*34);
    const direction=new Vector3((rng()-.5)*32,(rng()-.5)*16,(rng()-.5)*32).subtract(origin).normalize();
    const length=rng()*42,result=expected(origin,direction,length);hits+=+result;
    expect(grid!.blocked(origin,direction,length),'segment '+i).toBe(result);
   }
   expect(hits).toBeGreaterThan(300);expect(hits).toBeLessThan(3500);grid!.dispose();
  }finally{f.dispose();}
 });

 it('keeps segment endpoints inclusive, clips outside starts, and handles parallel rays',async()=>{
  const f=fixture();try{
   const wall=MeshBuilder.CreatePlane('wall',{size:4},f.scene),grid=(await SightGrid.build([wall]))!;
   const origin=new Vector3(0,0,-2),direction=new Vector3(0,0,1),expected=native(f.scene,[wall]);
   for(const length of [0,1.9999,2,2.0001,8])expect(grid.blocked(origin,direction,length),'length '+length).toBe(expected(origin,direction,length));
   expect(grid.blocked(origin,direction,1.9999)).toBe(false);expect(grid.blocked(origin,direction,2.0001)).toBe(true);
   for(const ray of [segment([0,0,0],[0,0,2]),segment([0,0,2],[0,0,-2]),segment([-5,1,0],[5,1,0]),segment([5,5,-1],[5,5,1])]){
    expect(grid.blocked(ray.origin,ray.direction,ray.length)).toBe(expected(ray.origin,ray.direction,ray.length));
   }
   grid.dispose();expect(grid.blocked(origin,direction,3)).toBe(false);
  }finally{f.dispose();}
 });

 it('preserves Babylon barycentric tolerance across cell boundaries',async()=>{
  const f=fixture();try{
   // The distant second triangle keeps the tested fringe inside Babylon's mesh bounds.
   const mesh=new Mesh('edge tolerance',f.scene);
   mesh.setVerticesData(VertexBuffer.PositionKind,[0,0,0,10,0,0,0,10,0, -1,-1,1,-1,-.5,1,-.5,-1,1]);mesh.setIndices([0,1,2,3,4,5]);
   const grid=(await SightGrid.build([mesh]))!,expected=native(f.scene,[mesh]);
   for(const x of [-.009,-.001,0,4.999,9.999,10.009,10.02]){
    const origin=new Vector3(x,.001,-2),direction=new Vector3(0,0,1);
    expect(grid.blocked(origin,direction,2.01),'x '+x).toBe(expected(origin,direction,2.01));
   }
  }finally{f.dispose();}
 });

 it('reads enabled/visible state live and skips stale triangles when a wall moves',async()=>{
  const f=fixture();try{
   const wall=MeshBuilder.CreateBox('moving wall',{},f.scene),grid=(await SightGrid.build([wall]))!,expected=native(f.scene,[wall]);
   const origin=new Vector3(0,0,-3),direction=new Vector3(0,0,1);
   expect(grid.blocked(origin,direction,6)).toBe(true);
   wall.setEnabled(false);expect(grid.blocked(origin,direction,6)).toBe(false);
   wall.setEnabled(true);wall.isVisible=false;expect(grid.blocked(origin,direction,6)).toBe(false);
   wall.isVisible=true;expect(grid.blocked(origin,direction,6)).toBe(true);
   // No render between mutation and query. Move outside both the old grid and old ray.
   for(const x of [8,-8,0]){
    wall.position.x=x;wall.rotation.y=.4;wall.scaling.set(-1,2,.6);f.scene.incrementRenderId();
    expect(grid.blocked(origin,direction,6)).toBe(expected(origin,direction,6));
    const movedOrigin=new Vector3(x,0,-3);expect(grid.blocked(movedOrigin,direction,6)).toBe(expected(movedOrigin,direction,6));
   }
   wall.position.set(0,0,0);wall.rotation.setAll(0);wall.scaling.setAll(1);f.scene.incrementRenderId();
   expect(grid.blocked(origin,direction,6)).toBe(true);
   wall.dispose();expect(grid.blocked(origin,direction,6)).toBe(false);
  }finally{f.dispose();}
 });

 it('respects index and vertex subranges instead of indexing the whole buffer',async()=>{
  const f=fixture();try{
   const meshes=[false,true].map(indexed=>{
    const mesh=new Mesh(indexed?'indexed':'unindexed',f.scene);
    mesh.setVerticesData(VertexBuffer.PositionKind,[-4,-1,0,-2,-1,0,-3,1,0, -1,-1,0,1,-1,0,0,1,0, 2,-1,0,4,-1,0,3,1,0]);
    mesh.setIndices(indexed?new Uint32Array([0,1,2,3,4,5,6,7,8]):[]);mesh.isUnIndexed=!indexed;mesh.releaseSubMeshes();
    new SubMesh(0,3,3,indexed?3:0,indexed?3:0,mesh);return mesh;
   });
   for(const mesh of meshes){
    const grid=(await SightGrid.build([mesh]))!,expected=native(f.scene,[mesh]);
    for(const x of [-3,0,3]){
     const origin=new Vector3(x,0,-2),direction=new Vector3(0,0,1);
     expect(grid.blocked(origin,direction,4)).toBe(expected(origin,direction,4));expect(grid.blocked(origin,direction,4)).toBe(x===0);
    }
   }
  }finally{f.dispose();}
 });

 it('uses Babylon for special fill modes, skeletons, morphs and pickable thin instances',async()=>{
  const f=fixture(),rng=random(9831);try{
   const meshes:Mesh[]=[];
   for(const [i,fillMode] of [Material.PointFillMode,Material.WireFrameFillMode,Material.LineListDrawMode,Material.TriangleStripDrawMode,Material.PointListDrawMode].entries()){
    const mesh=MeshBuilder.CreateBox('mode '+fillMode,{},f.scene),material=new StandardMaterial('mode '+fillMode,f.scene);
    material.fillMode=fillMode;mesh.material=material;mesh.position.x=i*3;meshes.push(mesh);
   }
   const skeleton=MeshBuilder.CreateBox('skeleton',{},f.scene);skeleton.skeleton=new Skeleton('bones','bones',f.scene);skeleton.position.x=-3;meshes.push(skeleton);
   const morph=MeshBuilder.CreateBox('morph',{},f.scene);morph.morphTargetManager=new MorphTargetManager(f.scene);morph.position.x=-6;meshes.push(morph);
   const thin=MeshBuilder.CreateBox('thin',{},f.scene);thin.position.set(1,3,0);thin.rotation.y=.3;thin.scaling.set(-1,2,.6);
   thin.thinInstanceAdd([Matrix.Translation(-3,0,0),Matrix.Translation(3,0,0)]);thin.thinInstanceEnablePicking=true;meshes.push(thin);
   const base=MeshBuilder.CreateBox('thin picking disabled',{},f.scene);base.position.set(1,-3,0);base.thinInstanceAdd(Matrix.Translation(20,0,0));base.thinInstanceEnablePicking=false;meshes.push(base);
   const multi=MeshBuilder.CreateBox('mixed submesh material',{},f.scene),material=new MultiMaterial('mixed',f.scene);
   material.subMaterials.push(new StandardMaterial('triangle',f.scene),null);multi.material=material;multi.position.x=-9;multi.releaseSubMeshes();
   new SubMesh(0,0,24,0,18,multi);new SubMesh(1,0,24,18,18,multi);meshes.push(multi);
   const grid=(await SightGrid.build(meshes))!,expected=native(f.scene,meshes);
   for(let i=0;i<500;i++){
    const origin=new Vector3((rng()-.5)*28,(rng()-.5)*12,-5),end=new Vector3((rng()-.5)*28,(rng()-.5)*12,5),direction=end.subtract(origin).normalize();
    expect(grid.blocked(origin,direction,12),'special '+i).toBe(expected(origin,direction,12));
   }
   for(const mesh of [thin,base]){
    for(const x of [-3,0,3,20]){
     const origin=Vector3.TransformCoordinates(new Vector3(x,0,-5),mesh.computeWorldMatrix()),direction=Vector3.TransformNormal(new Vector3(0,0,1),mesh.getWorldMatrix()).normalize();
     expect(grid.blocked(origin,direction,10)).toBe(expected(origin,direction,10));
    }
   }
  }finally{f.dispose();}
 });

 it('does not create Babylon vertex point caches for the static path',async()=>{
  const f=fixture();try{
   const wall=MeshBuilder.CreateBox('static',{},f.scene),points=vi.spyOn(wall,'_generatePointsArray'),intersects=vi.spyOn(wall,'intersects');
   const grid=(await SightGrid.build([wall]))!;
   for(let i=0;i<20;i++)expect(grid.blocked(new Vector3(0,0,-2),new Vector3(0,0,1),4)).toBe(true);
   expect(points).not.toHaveBeenCalled();expect(intersects).not.toHaveBeenCalled();
  }finally{f.dispose();}
 });

 it('applies exclusions and returns undefined for empty, cancelled or over-budget input',async()=>{
  const f=fixture();try{
   const wall=MeshBuilder.CreateBox('excluded',{},f.scene),empty=new Mesh('no geometry',f.scene);
   expect(await SightGrid.build([])).toBeUndefined();expect(await SightGrid.build([empty])).toBeUndefined();
   expect(await SightGrid.build([wall],{exclude:()=>true})).toBeUndefined();
   expect(await SightGrid.build([wall],{isDead:()=>true})).toBeUndefined();
   expect(await SightGrid.build([wall],{maxTriangles:11})).toBeUndefined();
   const kept=MeshBuilder.CreateBox('kept',{},f.scene);kept.position.x=5;
   const grid=(await SightGrid.build([wall,kept],{exclude:mesh=>mesh===wall}))!;
   expect(grid.blocked(new Vector3(0,0,-2),new Vector3(0,0,1),4)).toBe(false);
   expect(grid.blocked(new Vector3(5,0,-2),new Vector3(0,0,1),4)).toBe(true);
   const dense=MeshBuilder.CreateSphere('yielding build',{segments:64},f.scene);let dead=false,yielded=false;
   const timer=setTimeout(()=>{dead=true;yielded=true;},0);
   try{expect(await SightGrid.build([dense],{sliceMs:.1,isDead:()=>dead})).toBeUndefined();expect(yielded).toBe(true);}finally{clearTimeout(timer);}
  }finally{f.dispose();}
 });
 it('indexes only triangles inside regions and answers covered segments like Babylon',async()=>{
  const f=fixture(),rng=random(0x5eed);try{
   const meshes:AbstractMesh[]=[];
   // A large shell spanning both regions and the gap between them, plus scattered walls.
   const shell=MeshBuilder.CreateSphere('shell',{diameter:60,segments:48,sideOrientation:Mesh.DOUBLESIDE},f.scene);shell.position.y=4;meshes.push(shell);
   for(let i=0;i<40;i++){
    const wall=MeshBuilder.CreateBox('wall '+i,{width:.2+rng()*3,height:.5+rng()*3,depth:.2+rng()},f.scene);
    wall.position.set((rng()-.5)*40,rng()*3,(rng()-.5)*40);wall.rotation.y=rng()*6;wall.computeWorldMatrix(true);meshes.push(wall);
   }
   shell.computeWorldMatrix(true);
   const regions=[{minX:-12,maxX:-4,minZ:-6,maxZ:2},{minX:6,maxX:14,minZ:4,maxZ:12}];
   const grid=(await SightGrid.build(meshes,{regions}))!,all=(await SightGrid.build(meshes))!,pick=native(f.scene,meshes);
   const counts=(g:SightGrid)=>(g as unknown as {triangleOwners:Uint32Array}).triangleOwners.length;
   expect(counts(grid)).toBeLessThan(counts(all)/3);
   let checked=0;
   for(let i=0;i<3000;i++){
    const r=regions[i%2],at=()=>[r.minX+rng()*(r.maxX-r.minX),rng()*5-.5,r.minZ+rng()*(r.maxZ-r.minZ)];
    const from=at(),to=at(),{origin,direction,length}=segment(from,to),end=Vector3.FromArray(to);
    expect(grid.covers(origin,end)).toBe(true);
    if(length<.01)continue;
    expect(grid.blocked(origin,direction,length),`${from} -> ${to}`).toBe(pick(origin,direction,length));checked++;
   }
   expect(checked).toBeGreaterThan(2900);
   // Segments leaving a region, or joining the two, are not covered; without regions everything is.
   expect(grid.covers(new Vector3(-8,1,-2),new Vector3(-3,1,-2))).toBe(false);
   expect(grid.covers(new Vector3(-8,1,-2),new Vector3(10,1,8))).toBe(false);
   expect(all.covers(new Vector3(-8,1,-2),new Vector3(10,1,8))).toBe(true);
   expect(await SightGrid.build(meshes,{regions:[{minX:500,maxX:501,minZ:500,maxZ:501}]})).toBeUndefined();
  }finally{f.dispose();}
 },20_000);
});
