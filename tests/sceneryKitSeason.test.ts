import {afterEach,expect,it,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {AssetContainer} from '@babylonjs/core/assetContainer';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {SceneryKit} from '../src/life/SceneryKit';

const {load}=vi.hoisted(()=>({load:vi.fn()}));
vi.mock('@babylonjs/core/Loading/sceneLoader',()=>({LoadAssetContainerAsync:load}));
afterEach(()=>load.mockReset());

it('updates authored leaves only when the season changes, including hidden trees',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const world={floorY:0,walkBounds:{minX:-30,maxX:30,minZ:-30,maxZ:30},colliders:[],collisionPolygons:[]};
 const shadow={addShadowCaster(){}} as unknown as ShadowGenerator;
 load.mockImplementation(async(url:string)=>{
  const container=new AssetContainer(scene);
  const mesh=MeshBuilder.CreateBox(url,{},scene);
  if(url.endsWith('/multi-stem-tree.glb')){
   const leaves=new PBRMaterial('Leaf test',scene);mesh.material=leaves;container.materials.push(leaves);
  }
  container.meshes.push(mesh);container.rootNodes.push(mesh);container.removeAllFromScene();
  return container;
 });
 let kit:SceneryKit|undefined;
 try{
  kit=await SceneryKit.create(scene,'library',world,[],shadow,()=>false);
  const near=new Vector3(-14,0,0),far=new Vector3(400,0,400);
  const leaves=kit.meshes.filter(mesh=>mesh.material?.name==='Leaf test');
  expect(leaves).toHaveLength(2);
  const watched=leaves.map(mesh=>vi.spyOn(mesh,'setEnabled'));
  kit.update(near,1,'autumn');expect(leaves.every(mesh=>mesh.isEnabled())).toBe(true);
  kit.update(far,2,'autumn');kit.update(near,3,'autumn');
  for(const spy of watched)expect(spy).toHaveBeenCalledExactlyOnceWith(true);
  kit.update(far,4,'winter');kit.update(near,5,'winter');
  expect(leaves.every(mesh=>!mesh.isEnabled())).toBe(true);
  for(const spy of watched)expect(spy.mock.calls).toEqual([[true],[false]]);
  kit.update(near,6,'summer');
  expect(leaves.every(mesh=>mesh.isEnabled())).toBe(true);
 }finally{kit?.dispose();scene.dispose();engine.dispose();}
});
