import {describe,expect,it} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {Observable} from '@babylonjs/core/Misc/observable';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import '@babylonjs/core/Meshes/instancedMesh';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {CascadedShadowGenerator} from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import {ShadowOnlyBatches,shadowMergeable} from '../src/life/shadowOnlyBatches';
import {alternateFarCascade,staleCascadeHolds} from '../src/life/cascadeCadence';

function fixture(){
 const engine=new NullEngine(),scene=new Scene(engine);new FreeCamera('camera',new Vector3(0,2,-10),scene);
 const sun=new DirectionalLight('sun',new Vector3(0,-1,1),scene),shadow=new ShadowGenerator(512,sun);
 const stone=new StandardMaterial('stone',scene),wood=new StandardMaterial('wood',scene),cloth=new StandardMaterial('cloth',scene);cloth.backFaceCulling=false;
 const box=(name:string,material:StandardMaterial,x:number,mirror=false)=>{
  const m=MeshBuilder.CreateBox(name,{width:1,height:2,depth:.5},scene);m.material=material;m.position.set(x,1,2);m.rotation.y=x*.1;
  if(mirror)m.scaling.x=-1;m.computeWorldMatrix(true);m.freezeWorldMatrix();shadow.addShadowCaster(m,false);return m;
 };
 const meshes=[box('wall',stone,1),box('door',wood,2),box('mirrored shutter',wood,3,true),box('awning',cloth,4),box('far wall',stone,60),box('far door',wood,61)];
 const list=shadow.getShadowMap()!.renderList!;
 const select=(source:AbstractMesh[]=list)=>shadow.getShadowMap()!.getCustomRenderList!(0,source,source.length);
 const frame=()=>scene.render();
 return {engine,scene,shadow,meshes,list,select,frame,stone,dispose:()=>{shadow.dispose();scene.dispose();engine.dispose();}};
}

describe('shadow-only merged casters (2-2)',()=>{
 it('draws one mesh per cell and face-culling state across different materials',()=>{
  const f=fixture(),batch=new ShadowOnlyBatches(f.scene,f.list,{cellSize:24,releaseCpuData:false});batch.bind(f.shadow);
  try{
   // wall+door+mirrored shutter share a cell and culling; the double-sided awning cannot join; the far pair is a second cell.
   expect(batch.stats.groups).toBe(2);expect(batch.stats.sources).toBe(5);
   f.frame();const selected=f.select()!;
   expect(selected).toHaveLength(3);expect(selected.filter(m=>m.metadata?.shadowMerge)).toHaveLength(2);expect(selected).toContain(f.meshes[3]);
   // Merged geometry sits in world space and bounds the members it replaces.
   const merged=selected.find(m=>m.metadata?.shadowMerge&&m.getBoundingInfo().boundingBox.minimumWorld.x<10)!;
   const box=merged.getBoundingInfo().boundingBox;
   for(const member of f.meshes.slice(0,3)){const b=member.getBoundingInfo().boundingBox;expect(box.minimumWorld.x).toBeLessThanOrEqual(b.minimumWorld.x+1e-5);expect(box.maximumWorld.x).toBeGreaterThanOrEqual(b.maximumWorld.x-1e-5);}
   expect(merged.layerMask).toBe(0);expect(merged.isPickable).toBe(false);
   // Winding agrees with the normals for every triangle, mirrored member included.
   const p=merged.getVerticesData('position')!,n=merged.getVerticesData('normal')!,idx=merged.getIndices()!;
   for(let t=0;t<idx.length;t+=3){
    const v=(i:number)=>new Vector3(p[idx[i]*3],p[idx[i]*3+1],p[idx[i]*3+2]);const face=Vector3.Cross(v(t+1).subtract(v(t)),v(t+2).subtract(v(t)));
    const normal=new Vector3(n[idx[t]*3],n[idx[t]*3+1],n[idx[t]*3+2]);
    // Babylon's left-handed default (clockwise front faces) gives a face cross opposite the stored normal.
    expect(Vector3.Dot(face,normal)).toBeLessThan(0);
   }
  }finally{batch.dispose();f.dispose();}
 });
 it('stores a compact group in 12 bytes per vertex with the same world triangles and normal-bias normals (3-8)',()=>{
  const world=(compact:boolean)=>{
   const f=fixture(),batch=new ShadowOnlyBatches(f.scene,f.list,{cellSize:24,releaseCpuData:false,compact});batch.bind(f.shadow);
   f.frame();const merged=f.select()!.filter(m=>m.metadata?.shadowMerge) as Mesh[];
   // World corners and the world normal the depth shader derives (inverse scale under non-uniform scaling).
   const out:{key:string;normal:Vector3}[]=[];
   for(const mesh of merged){
    const p=mesh.getVerticesData('position')!,n=mesh.getVerticesData('normal')!,idx=mesh.getIndices()!,m=mesh.computeWorldMatrix(true);
    const s=mesh.scaling,toWorld=(i:number)=>Vector3.TransformCoordinates(new Vector3(p[i*3],p[i*3+1],p[i*3+2]),m);
    const normal=(i:number)=>(mesh.nonUniformScaling?new Vector3(n[i*3]/s.x,n[i*3+1]/s.y,n[i*3+2]/s.z):new Vector3(n[i*3]*s.x,n[i*3+1]*s.y,n[i*3+2]*s.z)).normalize();
    for(let t=0;t<idx.length;t+=3){
     const [a,b,c]=[toWorld(idx[t]),toWorld(idx[t+1]),toWorld(idx[t+2])],face=Vector3.Cross(b.subtract(a),c.subtract(a));
     const nn=normal(idx[t]);
     out.push({key:[a,b,c].map(v=>[v.x,v.y,v.z].map(x=>(Math.round(x*500)/500+0).toFixed(3)).join(',')).join(' ')+' '+Math.sign(Vector3.Dot(face,nn)),normal:nn});
    }
   }
   const stats=batch.stats,meshes=merged.map(m=>({index:m.geometry?.getIndexBuffer()?.is32Bits,position:m.getVertexBuffer('position')!.type,normal:m.getVertexBuffer('normal')!.type,vertices:m.getTotalVertices(),indices:m.getTotalIndices()}));
   batch.dispose();f.dispose();return {triangles:out.sort((x,y)=>x.key<y.key?-1:x.key>y.key?1:0),stats,meshes};
  };
  const plain=world(false),compact=world(true);
  // Same corners (within 2 mm) and lit side; normal-bias directions within about 2°.
  expect(compact.triangles.map(t=>t.key)).toEqual(plain.triangles.map(t=>t.key));
  compact.triangles.forEach((t,i)=>expect(Vector3.Dot(t.normal,plain.triangles[i].normal)).toBeGreaterThan(.9994));
  expect(compact.meshes.map(m=>[m.index,m.position,m.normal])).toEqual(compact.meshes.map(()=>[false,VertexBuffer.SHORT,VertexBuffer.BYTE]));
  expect(compact.stats.bytes).toBe(compact.meshes.reduce((n,m)=>n+m.vertices*12+m.indices*2,0));
  expect(plain.stats.bytes).toBe(plain.meshes.reduce((n,m)=>n+m.vertices*24+m.indices*4,0));
 });
 for(const quickCheck of [false,true])it('keeps the native list when a member moves, hides, leaves the list or turns transparent'+(quickCheck?' (quick check, 3-6)':''),()=>{
  const f=fixture(),batch=new ShadowOnlyBatches(f.scene,f.list,{cellSize:24,quickCheck});batch.bind(f.shadow);
  try{
   const near=()=>{f.frame();return f.select()!.filter(m=>m.getBoundingInfo().boundingBox.minimumWorld.x<10);};
   expect(near()).toHaveLength(2);
   // The native list keeps the hidden door; the shadow map itself skips disabled meshes.
   f.meshes[1].setEnabled(false);expect(near().map(m=>m.name)).toEqual(['wall','door','mirrored shutter','awning']);f.meshes[1].setEnabled(true);
   expect(near()).toHaveLength(2);
   f.stone.alpha=.5;expect(near().map(m=>m.name)).toContain('wall');f.stone.alpha=1;expect(near()).toHaveLength(2);
   // A cascade that lists only part of a cell keeps its exact caster set.
   f.frame();expect(f.select(f.meshes.slice(0,2))!.map(m=>m.name)).toEqual(['wall','door']);
   // A member that moves sends its group back to the originals for good.
   f.meshes[0].unfreezeWorldMatrix();f.meshes[0].position.y+=.5;expect(near().map(m=>m.name)).toContain('wall');
   f.meshes[0].position.y-=.5;f.meshes[0].computeWorldMatrix(true);expect(near().map(m=>m.name)).toContain('wall');expect(batch.stats.dead).toBe(1);
  }finally{batch.dispose();f.dispose();}
 });
 it('leaves alpha, skinned-like, instanced and unfrozen casters native and unbinds cleanly',()=>{
  const f=fixture();
  try{
   const glass=new StandardMaterial('glass',f.scene);glass.alpha=.4;
   const pane=MeshBuilder.CreateBox('pane',{},f.scene);pane.material=glass;pane.freezeWorldMatrix();expect(shadowMergeable(pane)).toBe(false);
   const prop=MeshBuilder.CreateBox('prop',{},f.scene);prop.material=f.stone;expect(shadowMergeable(prop)).toBe(false);expect(shadowMergeable(prop,new Set([prop]))).toBe(true);
   prop.createInstance('prop copy');expect(shadowMergeable(prop,new Set([prop]))).toBe(false);
   const bolt=MeshBuilder.CreateBox('window trim',{},f.scene);bolt.material=f.stone;bolt.freezeWorldMatrix();expect(shadowMergeable(bolt)).toBe(false);
   // Large meshes keep their own bounds and draw.
   const heavy=new ShadowOnlyBatches(f.scene,f.list,{cellSize:24,maxMeshVertices:10});expect(heavy.stats.groups).toBe(0);heavy.dispose();
   const map=f.shadow.getShadowMap()!,before=map.getCustomRenderList;
   const batch=new ShadowOnlyBatches(f.scene,f.list,{cellSize:24});batch.bind(f.shadow);expect(map.getCustomRenderList).not.toBe(before);
   const merged=f.scene.meshes.filter(m=>m.metadata?.shadowMerge) as Mesh[];batch.dispose();
   expect(map.getCustomRenderList).toBe(before);expect(merged.every(m=>m.isDisposed())).toBe(true);expect(f.meshes.every(m=>!m.isDisposed())).toBe(true);
  }finally{f.dispose();}
 });
 for(const quickCheck of [false,true])it('merges still unfrozen props in their own groups and drops a group whose prop moves'+(quickCheck?' (quick check, 3-6)':''),()=>{
  const f=fixture(),batch0=f.scene;void batch0;
  const props=[0,1,2].map(i=>{const m=MeshBuilder.CreateBox('table leg '+i,{size:.3},f.scene);m.material=f.stone;m.position.set(1+i*.5,.2,4);m.computeWorldMatrix(true);f.shadow.addShadowCaster(m,false);return m;});
  const phone=MeshBuilder.CreateBox('phone',{size:.1},f.scene);phone.material=f.stone;phone.position.set(2,1,5);phone.computeWorldMatrix(true);f.shadow.addShadowCaster(phone,false);
  expect(new ShadowOnlyBatches(f.scene,f.list,{cellSize:24}).stats.sources).toBe(5);
  for(const m of f.scene.meshes.filter(m=>m.metadata?.shadowMerge))m.dispose();
  const batch=new ShadowOnlyBatches(f.scene,f.list,{cellSize:24,observeUnfrozen:true,quickCheck});batch.bind(f.shadow);
  try{
   // Declared-static and observed casters in the same cell stay in separate groups.
   expect(batch.stats.groups).toBe(3);expect(batch.stats.sources).toBe(9);
   f.frame();expect(f.select()!.filter(m=>m.metadata?.shadowMerge)).toHaveLength(3);
   phone.position.x+=.2;f.frame();
   const selected=f.select()!;expect(selected).toContain(phone);expect(selected).toContain(props[0]);expect(selected.filter(m=>m.metadata?.shadowMerge)).toHaveLength(2);
   expect(batch.stats.dead).toBe(1);
  }finally{batch.dispose();f.dispose();}
 });
 it('honours an earlier selector that emptied the pass',()=>{
  const f=fixture(),map=f.shadow.getShadowMap()!;map.getCustomRenderList=()=>[];
  const batch=new ShadowOnlyBatches(f.scene,f.list,{cellSize:24});batch.bind(f.shadow);
  try{f.frame();expect(f.select()).toEqual([]);}finally{batch.dispose();f.dispose();}
 });
 it('releases the CPU copy and returns to the originals after a lost context',()=>{
  const f=fixture(),batch=new ShadowOnlyBatches(f.scene,f.list,{cellSize:24});batch.bind(f.shadow);
  try{
   const merged=f.scene.meshes.find(m=>m.metadata?.shadowMerge)!;
   expect(merged.getVerticesData('position')).toBeNull();expect(merged.getTotalIndices()).toBeGreaterThan(0);
   f.frame();expect(f.select()).toHaveLength(3);
   f.engine.onContextLostObservable.notifyObservers(f.engine);f.frame();
   expect(f.select()).toBeNull();expect(batch.stats.enabled).toBe(false);
  }finally{batch.dispose();f.dispose();}
 });
});

describe('far cascade every other frame (2-4)',()=>{
 it('reuses a stale layer only while the far slice has barely shifted in it',()=>{
  const fresh=Matrix.Scaling(1/50,1/50,1),corners=[-1,1].flatMap(x=>[-1,1].map(y=>new Vector3(x*50,y*50,0)));
  // Corners on the fresh layer's own edge are normal and must not block reuse.
  expect(staleCascadeHolds(corners,fresh.clone(),fresh)).toBe(true);
  expect(staleCascadeHolds(corners,fresh.multiply(Matrix.Translation(.008,0,0)),fresh)).toBe(true);
  expect(staleCascadeHolds(corners,fresh.multiply(Matrix.Translation(.03,0,0)),fresh)).toBe(false);
  expect(staleCascadeHolds([],fresh,fresh)).toBe(false);
 });
 function fakeCascades(){
  const matrix=(s:number)=>Matrix.Scaling(s,s,1);
  const map={onBeforeBindObservable:new Observable<unknown>(),onBeforeRenderObservable:new Observable<number>(),onClearObservable:new Observable<unknown>(),
   onAfterUnbindObservable:new Observable<unknown>(),getCustomRenderList:null as null|((pass:number,list:AbstractMesh[],length:number)=>AbstractMesh[]|null)};
  const csm={_numCascades:2,_viewMatrices:[Matrix.Identity(),Matrix.Identity()],_projectionMatrices:[matrix(1/10),matrix(1/50)],_transformMatrices:[matrix(1/10),matrix(1/50)],
   _transformMatricesAsArray:new Float32Array(32),_frustumCornersWorldSpace:[[],[new Vector3(10,10,0),new Vector3(-10,-10,0)]],_cascadeMinExtents:[new Vector3(),new Vector3(-50,-50,0)],_cascadeMaxExtents:[new Vector3(),new Vector3(50,50,1)],
   getShadowMap:()=>map};
  csm._transformMatrices[1].copyToArray(csm._transformMatricesAsArray,16);
  // What Babylon recomputes before each bind: a slightly moved far cascade.
  const compute=(shift:number)=>{const m=Matrix.Scaling(1/50,1/50,1).multiply(Matrix.Translation(shift,0,0));csm._transformMatrices[1].copyFrom(m);m.copyToArray(csm._transformMatricesAsArray,16);};
  const frame=(shift:number)=>{
   compute(shift);map.onBeforeBindObservable.notifyObservers(map);
   const drawn:(AbstractMesh[]|null)[]=[];
   for(const layer of [0,1]){map.onBeforeRenderObservable.notifyObservers(layer);drawn.push(map.getCustomRenderList?.(layer,[],0)??null);}
   const lookup=csm._transformMatricesAsArray[16+12];
   map.onAfterUnbindObservable.notifyObservers(map);
   return {drawnFar:drawn[1],lookup};
  };
  return {csm,map,frame};
 }
 it('skips at most every other far draw, keeps its light matrix and redraws once the view leaves it',()=>{
  const f=fakeCascades(),cadence=alternateFarCascade(f.csm as unknown as CascadedShadowGenerator);
  const a=f.frame(0);expect(a.drawnFar).toBeNull();
  const b=f.frame(.01);expect(b.drawnFar).toEqual([]);expect(b.lookup).toBeCloseTo(a.lookup,6);
  const c=f.frame(.02);expect(c.drawnFar).toBeNull();expect(c.lookup).toBeCloseTo(.02,6);
  // A large move shifts the slice in the stale layer: draw even though the previous frame drew.
  const d=f.frame(.5);expect(d.drawnFar).toBeNull();
  expect(cadence.skipped).toBe(1);
  cadence.dispose();expect(f.map.getCustomRenderList).toBeNull();
 });
 it('skips the clear of the far layer only on a skipped frame',()=>{
  const f=fakeCascades();alternateFarCascade(f.csm as unknown as CascadedShadowGenerator);
  const clears:number[]=[];const record=()=>f.map.onClearObservable.add(()=>clears.push(1));
  const run=(shift:number)=>{f.csm._transformMatrices[1].copyFrom(Matrix.Scaling(1/50,1/50,1).multiply(Matrix.Translation(shift,0,0)));f.map.onBeforeBindObservable.notifyObservers(f.map);
   const observer=record();for(const layer of [0,1]){f.map.onBeforeRenderObservable.notifyObservers(layer);f.map.onClearObservable.notifyObservers(f.map);}f.map.onClearObservable.remove(observer);f.map.onAfterUnbindObservable.notifyObservers(f.map);
   const n=clears.length;clears.length=0;return n;};
  expect(run(0)).toBe(2);expect(run(.01)).toBe(1);expect(run(.02)).toBe(2);
 });
});
