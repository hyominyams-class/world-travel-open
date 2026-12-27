import {describe,it,expect,vi} from 'vitest';
import {readFileSync,statSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {AssetContainer} from '@babylonjs/core/assetContainer';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {thirdPersonWorld,resolveSavedPlayerPose,validPlayerPoint} from '../src/life/thirdPersonWorld';
import {findRoute} from '../src/life/navigation';
import {NamsanBackdrop,validForestData} from '../src/life/NamsanBackdrop';
import {koreaSteps,entryPoses} from '../src/travel/story';
import {travelColliders} from '../src/travel/layout';
vi.mock('@babylonjs/core/Loading/sceneLoader',async original=>({
 ...await original<typeof import('@babylonjs/core/Loading/sceneLoader')>(),
 LoadAssetContainerAsync:async (_url:string,scene:Scene)=>new AssetContainer(scene),
}));
vi.mock('../src/life/foliageAtlases',()=>({
 loadFoliageAtlas:async (scene:Scene)=>new Texture(null,scene),
}));
const meta=JSON.parse(readFileSync('public/assets/life/namsan.json','utf8'));
const world=thirdPersonWorld('namsan',meta);world.colliders.push(...travelColliders('namsan'));
describe('compact park and forest backdrop',()=>{
 it('retains the required route and pavilion inside the smaller playable park',()=>{
  expect(world.walkBounds).toEqual({minX:-38,maxX:38,minZ:112,maxZ:220});
  for(const at of [...koreaSteps.filter(s=>s.place==='namsan').map(s=>s.at),[-29,182]]){
   expect(validPlayerPoint(world,at[0],at[1])).toBe(true);
   expect(findRoute(world,entryPoses.namsan.position,[at[0],0,at[1]]).length).toBeGreaterThan(0);
  }
 });
 it('repositions outlying old saves while preserving their relative heading and data',()=>{
  const saved={position:[45,44.05,180],target:[46,44.05,180]},copy=structuredClone(saved);
  const restored=resolveSavedPlayerPose(world,saved,{position:entryPoses.namsan.position,target:entryPoses.namsan.target});
  expect(restored.position[0]).toBeLessThan(38);expect(validPlayerPoint(world,restored.position[0],restored.position[2])).toBe(true);
  expect(restored.target[0]-restored.position[0]).toBeCloseTo(1);expect(restored.target[2]-restored.position[2]).toBeCloseTo(0);
  expect(saved).toEqual(copy);
 });
 it('uses a validated unreachable forest with bounded atlas metadata',()=>{
  const forest=JSON.parse(readFileSync('public'+meta.backdrop.forest,'utf8'));expect(validForestData(forest)).toBe(true);
  expect(validForestData({...forest,trees:[[0,NaN,0,1,0,0]]})).toBe(false);expect(validForestData({...forest,views:1})).toBe(false);
  for(const [x,,z] of forest.trees){expect(Math.hypot(Math.max(0,Math.abs(x)-38),Math.max(0,112-z,z-220))).toBeGreaterThanOrEqual(32);}
 });
 it('keeps new deployed files below the five megabyte budget',()=>{
  const report=JSON.parse(readFileSync('tests/fixtures/reports/NAMSAN_BACKDROP_V1.json','utf8'));
  const bytes=[meta.glb,meta.backdrop.glb,meta.backdrop.forest,meta.backdrop.leavesAtlas,meta.backdrop.woodAtlas].reduce((sum,url)=>sum+statSync('public'+url).size,0)-report.oldMainBytes;
  expect(bytes).toBeLessThanOrEqual(5_000_000);expect(bytes).toBeGreaterThan(0);expect(report.paidGeneration).toBe(false);
 });
});

it('converts forest fog to the same display color only when the scene fog changes',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const spec={...meta.backdrop,groundTexture:''};
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(readFileSync('public'+spec.forest))));
 const backdrop=await NamsanBackdrop.create(scene,spec,()=>false);
 const shader=scene.getMaterialByName('Namsan background forest') as ShaderMaterial;
 const write=vi.spyOn(shader,'setColor3');
 try{
  scene.fogColor.set(0,.36,.64);
  backdrop!.update(Vector3.Zero(),'autumn',960,0);
  expect(write).toHaveBeenCalledTimes(1);
  const [name,color]=write.mock.calls[0];
  expect(name).toBe('fogDisplayColor');
  expect(color.asArray()).toEqual([0,Math.pow(.36,.454545),Math.pow(.64,.454545)]);
  backdrop!.update(new Vector3(1,2,3),'winter',1020,.5);
  expect(write).toHaveBeenCalledTimes(1);
  scene.fogColor.set(.2,.5,.8);
  backdrop!.update(Vector3.Zero(),'winter',1020,.5);
  expect(write).toHaveBeenCalledTimes(2);
  expect((shader.shaderPath as {fragmentSource:string}).fragmentSource).not.toContain('pow(');
 }finally{
  write.mockRestore();backdrop?.dispose();scene.dispose();engine.dispose();vi.unstubAllGlobals();
 }
});
