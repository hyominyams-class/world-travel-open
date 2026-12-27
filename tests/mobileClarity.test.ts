import {it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {FatigueVision} from '../src/life/FatigueVision';
import {renderProfile} from '../src/life/renderProfile';
import {FineDetailLod,isFineStaticDetail,shadowDetailPixels} from '../src/life/FineDetailLod';

function sceneFixture(){const engine=new NullEngine({renderWidth:960,renderHeight:540,textureSize:512,deterministicLockstep:false,lockstepMaxSteps:4});const scene=new Scene(engine);const camera=new UniversalCamera('camera',new Vector3(0,0,-100),scene);camera.setTarget(Vector3.Zero());scene.activeCamera=camera;return {engine,scene,camera,dispose(){scene.dispose();engine.dispose();}};}
it('attaches only one fatigue pass, preserves center policy and releases it on suspension/recovery',()=>{
 const f=sceneFixture(),vision=new FatigueVision(f.camera),count=()=>f.camera._postProcesses.filter(Boolean).length;
 try{
  expect(count()).toBe(0);vision.update(1,10,false,1);expect(count()).toBe(1);
  expect(vision.stats.blur).toBeLessThanOrEqual(.35);expect(vision.stats.heat).toBeLessThanOrEqual(.5);
  vision.update(1,1);expect(count()).toBe(1);
  vision.update(1,1,true,1);expect(count()).toBe(0);expect(vision.stats.blur).toBe(0);
  vision.update(.25,10);expect(vision.stats.blur).toBeCloseTo(.0875);
  vision.update(0,10);expect(count()).toBe(0);
  vision.update(NaN,NaN,false,Infinity);expect(count()).toBe(0);
  vision.dispose();vision.dispose();vision.update(1,1);expect(count()).toBe(0);
 }finally{f.dispose();}
});
it('keeps resolution/FPS and actual shadow exceptions, without altering high-quality light',()=>{
 const context={travel:true,fixed:false,width:932,cascaded:true};
 expect(renderProfile('rw_kigali','standard',context)).toMatchObject({maxDpr:1,maxFps:30,shadowSize:1024,samples:1});
 expect(renderProfile('cityhall','standard',{...context,cascaded:false}).shadowSize).toBe(1536);
 expect(renderProfile('cafe','standard',{...context,cascaded:false,fixed:true}).shadowSize).toBe(1024);
 expect(renderProfile('cafe','high',{...context,cascaded:false,fixed:true})).toMatchObject({shadowSize:2048,samples:2});
 expect(renderProfile('rw_kigali','high',context)).toMatchObject({fillMultiplier:1,environmentMultiplier:1,contrast:1.06});
});
it('only hides subpixel static trim and restores original geometry/masks for photographs',()=>{
 const f=sceneFixture(),trim=MeshBuilder.CreateBox('window trim',{size:.01},f.scene),material=new StandardMaterial('window trim',f.scene);
 trim.material=material;trim.freezeWorldMatrix();const mask=trim.layerMask,geometry=trim.geometry,indices=trim.getTotalIndices();
 const facade=MeshBuilder.CreateBox('facade',{size:.01},f.scene);facade.material=new StandardMaterial('facade',f.scene);facade.freezeWorldMatrix();
 const manager=new FineDetailLod(f.scene,[trim,facade]);
 try{
  expect(isFineStaticDetail(facade)).toBe(false);manager.update(true);expect(trim.layerMask).toBe(0);expect(facade.layerMask).not.toBe(0);
  expect(trim.isEnabled()).toBe(true);expect(trim.geometry).toBe(geometry);expect(trim.getTotalIndices()).toBe(indices);
  manager.setOriginal(true);expect(trim.layerMask).toBe(mask);manager.setOriginal(false);expect(trim.layerMask).toBe(0);
  f.camera.position.z=-1;f.camera.getViewMatrix(true);manager.update(true);expect(trim.layerMask).toBe(mask);
  material.alpha=.5;expect(isFineStaticDetail(trim)).toBe(false);
 }finally{manager.dispose();f.dispose();}
});
it('retains perspective shadow casters and bounds orthographic omission by texels',()=>{
 expect(shadowDetailPixels(.1,Matrix.PerspectiveFovLH(.8,1,.1,1000),1024)).toBe(Infinity);
 expect(shadowDetailPixels(.01,Matrix.OrthoLH(100,100,.1,1000),1024)).toBeCloseTo(.2048);
 expect(shadowDetailPixels(1,Matrix.OrthoLH(100,100,.1,1000),1024)).toBeGreaterThan(1);
});
