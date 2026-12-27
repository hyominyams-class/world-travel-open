import {afterEach,expect,it,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {JourneyProps} from '../src/life/JourneyProps';

const {load}=vi.hoisted(()=>({load:vi.fn()}));
vi.mock('@babylonjs/core/Loading/sceneLoader',()=>({LoadAssetContainerAsync:load}));
afterEach(()=>load.mockReset());

const world={floorY:0,walkBounds:{minX:-40,maxX:40,minZ:-40,maxZ:40},colliders:[],collisionPolygons:[]};
function container(scene:Scene){
 const instantiateModelsToScene=vi.fn((name:(value:string)=>string)=>{
  const root=new TransformNode(name('root'),scene);
  MeshBuilder.CreateBox(name('mesh'),{},scene).parent=root;
  return {rootNodes:[root]};
 });
 const dispose=vi.fn();
 return {model:{meshes:[],instantiateModelsToScene,dispose} as unknown as AssetContainer,instantiateModelsToScene,dispose};
}
function shadow(){
 const addShadowCaster=vi.fn();
 return {value:{addShadowCaster} as unknown as ShadowGenerator,addShadowCaster};
}

it('keeps near props visible until optional LOD loading, and uses the current shadow generator',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine),near=container(scene),far=container(scene),a=shadow(),b=shadow();
 const pending=Promise.withResolvers<AssetContainer>();
 let current=a.value;
 load.mockResolvedValueOnce(near.model).mockReturnValueOnce(pending.promise);
 const props=await JourneyProps.create(scene,'myeongdong',world,()=>current,()=>false);
 try{
  expect(load).toHaveBeenCalledExactlyOnceWith('/assets/korea-props-v1/low-shrub.glb',scene);
  const where=new Vector3(3.2,1.45,-20.6);
  props.update(where,'summer');expect(props.meshes[0].isEnabled()).toBe(true);
  const loading=props.startLoadingLods();expect(props.startLoadingLods()).toBe(loading);
  expect(load.mock.calls[1]).toEqual(['/assets/korea-props-v1/low-shrub-lod.glb',scene]);
  expect(props.meshes).toHaveLength(1);
  current=b.value;pending.resolve(far.model);
  await loading;props.update(where,'summer');
  expect(props.meshes.map(mesh=>mesh.isEnabled())).toEqual([false,true]);
  const release=props.holdOriginal(where,'summer');
  expect(props.meshes.map(mesh=>mesh.isEnabled())).toEqual([true,false]);
  props.update(where,'summer',true);release();
  expect(props.meshes.map(mesh=>mesh.isEnabled())).toEqual([true,false]);
  props.update(where,'summer',false);
  expect(props.meshes.map(mesh=>mesh.isEnabled())).toEqual([false,true]);
  expect(a.addShadowCaster).toHaveBeenCalledTimes(1);expect(b.addShadowCaster).toHaveBeenCalledTimes(1);
 }finally{props.dispose();scene.dispose();engine.dispose();}
});

it('disposes a delayed LOD result if its scene has already been left',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine),near=container(scene),far=container(scene),cast=shadow();
 const pending=Promise.withResolvers<AssetContainer>();
 load.mockResolvedValueOnce(near.model).mockReturnValueOnce(pending.promise);
 const props=await JourneyProps.create(scene,'myeongdong',world,()=>cast.value,()=>false);
 try{
  const loading=props.startLoadingLods();props.dispose();pending.resolve(far.model);await loading;
  expect(near.dispose).toHaveBeenCalledTimes(1);expect(far.dispose).toHaveBeenCalledTimes(1);
  expect(far.instantiateModelsToScene).not.toHaveBeenCalled();expect(props.meshes).toHaveLength(0);
 }finally{scene.dispose();engine.dispose();}
});
