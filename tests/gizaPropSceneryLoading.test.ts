import {afterEach,expect,it,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import {GizaPropScenery} from '../src/travel/egypt/GizaPropScenery';
import type {GizaPropAsset} from '../src/travel/egypt/gizaPropPolicy';

const {load}=vi.hoisted(()=>({load:vi.fn()}));
vi.mock('@babylonjs/core/Loading/sceneLoader',()=>({LoadAssetContainerAsync:load}));
const asset:GizaPropAsset={kind:'rubble',urls:['/assets/near.glb','/assets/mid.glb','/assets/far.glb']};
const fixtures:{engine:NullEngine;scene:Scene}[]=[];
afterEach(()=>{
 for(const {engine,scene} of fixtures.splice(0)){scene.dispose();engine.dispose();}
 load.mockReset();
});
function newScene(){
 const engine=new NullEngine(),scene=new Scene(engine);fixtures.push({engine,scene});return scene;
}
function container(scene?:Scene){
 const dispose=vi.fn();
 const mesh=scene?new Mesh('prop fixture',scene):undefined;
 if(mesh)mesh.material=new PBRMaterial('shared surface',scene);
 return {value:{meshes:mesh?[mesh]:[],dispose} as unknown as AssetContainer,dispose,mesh};
}

it('overlaps the first two levels and retains all three sources on success',async()=>{
 const scene=newScene(),near=container(scene),mid=container(scene),far=container(scene);
 const first=Promise.withResolvers<AssetContainer>(),second=Promise.withResolvers<AssetContainer>();
 load.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockResolvedValueOnce(far.value);
 const ready=GizaPropScenery.create(scene,[asset],[],()=>false);
 expect(load.mock.calls.map(([url])=>url)).toEqual(asset.urls.slice(0,2));
 second.resolve(mid.value);await Promise.resolve();
 expect(load).toHaveBeenCalledTimes(2);
 first.resolve(near.value);
 const scenery=await ready;
 expect(load.mock.calls.map(([url])=>url)).toEqual(asset.urls);
 expect(scenery.stats.sourceLoads).toBe(3);
 expect(mid.mesh?.material).toBe(near.mesh?.material);
 expect(far.mesh?.material).toBe(near.mesh?.material);
 scenery.dispose();
 for(const source of [near,mid,far])expect(source.dispose).toHaveBeenCalledTimes(1);
});

it('releases successfully loaded levels if a sibling load fails',async()=>{
 const scene=newScene(),near=container();
 load.mockResolvedValueOnce(near.value).mockRejectedValueOnce(Error('Missing mid LOD'));
 await expect(GizaPropScenery.create(scene,[asset],[],()=>false)).rejects.toThrow('Missing mid LOD');
 expect(near.dispose).toHaveBeenCalledTimes(1);
 expect(load).toHaveBeenCalledTimes(2);
});

it('disposes both late results when the scene is left during their loads',async()=>{
 const scene=newScene(),near=container(),mid=container();
 const first=Promise.withResolvers<AssetContainer>(),second=Promise.withResolvers<AssetContainer>();
 load.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
 const ready=GizaPropScenery.create(scene,[asset],[],()=>false);
 scene.dispose();first.resolve(near.value);second.resolve(mid.value);
 expect((await ready).stats.sourceLoads).toBe(0);
 expect(near.dispose).toHaveBeenCalledTimes(1);
 expect(mid.dispose).toHaveBeenCalledTimes(1);
 expect(load).toHaveBeenCalledTimes(2);
});
