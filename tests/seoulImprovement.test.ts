import {it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {reduceGangnamBuildingNames} from '../src/life/gangnamSignDensity';
import {graphicsBudget} from '../src/life/graphicsQuality';
import {SnowAccumulation} from '../src/travel/SnowAccumulation';
import {setWeatherDrawCount} from '../src/life/weatherDrawRange';
import {TravelWeatherEffects} from '../src/travel/TravelWeatherEffects';
import {previewWeatherFrame} from '../src/life/weather';

it('keeps a single building name, not a stack of repeated names',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),base=MeshBuilder.CreateBox('Signature sign Test',{},scene),upper=MeshBuilder.CreateBox('Signature sign Test.001',{},scene),shop=MeshBuilder.CreateBox('Shop sign',{},scene);upper.position.y=10;
 expect(reduceGangnamBuildingNames([base,upper,shop])).toBe(1);expect(base.isEnabled()).toBe(true);expect(upper.isEnabled()).toBe(false);expect(shop.isEnabled()).toBe(true);scene.dispose();engine.dispose();
});
it('preserves heavy precipitation in standard, within explicit render budgets',()=>{expect(graphicsBudget.standard.snowDensity).toBeGreaterThanOrEqual(.75);expect(graphicsBudget.standard.rainDensity).toBeGreaterThanOrEqual(.75);expect(graphicsBudget.standard.maxFps).toBe(30);expect(graphicsBudget.high.maxFps).toBe(30);});
it('retains transparent sorting bounds across repeated high/standard weather switches',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),mesh=MeshBuilder.CreateBox('weather',{},scene),count=mesh.getTotalIndices();
 for(const density of [.75,1,.35,.75,1,.35]){setWeatherDrawCount(mesh,count*density);expect(mesh.subMeshes[0].getBoundingInfo()?.boundingSphere).toBeDefined();}
 scene.dispose();engine.dispose();
});
it('updates only active travel weather and keeps the clock across dry and wet transitions',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const camera=new UniversalCamera('Cafe camera',Vector3.Zero(),scene),player=Vector3.Zero();
 const effects=new TravelWeatherEffects(scene,'cafe',{floorY:0,walkBounds:{minX:-5,maxX:5,minZ:-5,maxZ:5},colliders:[],collisionPolygons:[]});
 try{
  const rain=scene.getMeshByName('Travel weather rain')!,runoff=scene.getMeshByName('Travel gutter drops')!,pane=scene.getMeshByName('Travel window water flow')!;
  const rainUniforms=vi.spyOn(rain.material as ShaderMaterial,'setFloat'),glass=vi.spyOn(pane.material as ShaderMaterial,'setFloat');
  const cameraRight=vi.spyOn(camera,'getDirectionToRef');
  const dry=previewWeatherFrame('summer',13,false);
  effects.update(dry,camera,player,false,1);
  expect([rain,runoff,pane].map(mesh=>mesh.isEnabled())).toEqual([false,false,false]);
  expect(rainUniforms).not.toHaveBeenCalled();expect(glass).not.toHaveBeenCalled();expect(cameraRight).not.toHaveBeenCalled();
  effects.update({...dry,wetness:.5},camera,player,false,1);
  expect([rain,runoff,pane].map(mesh=>mesh.isEnabled())).toEqual([false,true,true]);
  expect(rainUniforms).not.toHaveBeenCalled();expect(glass).toHaveBeenCalledWith('seconds',2);
  effects.update(previewWeatherFrame('summer',13,true),camera,player,false,1,'standard');
  expect([rain,runoff,pane].map(mesh=>mesh.isEnabled())).toEqual([true,true,true]);
  expect(rain.subMeshes[0].indexCount).toBe(2400*6);
  expect(rainUniforms).toHaveBeenCalledWith('seconds',3);expect(glass).toHaveBeenCalledWith('amount',.8);
  effects.update(dry,camera,player,false,1);
  expect([rain,runoff,pane].map(mesh=>mesh.isEnabled())).toEqual([false,false,false]);
 }finally{effects.dispose();scene.dispose();engine.dispose();}
});
it('separates snow geometry from falling snow without adding collision or photo occluders',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),bench=MeshBuilder.CreateBox('bench seat',{width:2,height:.1,depth:.5},scene);bench.position.y=.5;const snow=new SnowAccumulation(scene,[bench]);expect(snow.mesh.getTotalVertices()).toBeGreaterThan(0);expect(snow.mesh.isPickable).toBe(false);snow.update(false);expect(snow.mesh.isEnabled()).toBe(false);snow.update(true);expect(snow.mesh.isEnabled()).toBe(true);scene.dispose();engine.dispose();
});
it('ships the four counter staff with service, idle and chore clips, embedded textures and bounded triangle/material counts',()=>{
 const manifest=JSON.parse(readFileSync('public/assets/travel/characters.json','utf8'));
 // JPEG frame size from the first SOF marker.
 const jpegSize=(b:Buffer)=>{for(let i=2;i<b.length;){const marker=b[i+1],length=b.readUInt16BE(i+2);if(marker>=0xc0&&marker<=0xc3)return [b.readUInt16BE(i+7),b.readUInt16BE(i+5)];i+=2+length;}return [0,0];};
 for(const role of ['barista','clerk','vendor','hawker'])for(const tier of ['high','standard']){
  const url=manifest[role].variants[tier];expect(url).toMatch(new RegExp(`^/assets/travel/characters/${role}-${tier}-[0-9a-f]{12}\\.glb$`));
  const asset='public'+url,bytes=readFileSync(asset),data=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  expect(createHash('sha256').update(bytes).digest('hex').slice(0,12)).toBe(url.slice(-16,-4));
  const triangles=data.meshes.reduce((sum:number,m:any)=>sum+m.primitives.reduce((n:number,p:any)=>n+data.accessors[p.indices].count/3,0),0);
  expect(triangles).toBeLessThanOrEqual(tier==='high'?16000:6000);expect(data.materials.length).toBeLessThanOrEqual(4);expect(data.animations.map((a:any)=>a.name).sort()).toEqual(['Greet','Idle','Look','Nod','Scan','Serve','Work']);
  expect(manifest[role].clips).toEqual({idle:'Idle',greet:'Greet',scan:'Scan',serve:'Serve',look:'Look',nod:'Nod',work:'Work'});
  expect(data.skins[0].joints.length).toBeLessThanOrEqual(32);
  const definition=data.images[0],view=data.bufferViews[definition.bufferView],start=28+bytes.readUInt32LE(12)+(view.byteOffset??0);
  expect(definition.uri).toBeUndefined();expect(definition.mimeType).toBe('image/jpeg');
  expect(jpegSize(bytes.subarray(start,start+view.byteLength))).toEqual(tier==='high'?[2048,2048]:[1024,1024]);
 }
});
