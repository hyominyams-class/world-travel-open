import {describe,it,expect,vi} from 'vitest';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/instancedMesh';
import {Skeleton} from '@babylonjs/core/Bones/skeleton';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Observable} from '@babylonjs/core/Misc/observable';
import type {CascadedShadowGenerator} from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import type {SubMesh} from '@babylonjs/core/Meshes/subMesh';
import {overlapsShadowXY,cullOutsideCascade,isRegionalBuildingCaster,regionalBuildingShadowScope} from '../src/life/shadowCasterCulling';

describe('conservative cascade caster culling',()=>{
 const min=(x:number,y:number,z:number)=>new Vector3(x,y,z);
 it('keeps intersecting and boundary boxes, even beyond the depth-clamped Z range',()=>{
  const matrix=Matrix.Identity();
  expect(overlapsShadowXY(min(-.5,-.5,-1000),min(.5,.5,-999),matrix)).toBe(true);
  expect(overlapsShadowXY(min(.99,-.5,500),min(1.4,.5,501),matrix)).toBe(true);
  expect(overlapsShadowXY(min(1.001,-.5,0),min(1.02,.5,1),matrix,.004)).toBe(true);
  expect(overlapsShadowXY(min(1.1,-.5,0),min(1.2,.5,1),matrix,.004)).toBe(false);
 });
 it('rejects only wholly excluded X/Y projections under rotated light matrices',()=>{
  const matrix=Matrix.RotationYawPitchRoll(.7,.4,.2).multiply(Matrix.Scaling(.08,.12,.02));
  for(let i=0;i<160;i++){
   const lo=min(Math.sin(i*1.3)*30,Math.cos(i*.8)*20,Math.sin(i*.7)*40),hi=lo.add(min(2+i%7,1+i%5,2+i%11));
   const corners=Array.from({length:8},(_,k)=>Vector3.TransformCoordinates(min(k&1?hi.x:lo.x,k&2?hi.y:lo.y,k&4?hi.z:lo.z),matrix));
   const excluded=[0,1].some(axis=>corners.every(p=>(axis?p.y:p.x)>1)||corners.every(p=>(axis?p.y:p.x)<-1));
   expect(overlapsShadowXY(lo,hi,matrix)).toBe(!excluded);
  }
 });
 it('fails open for perspective projections',()=>{
  expect(overlapsShadowXY(min(100,100,100),min(101,101,101),Matrix.PerspectiveFovLH(.8,1,.1,100))).toBe(true);
 });
 it('retains moving actors and instance groups and includes the shadow normal-bias guard',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),before=new Observable<number>(),dispose=new Observable<void>();
  const shadow={normalBias:.04,customAllowRendering:undefined as undefined|((sub:SubMesh)=>boolean),getCascadeTransformMatrix:()=>Matrix.Identity(),getShadowMap:()=>({onBeforeRenderObservable:before,onDisposeObservable:dispose,getSize:()=>({width:1024})})};
  cullOutsideCascade(shadow as unknown as CascadedShadowGenerator);before.notifyObservers(0);
  const box=(x:number)=>{const m=MeshBuilder.CreateBox('caster',{size:.02},scene);m.position.x=x;m.computeWorldMatrix(true);return m;};
  const rigid=box(100),biasEdge=box(1.025),actor=box(100),group=box(100),foliage=box(100);actor.skeleton=new Skeleton('actor','actor',scene);group.createInstance('moving instance');foliage.material=new StandardMaterial('SG foliage palm leaves',scene);
  expect(shadow.customAllowRendering!(rigid.subMeshes[0])).toBe(false);
  expect(shadow.customAllowRendering!(biasEdge.subMeshes[0])).toBe(true);
  expect(shadow.customAllowRendering!(actor.subMeshes[0])).toBe(true);
  expect(shadow.customAllowRendering!(group.subMeshes[0])).toBe(true);
  expect(shadow.customAllowRendering!(foliage.subMeshes[0])).toBe(true);
  dispose.notifyObservers();scene.dispose();engine.dispose();
 });
 it('scopes the measured regional option to opaque base-GLB building meshes',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),before=new Observable<number>(),dispose=new Observable<void>();
  const shadow={normalBias:.04,customAllowRendering:vi.fn().mockReturnValue(true) as (sub:SubMesh)=>boolean,
   getCascadeTransformMatrix:()=>Matrix.Identity(),getShadowMap:()=>({onBeforeRenderObservable:before,onDisposeObservable:dispose,getSize:()=>({width:512})})};
  const make=(name:string,materialName:string)=>{
   const mesh=MeshBuilder.CreateBox(name,{},scene);mesh.material=new StandardMaterial(materialName,scene);
   mesh.position.x=100;mesh.computeWorldMatrix(true);return mesh;
  };
  const wall=make('Spatial building 0','RW facade 1'),tree=make('Spatial tree 0','RW foliage');
  const late=make('Spatial building 1','RW roof'),window=make('Spatial building 2','RW glass');
  const canopy=make('Scenery canopy','RW roof');window.material!.alpha=.4;
  const scope=regionalBuildingShadowScope('rw_kinigi')!;
  expect(regionalBuildingShadowScope('ru_tiksi_station')).toBeUndefined();
  expect(regionalBuildingShadowScope('ru_tiksi_tundra')).toBeUndefined();
  expect(regionalBuildingShadowScope('myeongdong')).toBeUndefined();
  const original=shadow.customAllowRendering;
  cullOutsideCascade(shadow as unknown as CascadedShadowGenerator,scope);
  before.notifyObservers(0);
  for(const mesh of [wall,tree,window,canopy])if(isRegionalBuildingCaster(mesh))scope.add(mesh);
  expect(scope.size).toBe(1);expect(scope.has(wall)).toBe(true);
  expect(isRegionalBuildingCaster(late)).toBe(true);
  expect(shadow.customAllowRendering(wall.subMeshes[0])).toBe(false);
  for(const mesh of [tree,window,canopy,late])expect(shadow.customAllowRendering(mesh.subMeshes[0])).toBe(true);
  expect(original).toHaveBeenCalledTimes(5);
  dispose.notifyObservers();expect(before.hasObservers()).toBe(false);
  scene.dispose();engine.dispose();
 });
});
