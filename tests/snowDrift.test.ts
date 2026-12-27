import {it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {GroundSnowDrift} from '../src/travel/newMaps/GroundSnowDrift';
import {DRIFT_PARTICLES,driftParticles,phaseAt,driftCount,driftHeightCells,driftPosition} from '../src/travel/newMaps/snowDriftModel';
import {encodeHeightField,heightAt} from '../src/life/heightField';
import {groundHeight,type NavWorld} from '../src/life/navigation';
import {protectionAt} from '../src/life/roomVolumes';
import {newMapRooms} from '../src/travel/newMaps/rooms';
const world=JSON.parse(readFileSync('public/assets/russia/tiksi_town.json','utf8')) as NavWorld;
const random=(i:number,k:number)=>{const n=Math.sin(i*127.1+k*311.7)*43758.5453;return n-Math.floor(n);};
it('retains the authored seeds and bounded long-session phase precision',()=>{
 for(let i=0;i<DRIFT_PARTICLES;i++)for(const time of [0,5.1,63.99,64.01,3600,36000]){
  const original=(random(i,1)*36+time*(5+random(i,4)*4))%36;expect(phaseAt(i,time)).toBe(original);
  const base=Math.floor(time/64)*64,phase=Math.fround(Math.fround(phaseAt(i,base))+Math.fround(Math.fround(time-base)*Math.fround(driftParticles[i].speed)))%36;
  const error=Math.abs(original-phase);expect(Math.min(error,36-error)).toBeLessThan(.0001);
 }
 expect((['standard','high'] as const).map(q=>driftCount(.8,q))).toEqual([560,960]);
});
it('bounds the packed terrain interpolation error across the real map and its clamped edges',()=>{
 const f=world.heightField!,e=encodeHeightField(f),heights=Array.from({length:f.heights.length},(_,i)=>e.minimum+(e.data[i*4]*256+e.data[i*4+1])/65535*e.range),decoded={...f,heights};
 for(let i=0;i<1000;i++){const x=Math.sin(i*1.3)*150,z=Math.cos(i*.91)*150;expect(Math.abs(heightAt(f,x,z)-heightAt(decoded,x,z))).toBeLessThanOrEqual(e.range/65535/2+1e-10);}
});
it('packs all four cell corners without changing the terrain split or orientation',()=>{
 const f=world.heightField!,cells=driftHeightCells(f);expect(cells.length).toBe((f.columns-1)*(f.rows-1)*4);
 for(let z=0;z<f.rows-1;z++)for(let x=0;x<f.columns-1;x++){const i=z*f.columns+x,k=(z*(f.columns-1)+x)*4;expect(Array.from(cells.slice(k,k+4))).toEqual([f.heights[i],f.heights[i+1],f.heights[i+f.columns],f.heights[i+f.columns+1]].map(Math.fround));}
});
function fixture(gpu=true){const engine=new NullEngine(),scene=new Scene(engine);engine.getCaps().maxVertexTextureImageUnits=gpu?8:0;engine.getCaps().maxTextureSize=4096;return {engine,scene,close:()=>{scene.dispose();engine.dispose();}};}
it('uses static positions and limited draws, freezes on pause and rebases only at long intervals',()=>{
 const f=fixture(),effect=new GroundSnowDrift(f.scene,world,'ru_tiksi_town');
 try{
  expect(effect.mode).toBe('gpu');const mesh=f.scene.getMeshByName('RU wind lifted surface snow')!,positions=Array.from(mesh.getVerticesData('position')!);
  const center=new Vector3(0,1.6,0);for(let i=0;i<120;i++)effect.update(.8,center,Vector3.Right(),Vector3.Up(),1/60,false,'standard');
  expect(effect.stats.count).toBe(560);expect(effect.stats.indexCount).toBe(560*6);expect(effect.stats.positionUploads).toBe(0);expect(effect.stats.phaseUploads).toBe(0);expect(Array.from(mesh.getVerticesData('position')!)).toEqual(positions);
  const before=effect.stats;center.x=100;effect.update(0,center,Vector3.Right(),Vector3.Up(),10,true,'high');expect(effect.stats).toEqual(before);
  for(let i=0;i<1261;i++)effect.update(.8,center,Vector3.Right(),Vector3.Up(),.05,false,'high');expect(effect.stats.phaseUploads).toBe(1);
  effect.update(0,center,Vector3.Right(),Vector3.Up(),0,false,'high');expect(mesh.isEnabled()).toBe(false);
  effect.dispose();expect(f.scene.textures).toHaveLength(0);
 }finally{effect.dispose();f.close();}
});
it('keeps CPU fallback positions grounded and outside room masks',()=>{
 const f=fixture(false),effect=new GroundSnowDrift(f.scene,world,'ru_tiksi_town'),center=new Vector3(-13,1.6,-13);
 try{
  effect.update(1,center,Vector3.Right(),Vector3.Up(),.05,false,'high');expect(effect.mode).toBe('cpu');
  const positions=f.scene.getMeshByName('RU wind lifted surface snow')!.getVerticesData('position')!;
  for(let i=0;i<DRIFT_PARTICLES;i++){
   const {x,z,lift}=driftPosition(i,.05,center.x,center.z),y=groundHeight(world,z,x)+lift,hidden=protectionAt(newMapRooms.ru_tiksi_town,[x,y,z]).blocksRain;
   const expected=[x-(hidden?0:.06+random(i,5)*.22),y-(hidden?0:.008+random(i,6)*.025),z];
   for(let k=0;k<3;k++)expect(positions[i*12+k]).toBeCloseTo(Math.fround(expected[k]),5);
  }
 }finally{effect.dispose();f.close();}
});
it('does not dispose a borrowed terrain texture',()=>{
 const f=fixture(),shared=RawTexture.CreateRGBATexture(new Uint8Array(4),1,1,f.scene),effect=new GroundSnowDrift(f.scene,{...world,heightField:undefined},'ru_tiksi_station',{terrainTexture:shared});
 effect.dispose();expect(f.scene.textures).toContain(shared);shared.dispose();f.close();
});
it('owns and releases the one-fetch float-cell texture without releasing the rain texture',()=>{
 const f=fixture();f.engine.getCaps().textureFloat=true;
 const field=world.heightField!,shared=RawTexture.CreateRGBATexture(new Uint8Array(field.columns*field.rows*4),field.columns,field.rows,f.scene),effect=new GroundSnowDrift(f.scene,world,'ru_tiksi_town',{terrainTexture:shared});
 expect(effect.stats.heightEncoding).toBe('float-cells');expect(effect.stats.sharedHeightTexture).toBe(false);expect(f.scene.textures).toHaveLength(2);
 effect.dispose();expect(f.scene.textures).toEqual([shared]);shared.dispose();f.close();
});
it('falls back to ready CPU particles if the GPU shader fails to compile',async()=>{
 const f=fixture(),effect=new GroundSnowDrift(f.scene,world,'ru_tiksi_town');
 const compile=vi.spyOn(ShaderMaterial.prototype,'forceCompilationAsync').mockRejectedValueOnce(Error('unsupported shader')).mockResolvedValue(undefined);
 try{effect.update(.8,Vector3.Zero(),Vector3.Right(),Vector3.Up(),.01,false,'standard');await effect.prepare();expect(effect.mode).toBe('cpu');expect(effect.stats.count).toBe(560);expect(effect.stats.positionUploads).toBe(1);expect(f.scene.textures).toHaveLength(0);}finally{compile.mockRestore();effect.dispose();f.close();}
});

it('keeps nearby snow in world space when the viewer moves',()=>{
 for(let i=0;i<DRIFT_PARTICLES;i++){
  const a=driftPosition(i,4,0,0),b=driftPosition(i,4,.25,.25);
  if(Math.abs(a.x)<17&&Math.abs(a.z)<17){expect(b.x).toBeCloseTo(a.x,10);expect(b.z).toBeCloseTo(a.z,10);}
  expect(a.lift).toBeGreaterThan(0);expect(a.lift).toBeLessThan(2);
 }
});
