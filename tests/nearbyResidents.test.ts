import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/loaders/glTF';
import {NearbyResidents} from '../src/life/NearbyResidents';

vi.mock('@babylonjs/core/Loading/sceneLoader',async(original)=>{
 const loader=await original<typeof import('@babylonjs/core/Loading/sceneLoader')>();
 return {...loader,LoadAssetContainerAsync:(path:string,scene:Scene)=>
  loader.LoadAssetContainerAsync(new Uint8Array(readFileSync('public'+path)),scene,{pluginExtension:'.glb'})};
});
it('keeps every visible actor in the same outfit across distance, sorting and pool reuse',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine),pool=new NearbyResidents(scene);
 try{
  const actors=Array.from({length:9},(_,i)=>{
   const root=new TransformNode(String(i),scene);root.position.x=i;
   const body=new Mesh('body',scene),hidden=new Mesh('disabled',scene);
   body.parent=hidden.parent=root;hidden.isVisible=false;
   return {root,body,hidden,phase:i,moving:i%2===0,distance:i};
  });
  await pool.select('seoul-summer');
  pool.update(.1,Vector3.Zero(),actors);
  const appearance=()=>scene.transformNodes.filter(n=>n.name.startsWith('Near resident ')&&n.isEnabled())
   .sort((a,b)=>a.position.x-b.position.x).map(n=>n.name);
  const first=appearance();
  expect(pool.count).toBe(9);
  expect(new Set(first).size).toBe(6);
  for(const x of [8,24,26,31,45,0]){
   pool.update(.1,new Vector3(x,0,0),actors.slice().reverse());
   expect(appearance()).toEqual(first);
   expect(actors.every(a=>!a.body.isVisible)).toBe(true);
  }
  pool.update(.1,Vector3.Zero(),actors.slice(4));
  expect(pool.count).toBe(5);
  expect(actors.filter(x=>x.body.isVisible).map(x=>x.distance)).toEqual([0,1,2,3]);
  pool.update(.1,Vector3.Zero(),actors);
  expect(appearance()).toEqual(first);
  await pool.select('seoul-rain');
  pool.update(.1,Vector3.Zero(),actors);
  expect(pool.count).toBe(9);
  expect(appearance()).not.toEqual(first);
  pool.dispose();
  expect(actors.every(x=>x.body.isVisible&&!x.hidden.isVisible)).toBe(true);
 }finally{scene.dispose();engine.dispose();}
});
