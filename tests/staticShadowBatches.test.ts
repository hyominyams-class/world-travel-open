import {describe,it,expect,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {PointLight} from '@babylonjs/core/Lights/pointLight';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Ray} from '@babylonjs/core/Culling/ray';
import type {Effect} from '@babylonjs/core/Materials/effect';
import {GetSupportedSimultaneousLights} from '@babylonjs/core/Materials/materialHelper.functions';
import '@babylonjs/core/Meshes/instancedMesh';
import {StaticShadowBatches,type StaticBatchOptions} from '../src/life/StaticShadowBatches';

function fixture(options:StaticBatchOptions={}){
 const engine=new NullEngine(),scene=new Scene(engine),material=new StandardMaterial('fixed wall',scene),light=new DirectionalLight('sun',new Vector3(0,-1,1),scene),shadow=new ShadowGenerator(1024,light);
 const meshes=Array.from({length:4},(_,i)=>{const m=MeshBuilder.CreateBox('SG Shophouses '+i,{size:1},scene);m.material=material;m.position.set(i*3,1,0);m.rotation.y=i*.2;m.scaling.set(i===2?-1:1,1+i*.2,1);m.computeWorldMatrix(true);shadow.addShadowCaster(m,false);return m;});
 const original=shadow.getShadowMap()!.renderList!,batch=new StaticShadowBatches(scene,original,options);batch.bind(shadow);
 const select=()=>shadow.getShadowMap()!.getCustomRenderList!(0,original,original.length)!;
 return {scene,engine,shadow,meshes,material,batch,original,select,dispose:()=>{batch.dispose();shadow.dispose();scene.dispose();engine.dispose();}};
}
function activeCandidates(scene:Scene){
 scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
 try{const active=scene.getActiveMeshCandidates();return active.data.slice(0,active.length);}
 finally{scene.onAfterActiveMeshesEvaluationObservable.notifyObservers(scene);}
}
describe('static shadow-pass batches',()=>{
 it('does not install render hooks when the geometry budget rejects every group',()=>{
  const f=fixture();f.batch.dispose();const provider=f.scene.getActiveMeshCandidates;
  const batch=new StaticShadowBatches(f.scene,f.meshes,{cellSize:32,maxGeometryBytes:1});try{batch.bind(f.shadow);expect(batch.stats.groups).toBe(0);expect(f.scene.getActiveMeshCandidates).toBe(provider);expect(f.shadow.getShadowMap()!.getCustomRenderList).toBeNull();}finally{batch.dispose();f.dispose();}
 });
 it('partitions authored static scenery by spatial cells and restores explicit light membership',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),material=new StandardMaterial('facade',scene),sun=new DirectionalLight('sun',new Vector3(0,-1,1),scene),shadow=new ShadowGenerator(512,sun);
  const meshes=Array.from({length:8},(_,i)=>{const m=MeshBuilder.CreateBox('authored '+i,{},scene);m.material=material;m.position.set((i<4?3:75)+(i%4),2,3);m.computeWorldMatrix(true);shadow.addShadowCaster(m,false);return m;});
  sun.includedOnlyMeshes=[...meshes];const before=[...sun.includedOnlyMeshes],batch=new StaticShadowBatches(scene,meshes,{staticMeshes:new Set(meshes),cellSize:32});batch.bind(shadow);
  try{
   expect(batch.stats.groups).toBe(2);expect(batch.stats.sources).toBe(8);expect(sun.includedOnlyMeshes).toHaveLength(10);
   const map=shadow.getShadowMap()!,selected=map.getCustomRenderList!(0,meshes,meshes.length)!;expect(selected).toHaveLength(2);
   expect(selected.every(m=>m.lightSources.includes(sun))).toBe(true);
   // A cascade containing only part of a cell must retain its exact caster set.
   expect(map.getCustomRenderList!(0,meshes.slice(0,2),2)!.map(m=>m.uniqueId)).toEqual(meshes.slice(0,2).map(m=>m.uniqueId));
   batch.enabled=false;expect(map.getCustomRenderList!(0,meshes,meshes.length)).toBeNull();
   batch.dispose();expect([...sun.includedOnlyMeshes]).toEqual(before);expect(meshes.every(m=>!m.isDisposed())).toBe(true);
  }finally{batch.dispose();scene.dispose();engine.dispose();}
 });
 it('invalidates cached immutable-source checks on the next render frame',()=>{
  const f=fixture();try{
   f.scene.onBeforeRenderObservable.notifyObservers(f.scene);expect(f.select()).toHaveLength(1);f.scene.onAfterRenderObservable.notifyObservers(f.scene);
   f.meshes[0].position.x+=2;f.meshes[0].computeWorldMatrix(true);f.scene.onBeforeRenderObservable.notifyObservers(f.scene);expect(f.select().map(m=>m.uniqueId)).toEqual(f.original.map(m=>m.uniqueId));f.scene.onAfterRenderObservable.notifyObservers(f.scene);
  }finally{f.dispose();}
 });
 it('gives the same answers with the quick check (3-6) as with the full check',()=>{
  const changes:Record<string,(f:ReturnType<typeof fixture>)=>void>={
   none:()=>{},
   move:f=>{f.meshes[1].position.y+=.5;},
   moveBack:f=>{const y=f.meshes[1].position.y;f.meshes[1].position.y=y+.5;f.meshes[1].computeWorldMatrix(true);f.meshes[1].position.y=y;},
   hide:f=>{f.meshes[2].isVisible=false;},
   fade:f=>{f.meshes[2].visibility=.5;},
   disable:f=>{f.meshes[3].setEnabled(false);},
   vertexAlpha:f=>{f.meshes[0].hasVertexAlpha=true;},
   materialAlpha:f=>{f.material.alpha=.5;},
   materialSwap:f=>{f.meshes[0].material=new StandardMaterial('other',f.scene);},
   wireframe:f=>{f.material.wireframe=true;},
   positions:f=>{f.meshes[0].setVerticesData('position',f.meshes[0].getVerticesData('position')!,true);},
   instance:f=>{f.meshes[1].createInstance('copy');},
  };
  const answer=(quickCheck:boolean,change:(f:ReturnType<typeof fixture>)=>void)=>{
   const f=fixture({quickCheck});try{
    f.scene.onBeforeRenderObservable.notifyObservers(f.scene);const first=f.select().length;f.scene.onAfterRenderObservable.notifyObservers(f.scene);
    // A new frame: Babylon recomputes a moved mesh's world matrix once per render id.
    change(f);f.scene.incrementRenderId();
    f.scene.onBeforeRenderObservable.notifyObservers(f.scene);const after=f.select().length;f.scene.onAfterRenderObservable.notifyObservers(f.scene);
    return [first,after];
   }finally{f.dispose();}
  };
  const expected:Record<string,number>={none:1,move:4,moveBack:1,hide:4,fade:4,disable:4,vertexAlpha:4,materialAlpha:4,materialSwap:4,wireframe:4,positions:4,instance:4};
  for(const [name,change] of Object.entries(changes)){
   const full=answer(false,change),quick=answer(true,change);
   expect(quick,name).toEqual(full);expect(quick,name).toEqual([1,expected[name]]);
  }
 });
 it('only reads the supplied caster prefix and replaces complete groups in their draw order',()=>{
  const f=fixture();try{
   const copy=f.select()[0],extra=MeshBuilder.CreateBox('Independent caster',{},f.scene);
   const selector=f.shadow.getShadowMap()!.getCustomRenderList!;
   const list=[f.meshes[0],extra,extra,...f.meshes.slice(1)];
   expect(selector(0,list,3)).toEqual([f.meshes[0],extra]);
   expect(selector(0,list,list.length)).toEqual([copy,extra]);
   expect(f.original.map(mesh=>mesh.uniqueId)).toEqual(f.meshes.map(mesh=>mesh.uniqueId));
  }finally{f.dispose();}
 });
 it('falls back when topology changes without changing the vertex/index counts',()=>{
  const f=fixture();try{expect(f.select()).toHaveLength(1);const indices=Array.from(f.meshes[0].getIndices()!);[indices[0],indices[1]]=[indices[1],indices[0]];f.meshes[0].setIndices(indices);expect(f.select().map(m=>m.uniqueId)).toEqual(f.original.map(m=>m.uniqueId));}finally{f.dispose();}
 });
 it('retains native shadow rendering after a source winding or render-group change',()=>{
  for(const change of ['side','group']){const f=fixture();try{expect(f.select()).toHaveLength(1);if(change==='side')f.meshes[0].sideOrientation=1-f.meshes[0].sideOrientation;else f.meshes[0].renderingGroupId=1;expect(f.select().map(m=>m.uniqueId)).toEqual(f.original.map(m=>m.uniqueId));}finally{f.dispose();}}
 });
 it('retains visible/query source objects and the exact logical caster list',()=>{
  const f=fixture();try{const selected=f.select();expect(selected).toHaveLength(1);expect(selected[0].layerMask).toBe(0);expect(f.shadow.getShadowMap()!.renderList).toBe(f.original);expect(f.original.map(m=>m.uniqueId)).toEqual(f.meshes.map(m=>m.uniqueId));expect(f.meshes.every(m=>m.isEnabled()&&m.isVisible)).toBe(true);expect(selected[0].getTotalIndices()).toBe(f.meshes.reduce((n,m)=>n+m.getTotalIndices(),0));}finally{f.dispose();}
 });
 it('batches only active rendering while retaining original visibility, layers and source queries',()=>{
  const f=fixture();try{
   const layers=f.meshes.map(m=>m.layerMask);expect(f.scene.getActiveMeshCandidates().data).toContain(f.meshes[0]);
   f.scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(f.scene);const selected=f.scene.getActiveMeshCandidates();
   expect(selected.data.slice(0,selected.length).filter(m=>f.meshes.includes(m as typeof f.meshes[number]))).toHaveLength(0);
   expect(f.meshes.map(m=>m.layerMask)).toEqual(layers);expect(f.meshes.every(m=>m.isVisible&&m.isEnabled())).toBe(true);
   f.scene.onAfterActiveMeshesEvaluationObservable.notifyObservers(f.scene);expect(f.scene.getActiveMeshCandidates().data).toContain(f.meshes[0]);
  }finally{f.dispose();}
 });
 it('preserves a subset of native shadow casters in a visible group',()=>{
  const f=fixture();try{
   f.shadow.removeShadowCaster(f.meshes[3],false);
   f.scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(f.scene);
   const active=f.scene.getActiveMeshCandidates();
   expect(active.data.slice(0,active.length).filter(mesh=>mesh.name.startsWith('Static shadow batch '))).toHaveLength(1);
   f.scene.onAfterActiveMeshesEvaluationObservable.notifyObservers(f.scene);
   expect(f.select()).toEqual(f.meshes.slice(0,3));
   expect(Array.from(f.shadow.getShadowMap()!.renderList!)).toEqual(f.meshes.slice(0,3));
  }finally{f.dispose();}
 });
 it('returns original render candidates when a source moves or per-mesh lighting flags differ',()=>{
  const f=fixture();try{
   f.scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(f.scene);f.meshes[0].position.x+=1;f.meshes[0].computeWorldMatrix(true);
   expect(f.scene.getActiveMeshCandidates().data).toEqual(expect.arrayContaining(f.meshes));
   f.meshes[0].position.x-=1;f.meshes[0].computeWorldMatrix(true);f.meshes[1].receiveShadows=!f.meshes[0].receiveShadows;
   expect(f.scene.getActiveMeshCandidates().data).toEqual(expect.arrayContaining(f.meshes));f.scene.onAfterActiveMeshesEvaluationObservable.notifyObservers(f.scene);
  }finally{f.dispose();}
 });
 it('preserves transformed source triangles including mirrored world scale',()=>{
  const f=fixture();try{const merged=f.select()[0];for(let x=-1;x<=11;x+=.2){const ray=new Ray(new Vector3(x,6,0),Vector3.Down(),12),hits=f.meshes.map(m=>ray.intersectsMesh(m,false)).filter(h=>h.hit),actual=ray.intersectsMesh(merged,false);expect(actual.hit).toBe(!!hits.length);if(hits.length)expect(actual.distance).toBeCloseTo(Math.min(...hits.map(h=>h.distance)),4);}}finally{f.dispose();}
 });
 it('falls back for moved, hidden, removed or newly transparent members',()=>{
  const f=fixture();try{
   f.meshes[0].position.x+=1;f.meshes[0].computeWorldMatrix(true);expect(f.select().map(m=>m.uniqueId)).toEqual(f.original.map(m=>m.uniqueId));
   f.meshes[0].position.x-=1;f.meshes[0].computeWorldMatrix(true);expect(f.select()).toHaveLength(1);
   f.meshes[1].setEnabled(false);expect(f.select().map(m=>m.uniqueId)).toEqual(f.original.map(m=>m.uniqueId));f.meshes[1].setEnabled(true);
   const removed=f.original.pop()!;expect(f.select().map(m=>m.uniqueId)).toEqual(f.original.map(m=>m.uniqueId));f.original.push(removed);
   f.material.alpha=.4;expect(f.select().map(m=>m.uniqueId)).toEqual(f.original.map(m=>m.uniqueId));
  }finally{f.dispose();}
 });
 it('restores callbacks across preset replacement and frees only copied geometry',()=>{
  const f=fixture();try{const copy=f.select()[0];f.batch.unbind();expect(f.shadow.getShadowMap()!.getCustomRenderList).toBeNull();f.batch.bind(f.shadow);expect(f.select()).toEqual([copy]);f.batch.dispose();expect(copy.isDisposed()).toBe(true);expect(f.meshes.every(m=>!m.isDisposed()&&!!m.geometry)).toBe(true);expect(f.scene.materials).toContain(f.material);}finally{f.dispose();}
 });
 it('stands in for a source listing the same lights in another order only with lightSet (3-9) and within the light limit',()=>{
  const run=(options:StaticBatchOptions,limit?:number,engineLimit?:number)=>{
   const f=fixture(options),copy=f.select()[0],sub=copy.subMeshes[0],readiness=vi.spyOn(f.material,'isReadyForSubMesh').mockReturnValue(true);try{
    // NullEngine has no GPU shader compilation: stub material readiness and install the
    // matching effect through the real SubMesh.setEffect API.
    sub.setEffect({defines:'#define LIGHT0\n#define LIGHT1\n'} as Effect);
    new PointLight('lamp',new Vector3(0,3,0),f.scene);if(limit)f.material.maxSimultaneousLights=limit;
    if(engineLimit!==undefined){f.engine.getCaps().maxUniformBuffersPerShaderStage=engineLimit;expect(GetSupportedSimultaneousLights(f.scene,f.material.maxSimultaneousLights)).toBe(1);}
    f.meshes[0].lightSources.reverse();
    expect(f.meshes[0].lightSources.map(l=>l.name)).toEqual(['lamp','sun']);expect(f.meshes[1].lightSources.map(l=>l.name)).toEqual(['sun','lamp']);
    f.scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(f.scene);const active=f.scene.getActiveMeshCandidates(),names=active.data.slice(0,active.length).map(m=>m.name);
    f.scene.onAfterActiveMeshesEvaluationObservable.notifyObservers(f.scene);return !f.meshes.some(m=>names.includes(m.name));
   }finally{sub.setEffect(null);readiness.mockRestore();f.dispose();}
  };
  expect(run({})).toBe(false);expect(run({lightSet:true})).toBe(true);expect(run({lightSet:true},1)).toBe(false);expect(run({lightSet:true},undefined,5)).toBe(false);
 });
 it('keeps originals until a permuted batch refreshes its own shader and reports ready',()=>{
  const f=fixture({lightSet:true}),copy=f.select()[0],sub=copy.subMeshes[0];let ready=false;
  const defines='#define LIGHT0\n#define LIGHT1\n#define LIGHT2\n';
  // NullEngine does not compile GPU shaders: stub material readiness and replace the
  // pending/stale effect through the real SubMesh.setEffect API when compilation completes.
  const readiness=vi.spyOn(f.material,'isReadyForSubMesh').mockImplementation(()=>{
   if(ready)sub.setEffect({defines,isReady:()=>true} as Effect,defines);
   return ready;
  });try{
   new PointLight('lamp',new Vector3(0,3,0),f.scene);new PointLight('lamp 2',new Vector3(1,3,0),f.scene);for(const mesh of f.meshes)mesh.lightSources.reverse();
   const originals=()=>expect(activeCandidates(f.scene).filter(mesh=>f.meshes.includes(mesh as typeof f.meshes[number]))).toEqual(f.meshes);
   expect(sub.effect).toBeNull();originals();expect(copy.layerMask).toBe(0);expect(readiness).toHaveBeenCalledExactlyOnceWith(copy,sub,false);
   sub.setEffect({defines,isReady:()=>false} as Effect,defines);originals();expect(copy.layerMask).toBe(0);expect(readiness).toHaveBeenCalledTimes(2);
   // An old ready effect may remain while the replacement compiles; the readiness result still wins.
   sub.setEffect({defines:'#define LIGHT0\n',isReady:()=>true} as Effect,defines);originals();expect(readiness).toHaveBeenCalledTimes(3);
   ready=true;expect(activeCandidates(f.scene)).toEqual([copy]);expect(copy.layerMask).toBe(f.meshes[0].layerMask);expect(readiness).toHaveBeenCalledTimes(4);expect(readiness).toHaveBeenLastCalledWith(copy,sub,false);
  }finally{sub.setEffect(null);readiness.mockRestore();f.dispose();}
 });
 it('rejects ready permuted batches with missing effects or fallback-reduced light defines',()=>{
  const f=fixture({lightSet:true}),copy=f.select()[0],sub=copy.subMeshes[0],readiness=vi.spyOn(f.material,'isReadyForSubMesh').mockReturnValue(true);try{
   new PointLight('lamp',new Vector3(0,3,0),f.scene);new PointLight('lamp 2',new Vector3(1,3,0),f.scene);for(const mesh of f.meshes)mesh.lightSources.reverse();
   const originals=()=>{expect(activeCandidates(f.scene).filter(mesh=>f.meshes.includes(mesh as typeof f.meshes[number]))).toEqual(f.meshes);expect(copy.layerMask).toBe(0);};
   originals();
   // Stub only shader readiness/defines; the real setter retains unreduced wrapper defines
   // so the compatibility check must read the effect's final fallback-reduced defines.
   const effect={defines:'#define LIGHT0\n#define LIGHT1\n#define LIGHT20\n',isReady:()=>true};
   sub.setEffect(effect as Effect,'#define LIGHT0\n#define LIGHT1\n#define LIGHT2\n');originals();
   effect.defines+='// #define LIGHT2\n';originals();
   effect.defines+='#define LIGHT2\n';expect(activeCandidates(f.scene)).toEqual([copy]);
   effect.defines='#define LIGHT0\n#define LIGHT1\n';originals();expect(readiness).toHaveBeenCalledTimes(5);
  }finally{sub.setEffect(null);readiness.mockRestore();f.dispose();}
 });
 it('never calls batch material readiness for ordered light lists',()=>{
  const f=fixture({lightSet:true}),copy=f.select()[0],readiness=vi.spyOn(f.material,'isReadyForSubMesh').mockReturnValue(false);try{
   new PointLight('lamp',new Vector3(0,3,0),f.scene);new PointLight('lamp 2',new Vector3(1,3,0),f.scene);
   expect(activeCandidates(f.scene)).toEqual([copy]);expect(readiness).not.toHaveBeenCalled();
  }finally{readiness.mockRestore();f.dispose();}
 });
 it('groups sources left by the per-cell pass in wider cells within their own budget (3-9)',()=>{
  const build=(wide?:StaticBatchOptions['wide'])=>{
   const engine=new NullEngine(),scene=new Scene(engine),material=new StandardMaterial('tower glass',scene);new DirectionalLight('sun',new Vector3(0,-1,1),scene);
   // Four boxes share one 32 m cell; four more sit two by two in cells 200 m apart.
   const at=[[1,1],[2,1],[3,1],[4,1],[210,1],[212,1],[410,1],[412,1]];
   const meshes=at.map(([x,z],i)=>{const m=MeshBuilder.CreateBox('tower '+i,{},scene);m.material=material;m.position.set(x,2,z);m.computeWorldMatrix(true);return m;});
   const batch=new StaticShadowBatches(scene,meshes,{staticMeshes:new Set(meshes),cellSize:32,wide});
   const stats=batch.stats,covered=meshes.map(m=>batch.covers(m));batch.dispose();scene.dispose();engine.dispose();return {stats,covered};
  };
  const narrow=build();expect(narrow.stats.groups).toBe(1);expect(narrow.covered).toEqual([true,true,true,true,false,false,false,false]);
  const wide=build({cellSize:1024,maxGeometryBytes:1024*1024});expect(wide.stats.groups).toBe(2);expect(wide.stats.sources).toBe(8);expect(wide.covered.every(Boolean)).toBe(true);
  const tight=build({cellSize:1024,maxGeometryBytes:1});expect(tight.stats.groups).toBe(1);expect(tight.covered.slice(4).some(Boolean)).toBe(false);
 });
 it('leaves fine details outside the wide pass while retaining narrow-pass coverage',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),material=new StandardMaterial('trim metal',scene);
  const meshes=[1,2,3,4,210,212,410,412].map((x,i)=>{const m=MeshBuilder.CreateBox('window trim '+i,{},scene);m.material=material;m.position.set(x,2,1);m.freezeWorldMatrix();return m;});
  const batch=new StaticShadowBatches(scene,meshes,{cellSize:32,wide:{cellSize:1024,maxGeometryBytes:1024*1024}});try{expect(batch.stats.groups).toBe(1);expect(meshes.map(m=>batch.covers(m))).toEqual([true,true,true,true,false,false,false,false]);}finally{batch.dispose();scene.dispose();engine.dispose();}
 });
});
