import {it,expect,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Ray} from '@babylonjs/core/Culling/ray';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {EnabledMeshRoster} from '../src/life/EnabledMeshRoster';

it('matches native order through parent visibility changes and structural edits',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),native=scene.getActiveMeshCandidates;
 const root=new TransformNode('group',scene),first=new Mesh('first',scene),second=new Mesh('second',scene);
 first.parent=root;
 const roster=new EnabledMeshRoster(scene);
 const list=()=>{const result=scene.getActiveMeshCandidates();return result.data.slice(0,result.length);};
 try{
  expect(list()).toEqual([first,second]);expect(list()).toEqual([first,second]);expect(roster.stats.rebuilds).toBe(1);
  root.setEnabled(false);expect(list()).toEqual([second]);
  first.parent=null;expect(list()).toEqual([first,second]);
  scene.removeMesh(first);const last=new Mesh('last',scene);expect(list()).toEqual([second,last]);
  last.setEnabled(false);expect(list()).toEqual([second]);
  roster.dispose();expect(scene.getActiveMeshCandidates).toBe(native);
  expect(last.onEffectiveEnabledStateChangedObservable.hasObservers()).toBe(false);
 }finally{scene.dispose();engine.dispose();}
});

it('keeps a custom candidate provider in control and restores it on scene disposal',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),mesh=new Mesh('main',scene),custom=()=>({data:[mesh],length:1});
 try{
  scene.getActiveMeshCandidates=custom;
  const roster=new EnabledMeshRoster(scene);mesh.setEnabled(false);
  expect(scene.getActiveMeshCandidates()).toEqual(custom());
  expect(roster.stats.tracked).toBe(0);
  scene.dispose();expect(scene.getActiveMeshCandidates).toBe(custom);
 }finally{engine.dispose();}
});

it('omits query-only meshes during camera evaluation but keeps their default roster and state',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),native=scene.getActiveMeshCandidates;
 const leaf=new Mesh('presented canopy',scene),query=new Mesh('authored query bark',scene),walkway=new Mesh('walkway',scene);
 query.layerMask=0;query.isPickable=false;
 const roster=new EnabledMeshRoster(scene,{renderOnly:true,omitFromRender:new Set([query])});
 const list=()=>{const result=scene.getActiveMeshCandidates();return result.data.slice(0,result.length);};
 try{
  expect(list()).toEqual([leaf,query,walkway]);
  scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
  expect(list()).toEqual([leaf,walkway]);expect(query.isEnabled()).toBe(true);
  leaf.setEnabled(false);expect(list()).toEqual([walkway]);
  scene.onAfterActiveMeshesEvaluationObservable.notifyObservers(scene);
  expect(list()).toEqual([leaf,query,walkway]);
  roster.dispose();
  expect(scene.getActiveMeshCandidates).toBe(native);
  expect(scene.onBeforeActiveMeshesEvaluationObservable.hasObservers()).toBe(false);
  expect(scene.onAfterActiveMeshesEvaluationObservable.hasObservers()).toBe(false);
 }finally{scene.dispose();engine.dispose();}
});

it('keeps the rendered mesh order and query hit while avoiding render preparation',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const camera=new FreeCamera('camera',new Vector3(0,0,-8),scene);
 camera.setTarget(Vector3.Zero());scene.activeCamera=camera;
 const display=MeshBuilder.CreateBox('visible tree',{},scene);
 const query=MeshBuilder.CreateBox('query-only stem',{},scene);
 query.layerMask=0;query.isPickable=false;
 const ray=new Ray(new Vector3(0,0,-4),new Vector3(0,0,1),10);
 const prepare=vi.spyOn(query,'_preActivate');
 const active=()=>{const list=scene.getActiveMeshes();return list.data.slice(0,list.length);};
 try{
  scene.render();
  expect(active()).toEqual([display]);
  expect(prepare).toHaveBeenCalled();
  const hit=ray.intersectsMesh(query);
  expect(hit.hit).toBe(true);
  prepare.mockClear();

  const roster=new EnabledMeshRoster(scene,{renderOnly:true,omitFromRender:new Set([query])});
  scene.render();scene.render();
  expect(active()).toEqual([display]);
  expect(prepare).not.toHaveBeenCalled();
  expect(roster.stats.excludedFromRender).toBe(1);
  expect(ray.intersectsMesh(query).distance).toBe(hit.distance);
  expect(query.isEnabled()).toBe(true);
 }finally{scene.dispose();engine.dispose();}
});

it('keeps native non-camera candidates when prop LOD roots switch',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const nearRoot=new TransformNode('near',scene),farRoot=new TransformNode('far',scene);
 const near=new Mesh('near prop',scene),far=new Mesh('far prop',scene);
 near.parent=nearRoot;far.parent=farRoot;farRoot.setEnabled(false);
 const roster=new EnabledMeshRoster(scene,{renderOnly:true});
 const list=()=>{const result=scene.getActiveMeshCandidates();return result.data.slice(0,result.length);};
 try{
  expect(list()).toEqual([near,far]);
  scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
  expect(list()).toEqual([near]);
  nearRoot.setEnabled(false);farRoot.setEnabled(true);
  expect(list()).toEqual([far]);
  scene.onAfterActiveMeshesEvaluationObservable.notifyObservers(scene);
  expect(list()).toEqual([near,far]);
  roster.dispose();
 }finally{scene.dispose();engine.dispose();}
});
