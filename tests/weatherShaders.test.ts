import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {Scene} from '@babylonjs/core/scene';
import {AutumnFoliage} from '../src/life/AutumnFoliage';
import {NightRoadSurface} from '../src/life/NightRoadSurface';
import {SurfaceWeather} from '../src/life/surfaceWeather';
import {SnowSurface} from '../src/travel/SnowSurface';
import {SingaporeMaterials} from '../src/travel/singapore/SingaporeMaterials';
import {singaporeWeather} from '../src/travel/singapore/weather';
import {EgyptDust} from '../src/travel/egypt/EgyptDust';

let engine:NullEngine,scene:Scene;
beforeEach(()=>{
 engine=new NullEngine();
 scene=new Scene(engine);
 scene.activeCamera=new FreeCamera('eye',new Vector3(0,0,-3),scene);
});
afterEach(()=>{scene.dispose();engine.dispose();});

function createMaterial(){
 const mesh=MeshBuilder.CreateBox('weather sample',{},scene);
 const material=new PBRMaterial('weather',scene);
 material.metallic=.1;material.roughness=.5;mesh.material=material;
 return {mesh,material};
}

it('only updates affected Singapore material roughness when wetness changes',()=>{
 const leaf=new PBRMaterial('SG leaf test',scene);
 const metal=new PBRMaterial('SG metal test',scene);
 leaf.roughness=.8;
 metal.roughness=.5;
 const weather=new SingaporeMaterials(scene);
 const write=vi.spyOn(leaf,'roughness','set');
 const wet=singaporeWeather({rainStarted:true,rainSeconds:35,wetness:.5});
 weather.update(wet,.016);
 expect(leaf.roughness).toBeCloseTo(.56);
 weather.update({...wet,gustStrength:.9},.016);
 expect(write).toHaveBeenCalledTimes(1);
 weather.update({...wet,wetness:1},.016);
 expect(leaf.roughness).toBeCloseTo(.32);
 weather.update({...wet,wetness:undefined},.016);
 expect(leaf.roughness).toBe(.8);
 expect(metal.roughness).toBe(.5);
 write.mockRestore();
});

it('keeps the Egyptian dust clock and fog while skipping hidden particle updates',()=>{
 const camera=scene.activeCamera!;
 const dust=new EgyptDust(scene);
 const mesh=scene.getMeshByName('EG airborne dust')!;
 const material=mesh.material as ShaderMaterial;
 const directions=vi.spyOn(camera,'getDirectionToRef');
 const uniforms=vi.spyOn(material,'setFloat');
 try{
  dust.update(0,camera,.25,'standard');
  expect(mesh.isEnabled()).toBe(false);
  expect(scene.fogDensity).toBe(.00045);
  expect(directions).not.toHaveBeenCalled();
  expect(uniforms).not.toHaveBeenCalled();

  dust.update(.7,camera,.25,'high');
  expect(mesh.isEnabled()).toBe(true);
  expect(mesh.subMeshes[0].indexCount).toBe(9600);
  expect(uniforms).toHaveBeenCalledWith('seconds',.5);
  expect(scene.fogDensity).toBeCloseTo(.00045+.7*.016);
  expect(directions).toHaveBeenCalledTimes(2);

  dust.update(0,camera,.25,'standard');
  dust.update(.7,camera,.25,'standard');
  expect(mesh.subMeshes[0].indexCount).toBe(4500);
  expect(uniforms).toHaveBeenCalledWith('seconds',1);
  expect(directions).toHaveBeenCalledTimes(4);
 }finally{
  directions.mockRestore();
  uniforms.mockRestore();
  dust.dispose();
 }
});

it('initializes fragment masks in the expanded albedo hook before the PBR stages reuse them',async()=>{
 const {mesh,material}=createMaterial();
 new NightRoadSurface(material);
 new SnowSurface(material,true);
 new SurfaceWeather(material,'cafe',.46);
 await material.forceCompilationAsync(mesh);
 scene.render();
 const source=mesh.subMeshes[0].effect?.fragmentSourceCode??'';
 const main=source.slice(source.indexOf('void main('));
 expect(main.indexOf('albedoOpacityBlock(')).toBeGreaterThan(0);
 expect(main.indexOf('reflectivityBlock(')).toBeGreaterThan(main.indexOf('albedoOpacityBlock('));
 for(const [name,fn] of [['nightRoadGrain','nightRoadNoise'],['travelSnowFragmentMask','travelSnowMask'],['surfaceRainFragmentMask','exposedSurfaceRain']]){
  const initialization=new RegExp(`\\b${name}\\s*=\\s*${fn}\\s*\\(`,'g');
  expect(source.match(initialization)).toHaveLength(1);
  expect(source.match(new RegExp(`\\b${fn}\\s*\\(`,'g'))).toHaveLength(2);
  const albedo=source.indexOf('albedoOpacityOutParams albedoOpacityBlock(');
  const reflectivity=source.indexOf('reflectivityOutParams reflectivityBlock(');
  const assignment=source.search(initialization);
  expect(assignment).toBeGreaterThan(albedo);
  expect(assignment).toBeLessThan(reflectivity);
 }
 expect(source).toContain('finalEmissive+=vec3(.085,.105,.135)*travelSnowFragmentMask');
 expect(source).toContain('travelSnowFragmentMask*.88');
 expect(source).toContain('if(amount==0.0)return 0.0;');
 expect(source).toContain('if (amount == 0.0) return 0.0;');
});

it('retains the coherent foliage tint and restricts the hashed palette to active seasonal leaves',async()=>{
 const {mesh,material}=createMaterial();
 new AutumnFoliage(material);
 await material.forceCompilationAsync(mesh);
 scene.render();
 const source=mesh.subMeshes[0].effect?.fragmentSourceCode??'';
 const coherent=source.indexOf('if(autumnCoherent>.5)');
 const seasonal=source.indexOf('else if(autumnAmount!=0.0)');
 expect(coherent).toBeGreaterThan(0);
 expect(seasonal).toBeGreaterThan(coherent);
 expect(source.indexOf('float treeHue=fract(')).toBeGreaterThan(seasonal);
 expect(source.slice(coherent,seasonal)).toContain('mix(vec3(.13,.30,.045),autumnFixedColor,autumnAmount)');
});
