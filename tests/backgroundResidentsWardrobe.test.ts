import {afterEach,expect,it,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {BackgroundResidents} from '../src/life/BackgroundResidents';
import type {BackgroundResidentSpec} from '../src/life/climateWardrobe';

const {load}=vi.hoisted(()=>({load:vi.fn()}));
vi.mock('@babylonjs/core/Loading/sceneLoader',()=>({LoadAssetContainerAsync:load}));

const world={floorY:0,walkBounds:{minX:-40,maxX:40,minZ:-40,maxZ:40},colliders:[],collisionPolygons:[]};
const resident:BackgroundResidentSpec={id:'fixture',model:0,role:'resident',at:[2,3],yaw:0,behavior:'look'};
const shadow={} as ShadowGenerator;
const fixtures:{engine:NullEngine;scene:Scene}[]=[];
afterEach(()=>{
 for(const {engine,scene} of fixtures.splice(0)){scene.dispose();engine.dispose();}
 load.mockReset();vi.restoreAllMocks();
});
function fixture(){
 const engine=new NullEngine(),scene=new Scene(engine);fixtures.push({engine,scene});return scene;
}
function container(scene:Scene,failOnInstance=Infinity){
 const entries:{root:TransformNode;dispose:ReturnType<typeof vi.fn>}[]=[];
 const instantiateModelsToScene=vi.fn((name:(value:string)=>string)=>{
  if(entries.length+1===failOnInstance)throw Error('Invalid replacement model');
  const root=new TransformNode(name('Body'),scene),dispose=vi.fn(()=>root.dispose());
  entries.push({root,dispose});
  return {rootNodes:[root],dispose};
 });
 const dispose=vi.fn();
 return {value:{meshes:[],materials:[],transformNodes:[],instantiateModelsToScene,dispose} as unknown as AssetContainer,instantiateModelsToScene,entries,dispose};
}

it('drops a slow wardrobe load when the season returns to the active one',async()=>{
 const scene=fixture(),summer=container(scene),winter=container(scene),autumn=container(scene);
 const delayed=Promise.withResolvers<AssetContainer>();
 load.mockResolvedValueOnce(summer.value).mockReturnValueOnce(delayed.promise).mockResolvedValueOnce(autumn.value);
 const residents=await BackgroundResidents.create(scene,'cityhall',world,shadow,()=>false,[resident]);
 const pending=residents.setWardrobe('seoul-winter',scene);
 await residents.setWardrobe('seoul-summer',scene);
 delayed.resolve(winter.value);await pending;
 expect(residents.stats.wardrobe).toBe('seoul-summer');
 await residents.setWardrobe('seoul-autumn',scene);

 expect(residents.stats).toMatchObject({wardrobe:'seoul-autumn',modelLoads:1});
 expect(winter.instantiateModelsToScene).not.toHaveBeenCalled();
 expect(winter.dispose).toHaveBeenCalledTimes(1);
 expect(summer.dispose).toHaveBeenCalledTimes(1);
 expect(autumn.dispose).not.toHaveBeenCalled();
});

it('releases replaced assets while keeping the resident root and its position',async()=>{
 const scene=fixture(),summer=container(scene),winter=container(scene);
 load.mockResolvedValueOnce(summer.value).mockResolvedValueOnce(winter.value);
 const residents=await BackgroundResidents.create(scene,'cityhall',world,shadow,()=>false,[resident]);
 const root=summer.entries[0].root.parent;
 await residents.setWardrobe('seoul-winter',scene);

 expect(winter.entries[0].root.parent).toBe(root);
 expect((root as TransformNode).position.asArray()).toEqual([2,0,3]);
 expect(summer.entries[0].dispose).toHaveBeenCalledTimes(1);
 expect(summer.dispose).toHaveBeenCalledTimes(1);
 expect(residents.stats).toMatchObject({wardrobe:'seoul-winter',modelLoads:1});
 residents.dispose();
 expect(summer.dispose).toHaveBeenCalledTimes(1);
 expect(winter.dispose).toHaveBeenCalledTimes(1);
});

it('keeps existing residents when only part of the replacement can be instantiated',async()=>{
 const scene=fixture(),summer=container(scene),winter=container(scene,2);
 vi.spyOn(console,'warn').mockImplementation(()=>{});
 load.mockResolvedValueOnce(summer.value).mockResolvedValueOnce(winter.value);
 const residents=await BackgroundResidents.create(scene,'cityhall',world,shadow,()=>false,[resident,{...resident,id:'second'}]);
 await residents.setWardrobe('seoul-winter',scene);

 expect(residents.stats).toMatchObject({wardrobe:'seoul-summer',modelLoads:1,total:2});
 expect(summer.entries.every(entry=>!entry.root.isDisposed())).toBe(true);
 expect(summer.dispose).not.toHaveBeenCalled();
 expect(winter.entries[0].dispose).toHaveBeenCalledTimes(1);
 expect(winter.dispose).toHaveBeenCalledTimes(1);
});

it('disposes an initial model that finishes after its scene is left',async()=>{
 const scene=fixture(),summer=container(scene);
 const delayed=Promise.withResolvers<AssetContainer>();
 load.mockReturnValueOnce(delayed.promise);
 const pending=BackgroundResidents.create(scene,'cityhall',world,shadow,()=>false,[resident]);
 scene.dispose();
 delayed.resolve(summer.value);
 const residents=await pending;

 expect(summer.dispose).toHaveBeenCalledTimes(1);
 expect(summer.instantiateModelsToScene).not.toHaveBeenCalled();
 expect(residents.stats.modelLoads).toBe(0);
});

it('uses one commuter for a unique walking slot and falls back to the seasonal asset on failure',async()=>{
 const scene=fixture(),summer=container(scene),winter=container(scene);
 load.mockResolvedValueOnce(summer.value).mockRejectedValueOnce(Error('missing GLB')).mockResolvedValueOnce(winter.value);
 vi.spyOn(console,'warn').mockImplementation(()=>{});
 const residents=await BackgroundResidents.create(scene,'cityhall',world,shadow,()=>false,[{...resident,behavior:'walk'}]);
 expect(load.mock.calls[0][0]).toMatch(/seoul-commuter-v1\.glb$/);
 await residents.setWardrobe('seoul-winter',scene);
 expect(load.mock.calls[2][0]).toMatch(/seoul-winter\/visitor-man-blue\.glb$/);
 expect(residents.stats).toMatchObject({modelLoads:1,wardrobe:'seoul-winter'});
});
