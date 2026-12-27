import {describe,it,expect,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {PointLight} from '@babylonjs/core/Lights/pointLight';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {Effect} from '@babylonjs/core/Materials/effect';
import {StaticShadowBatches,type StaticBatchOptions} from '../src/life/StaticShadowBatches';

function fixture(providerLite:boolean,options:StaticBatchOptions={}){
 const engine=new NullEngine(),scene=new Scene(engine),material=new StandardMaterial('wall',scene),other=new StandardMaterial('other',scene);
 const sun=new DirectionalLight('sun',new Vector3(0,-1,1),scene),lamp=new PointLight('lamp',new Vector3(0,3,0),scene),shadow=new ShadowGenerator(512,sun);
 const meshes=Array.from({length:12},(_,i)=>{
  const mesh=MeshBuilder.CreateBox('SG Shophouses '+i,{},scene);mesh.material=material;mesh.position.set(Math.floor(i/4)*64+(i%4)*3,1,0);mesh.computeWorldMatrix(true);
  if(i%2===0)mesh.freezeWorldMatrix();shadow.addShadowCaster(mesh,false);return mesh;
 });
 const positions=meshes.map(m=>m.position.clone()),geometries=meshes.map(m=>m.geometry!),alternates=geometries.map((g,i)=>g.copy('alternate '+i)),masks=meshes.map(m=>m.layerMask);
 const extras:AbstractMesh[]=[MeshBuilder.CreateBox('independent',{},scene)],original=shadow.getShadowMap()!.renderList!;
 const nativeProvider=scene.getActiveMeshCandidates;let override:{data:AbstractMesh[];length:number}|undefined;
 const native=()=>override??nativeProvider.call(scene);scene.getActiveMeshCandidates=native;
 const batch=new StaticShadowBatches(scene,meshes,{cellSize:32,quickCheck:true,lightSet:true,...options,providerLite});batch.bind(shadow);
 const select=(list:AbstractMesh[]=original,length=list.length,pass=0)=>shadow.getShadowMap()!.getCustomRenderList!(pass,list,length)!;
 const copies=[...select()];
 const ready=vi.spyOn(material,'isReadyForSubMesh').mockReturnValue(true);
 for(const copy of copies)copy.subMeshes[0].setEffect({defines:'#define LIGHT0\n#define LIGHT1\n',isReady:()=>true} as Effect);
 const move=(i:number,offset:number)=>{
  const mesh=meshes[i];if(mesh.isDisposed())return;
  if(mesh.isWorldMatrixFrozen)mesh.unfreezeWorldMatrix();mesh.position.copyFrom(positions[i]);mesh.position.x+=offset;mesh.computeWorldMatrix(true);if(i%2===0)mesh.freezeWorldMatrix();
 };
 const reset=()=>{
  batch.enabled=true;scene.customLODSelector=undefined;
  meshes.forEach((mesh,i)=>{if(mesh.isDisposed())return;mesh.setEnabled(true);mesh.layerMask=masks[i];mesh.material=material;geometries[i].applyToMesh(mesh);move(i,0);mesh.lightSources.splice(0,mesh.lightSources.length,sun,lamp);});
 };
 return {engine,scene,material,other,sun,lamp,shadow,meshes,copies,extras,original,batch,select,native,move,reset,positions,geometries,alternates,masks,ready,
  override:(data?:AbstractMesh[],length=data?.length)=>override=data?{data,length:length!}:undefined,
  dispose:()=>{ready.mockRestore();for(const copy of copies)if(!copy.isDisposed())copy.subMeshes[0].setEffect(null);batch.dispose();scene.dispose();engine.dispose();}};
}
type Fixture=ReturnType<typeof fixture>;
function active(f:Fixture){
 f.scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(f.scene);
 try{const output=f.scene.getActiveMeshCandidates();return output.data.slice(0,output.length);}
 finally{f.scene.onAfterActiveMeshesEvaluationObservable.notifyObservers(f.scene);}
}
function twins(options:StaticBatchOptions={}){
 const baseline=fixture(false,options),lite=fixture(true,options),pairs=new Map<AbstractMesh,AbstractMesh>();
 [...baseline.meshes,...baseline.copies,...baseline.extras].forEach((mesh,i)=>pairs.set(mesh,[...lite.meshes,...lite.copies,...lite.extras][i]));
 const equal=(expected:readonly AbstractMesh[]|null,actual:readonly AbstractMesh[]|null,context:string)=>{
  if(!expected||!actual){expect(actual,context).toBe(expected);return;}
  expect(actual,context).toHaveLength(expected.length);expect(expected.every((mesh,i)=>actual[i]===pairs.get(mesh)),context+' identity/order').toBe(true);
 };
 return {baseline,lite,pairs,equal,dispose:()=>{baseline.dispose();lite.dispose();}};
}

describe('static batch providerLite (3-10)',()=>{
 for(const quickCheck of [false,true])for(const lightSet of [false,true])it('matches identity and order over 420 seeded mutations, quick='+quickCheck+', lightSet='+lightSet,()=>{
  const t=twins({quickCheck,lightSet}),a=t.baseline,b=t.lite;let seed=0x31a09,added=0;const exercised=new Set<number>();
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  try{
   expect(a.copies).toHaveLength(3);expect(b.copies).toHaveLength(3);
   for(let step=0;step<420;step++){
    if(step%12===0){a.reset();b.reset();}
    // Re-enable these gates so the other mutations always reach the selector checks.
    for(const f of [a,b]){f.batch.enabled=true;f.scene.customLODSelector=undefined;}
    const index=random()%12,action=step<14?step:random()%14;exercised.add(action);
    if(action===8){
     const extraA=MeshBuilder.CreateBox('added '+added,{},a.scene),extraB=MeshBuilder.CreateBox('added '+added++,{},b.scene);
     a.extras.push(extraA);b.extras.push(extraB);t.pairs.set(extraA,extraB);
    }
    for(const f of [a,b]){
     const mesh=f.meshes[index];
     if(!mesh.isDisposed())switch(action){
      case 0:mesh.setEnabled(!mesh.isEnabled());break;
      case 1:mesh.layerMask=mesh.layerMask===f.masks[index]?1:f.masks[index];break;
      case 2:mesh.material=mesh.material===f.material?f.other:f.material;break;
      case 3:f.move(index,mesh.position.x===f.positions[index].x?2:0);break;
      case 4:(mesh.geometry===f.geometries[index]?f.alternates[index]:f.geometries[index]).applyToMesh(mesh);break;
      case 5:if(step>=360)mesh.dispose(false,false);else mesh.setEnabled(true);break;
      case 6:mesh.lightSources.reverse();break;
      case 7:f.scene.customLODSelector=source=>source;break;
      case 9:f.batch.enabled=false;break;
      case 10:mesh.material=f.material;mesh.setEnabled(true);mesh.layerMask=f.masks[index];f.move(index,0);f.geometries[index].applyToMesh(mesh);break;
      case 11:f.scene.customLODSelector=source=>source;f.scene.customLODSelector=undefined;break;
      case 12:mesh.setEnabled(false);mesh.setEnabled(true);break;
      case 13:f.move(index,1);f.move(index,0);break;
     }
     f.scene.incrementRenderId();
    }
    // Shuffle both lists identically, inject member/non-member duplicates and clip some prefixes.
    const ids=Array.from({length:12+a.extras.length},(_,i)=>i);
    for(let i=ids.length-1;i>0;i--){const j=random()%(i+1);[ids[i],ids[j]]=[ids[j],ids[i]];}
    for(let i=0;i<5;i++)ids.splice(random()%(ids.length+1),0,random()%(12+a.extras.length));
    const list=(f:Fixture)=>ids.map(i=>i<12?f.meshes[i]:f.extras[i-12]);
    const sourceA=list(a),sourceB=list(b),length=step%3===0?random()%(ids.length+1):ids.length;
    // The provider also accepts a native candidate prefix, including repeated meshes.
    if(step%4===0){a.override(sourceA,length);b.override(sourceB,length);}else{a.override();b.override();}
    t.equal(a.native().data.slice(0,a.native().length),b.native().data.slice(0,b.native().length),'native '+step);
    expect(a.scene.getActiveMeshCandidates()).toBe(a.native());expect(b.scene.getActiveMeshCandidates()).toBe(b.native());
    for(const f of [a,b])f.scene.onBeforeRenderObservable.notifyObservers(f.scene);
    t.equal(active(a),active(b),'provider '+step);
    t.equal(a.select(sourceA,length,step%4),b.select(sourceB,length,step%4),'shadow '+step);
    // Membership is list-local even when unchanged(group) is already cached for this frame.
    t.equal(a.select(a.meshes),b.select(b.meshes),'complete shadow '+step);
    t.equal(a.select(a.meshes.slice(1)),b.select(b.meshes.slice(1)),'missing member '+step);
    t.equal(active(a),active(b),'provider after shadow '+step);
    for(const f of [a,b])f.scene.onAfterRenderObservable.notifyObservers(f.scene);
    t.equal(a.select(sourceA,length),b.select(sourceB,length),'outside frame '+step);
   }
   expect(exercised.size).toBe(14);
   expect(a.meshes.some(mesh=>mesh.isDisposed())).toBe(true);expect(b.meshes.some(mesh=>mesh.isDisposed())).toBe(true);
  }finally{t.dispose();}
 },30000);
 it('emits a usable batch at its first member and counts only distinct members inside the prefix',()=>{
  const t=twins();try{
   for(const f of [t.baseline,t.lite]){
    const [a,b,c,d]=f.meshes,extra=f.extras[0],list=[c,extra,c,b,extra,d,a];
    expect(f.select(list)).toEqual([f.copies[0],extra]);
    // a exists later in the same array, but is absent from this evaluation.
    expect(f.select(list,6)).toEqual([c,extra,b,d]);
    expect(f.select([a,a,a,a])).toEqual([a]);
    f.batch.enabled=false;expect(f.shadow.getShadowMap()!.getCustomRenderList!(0,list,list.length)).toBeNull();
   }
  }finally{t.dispose();}
 });
 it('honors previous selectors and slice prefix semantics without copying candidates',()=>{
  const t=twins();try{
   for(const length of [-Infinity,-3,-.5,0,2.8,Infinity,NaN])t.equal([...t.baseline.select(t.baseline.meshes,length)],t.lite.select(t.lite.meshes,length),'prefix '+length);
   for(const f of [t.baseline,t.lite]){
    f.batch.unbind();const map=f.shadow.getShadowMap()!,prior=[f.meshes[3],f.extras[0],...f.meshes.slice(0,3),f.meshes[3]];
    map.getCustomRenderList=()=>prior;f.batch.bind(f.shadow);
    expect(f.select([],0)).toEqual([f.copies[0],f.extras[0]]);
    f.batch.enabled=false;expect(f.select([],0)).toBe(prior);f.batch.enabled=true;
    f.override([...f.meshes,f.extras[0]],4);
    const slice=vi.spyOn(f.native().data,'slice').mockImplementation(()=>{throw new Error('native candidate copy');});
    if(f===t.lite)expect(active(f)).toEqual([f.copies[0]]);
    slice.mockRestore();
   }
  }finally{t.dispose();}
 });
 it('reuses output buffers while keeping provider and shadow-map bindings independent',()=>{
  const f=fixture(true);try{
   f.scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(f.scene);
   const provider=f.scene.getActiveMeshCandidates(),providerCopy=provider.data.slice(),selected=f.select(),shadowCopy=selected.slice();
   expect(provider.data).not.toBe(selected);
   for(let i=0;i<100;i++){expect(f.scene.getActiveMeshCandidates()).toBe(provider);expect(f.select()).toBe(selected);}
   expect(provider.data).toEqual(providerCopy);expect(selected).toEqual(shadowCopy);
   f.select(f.meshes.slice(1));expect(provider.data).toEqual(providerCopy);
   const retained=selected.slice(),secondLight=new DirectionalLight('second sun',new Vector3(0,-1,0),f.scene),second=new ShadowGenerator(512,secondLight);
   f.batch.bind(second);expect(f.shadow.getShadowMap()!.getCustomRenderList).toBeNull();
   const secondOutput=second.getShadowMap()!.getCustomRenderList!(0,f.meshes,f.meshes.length)!;
   expect(secondOutput).not.toBe(selected);expect(secondOutput).not.toBe(provider.data);expect(selected).toEqual(retained);
   f.batch.bind(f.shadow);expect(f.select()).not.toBe(secondOutput);expect(f.select()).not.toBe(selected);
   f.scene.onAfterActiveMeshesEvaluationObservable.notifyObservers(f.scene);expect(f.scene.getActiveMeshCandidates()).toBe(f.native());second.dispose();
  }finally{f.dispose();}
 });
 it('refreshes cached light membership and preserves shader readiness, fallback and mutable light limits',()=>{
  const t=twins();try{
   const compare=(context:string,batched:boolean)=>{
    t.equal(active(t.baseline),active(t.lite),context);
    for(const f of [t.baseline,t.lite])expect(active(f).filter(mesh=>f.meshes.includes(mesh as typeof f.meshes[number])),context).toHaveLength(batched?0:12);
   };
   for(const f of [t.baseline,t.lite])for(const mesh of f.meshes)mesh.lightSources.reverse();compare('permuted',true);
   for(const f of [t.baseline,t.lite]){
    f.lamp.setEnabled(false);
    const replacement=new PointLight('replacement',new Vector3(2,3,0),f.scene);
    for(const mesh of f.meshes)mesh.lightSources.splice(0,mesh.lightSources.length,replacement,f.sun);
    for(const mesh of f.copies)mesh.lightSources.splice(0,mesh.lightSources.length,f.sun,replacement);
   }
   compare('new membership, same count',true);
   for(const f of [t.baseline,t.lite])f.ready.mockReturnValue(false);compare('pending shader',false);
   for(const f of [t.baseline,t.lite]){
    f.ready.mockReturnValue(true);for(const copy of f.copies)copy.subMeshes[0].setEffect({defines:'#define LIGHT0\n',isReady:()=>true} as Effect);
   }
   compare('fallback removed a light',false);
   for(const f of [t.baseline,t.lite])for(const copy of f.copies)copy.subMeshes[0].setEffect({defines:'#define LIGHT0\n#define LIGHT1\n',isReady:()=>true} as Effect);
   compare('ready again',true);
   for(const f of [t.baseline,t.lite])f.material.maxSimultaneousLights=1;compare('material limit',false);
   for(const f of [t.baseline,t.lite]){f.material.maxSimultaneousLights=4;f.engine.getCaps().maxUniformBuffersPerShaderStage=5;}
   compare('engine limit',false);
   for(const f of [t.baseline,t.lite])f.engine.getCaps().maxUniformBuffersPerShaderStage=32;compare('limit restored',true);
   for(const f of [t.baseline,t.lite])f.material.maxSimultaneousLights=NaN;compare('non-finite limit',false);
  }finally{t.dispose();}
 });
 it('keeps frozen dirty recomputation, geometry readiness, counts and buffer overrides equivalent',()=>{
  const t=twins();try{
   const compare=(context:string)=>{t.equal(active(t.baseline),active(t.lite),context);t.equal([...t.baseline.select()],t.lite.select(),context+' shadow');};
   compare('initial');
   for(const f of [t.baseline,t.lite]){f.meshes[0].position.x+=3;f.meshes[0].markAsDirty('position');}
   compare('frozen dirty');
   for(const f of [t.baseline,t.lite])f.reset();compare('restored');
   for(const f of [t.baseline,t.lite])f.geometries[0].delayLoadState=2;compare('geometry not ready');
   for(const f of [t.baseline,t.lite])f.geometries[0].delayLoadState=0;compare('geometry ready');
   for(const f of [t.baseline,t.lite]){
    const geometry=f.geometries[0] as unknown as {_totalIndices?:number};geometry._totalIndices=f.meshes[0].getTotalIndices()+1;
   }
   compare('index count override');
   for(const f of [t.baseline,t.lite]){
    delete (f.geometries[0] as unknown as {_totalIndices?:number})._totalIndices;
    const mesh=f.meshes[0] as unknown as {_userInstancedBuffersStorage?:{vertexBuffers:Record<string,unknown>}};
    mesh._userInstancedBuffersStorage={vertexBuffers:{position:f.alternates[0].getVertexBuffer('position')}};
   }
   compare('instance buffer override');
   for(const f of [t.baseline,t.lite])delete (f.meshes[0] as unknown as {_userInstancedBuffersStorage?:unknown})._userInstancedBuffersStorage;
   compare('restored buffer');
  }finally{t.dispose();}
 });
});
