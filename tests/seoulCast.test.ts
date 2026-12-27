import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {Scene} from '@babylonjs/core/scene';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import '@babylonjs/loaders/glTF';
import {PlazaMotion,castModelUrl,plazaLooks,plazaDetail} from '../src/life/seoulCast';
it('uses six different people per plaza wardrobe and three detail levels',()=>{
 const {'egypt-visitor':egypt,...seoul}=plazaLooks;
 expect(new Set(Object.values(seoul).flat()).size).toBe(24);
 // Egypt adds four people and keeps the slot genders, with the camera traveller last.
 expect(new Set(egypt).size).toBe(6);
 expect(egypt.filter(id=>id.startsWith('EG'))).toEqual(['EGM1','EGF1','EGF2','EGM2']);
 expect(egypt.map(id=>id.replace(/^EG/,'')[0])).toEqual(['M','F','M','F','F','M']);
 const alternate=['M02','F02','M04','F04','M08','F12','M12','F09'];
 for(const set of Object.values(seoul)){
  expect(set.map(id=>id[0]+(alternate.includes(id)?'B':'A'))).toEqual(['MA','FB','MB','FA','FA','MA']);
 }
 expect([0,7.99,8,24.99,25,74].map(d=>plazaDetail(d))).toEqual([0,0,1,1,2,2]);
});
it('keeps the same detail while the camera wobbles around a distance boundary',()=>{
 let level=-1;
 expect([31,24.9,25.1,7.99,8.01,8.6,9,25.4,26.6].map(d=>level=plazaDetail(d,level))).toEqual([2,1,1,0,0,0,1,1,2]);
});
it('loads all rigged looks and draws one level per figure with both motion clips',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 try{
 for(const id of Object.values(plazaLooks).flat()){
  const bytes=readFileSync('public'+castModelUrl(id));
  const asset=await LoadAssetContainerAsync(new Uint8Array(bytes),scene,{pluginExtension:'.glb'});
  const entries=asset.instantiateModelsToScene(n=>'Test '+n,false,{doNotInstantiate:false});
  const meshes=entries.rootNodes.flatMap(r=>r.getChildMeshes());
  // Props on the male rig are siblings of Hips. Keep all of them in place on the route.
  for(const group of entries.animationGroups)for(const {animation} of group.targetedAnimations){
   if(animation.targetProperty!=='position')continue;
   const z=animation.getKeys().map(key=>key.value.z);
   expect(Math.max(...z)-Math.min(...z),id+' '+group.name).toBeLessThan(.6);
  }
  if(['M01','M02','M11','F01','F02','F03','F05','F11'].includes(id)){
   for(const group of entries.animationGroups){
    const elbows=group.targetedAnimations.filter(({target,animation})=>
     target.name.includes('ElbowRoll')&&animation.targetProperty==='rotationQuaternion');
    expect(elbows,id+' '+group.name).toHaveLength(2);
    for(const {animation} of elbows){
     expect(animation.getKeys().every(k=>Math.abs(k.value.length()-1)<.001),id).toBe(true);
    }
   }
  }
  if(['M06','M07','M08'].includes(id)){
   const walk=entries.animationGroups.find(g=>g.name.endsWith('Walk')&&!g.name.endsWith('RainWalk'))!;
   for(const name of ['Hand.R','Forearm.R','UpperArm.R','Accessory']){
    const channel=walk.targetedAnimations.find(t=>t.target.name.endsWith(name)&&t.animation.targetProperty==='rotationQuaternion')!;
    const keys=channel.animation.getKeys();
    const first=keys[0].value,last=keys.at(-1)!.value;
    const dot=Math.abs(first.x*last.x+first.y*last.y+first.z*last.z+first.w*last.w);
    expect(dot,id+' umbrella loop '+name).toBeGreaterThan(.99999);
   }
  }
  const m=new PlazaMotion(entries,meshes);
  const hip=scene.transformNodes.find(n=>n.name.endsWith('Hips'))!;
  m.pose(true,.1,0);
  const start=hip.position.clone();
  m.pose(true,.2,.35);
  expect(hip.position.equalsWithEpsilon(start,.00001),id).toBe(false);
  const step=hip.position.clone();
  m.pose(false,.28,.35);
  expect(hip.position.equalsWithEpsilon(step,.00001),id).toBe(true);
  m.pose(false,.6,.35);
  expect(hip.position.equalsWithEpsilon(step,.00001),id).toBe(true);
  m.pose(false,1,.35);
  for(const [level,limit] of [22500,8100,2800].entries()){
   m.detail([4,14,46][level]);m.pose(false,2,0);
   const active=meshes.filter(x=>x.isEnabled()&&x.getTotalVertices());
   expect(active.length,id).toBe(1);
   expect(active[0].skeleton,id).toBeTruthy();
   expect(active[0].getTotalIndices()/3,id).toBeLessThanOrEqual(limit);
  }
  entries.dispose();asset.dispose();
 }
 }finally{scene.dispose();engine.dispose()}
},60000);
