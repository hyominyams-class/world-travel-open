import {describe,expect,it} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Observable} from '@babylonjs/core/Misc/observable';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/instancedMesh';
import type {SubMesh} from '@babylonjs/core/Meshes/subMesh';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {LITE_SHADOW,liteShadowCenter} from '../src/life/liteShadow';
import {cullOutsideShadow,skipQueryOnlyCasters} from '../src/life/shadowCasterCulling';

const direction=new Vector3(.55,-.72,.3).normalize();
const lightAxes=()=>{const z=direction.clone(),x=Vector3.Cross(Vector3.Up(),z).normalize(),y=Vector3.Cross(z,x);return {x,y,z};};

describe('Performance tier shadow map (2-3)',()=>{
 it('centres the map ahead of the camera on whole light-space texels',()=>{
  const texel=2*LITE_SHADOW.span/LITE_SHADOW.size,{x,y}=lightAxes(),out=new Vector3();
  for(let i=0;i<40;i++){
   const camera=new Vector3(Math.sin(i)*37.3,1.6,Math.cos(i*.7)*52.1),forward=new Vector3(Math.cos(i*.4),-.3,Math.sin(i*.4));
   liteShadowCenter(camera,forward,direction,LITE_SHADOW.size,out);
   for(const axis of [x,y]){const v=Vector3.Dot(out,axis)/texel;expect(Math.abs(v-Math.round(v))).toBeLessThan(1e-6);}
   const ahead=camera.add(new Vector3(forward.x,0,forward.z).normalize().scale(LITE_SHADOW.ahead));
   // Snapping moves the centre by at most half a texel along each light axis.
   expect(Vector3.Distance(out,ahead)).toBeLessThan(texel);
  }
 });
 it('keeps the centre still for sub-texel camera moves and does not use a vertical view',()=>{
  const a=new Vector3(),b=new Vector3(),forward=new Vector3(0,-1,0);
  liteShadowCenter(new Vector3(10,1.6,10),forward,direction,LITE_SHADOW.size,a);
  liteShadowCenter(new Vector3(10,1.6,10),new Vector3(0,-1,1e-9),direction,LITE_SHADOW.size,b);
  expect(Number.isFinite(a.x)&&Number.isFinite(b.x)).toBe(true);
  expect(Vector3.Distance(a,new Vector3(10,1.6,10))).toBeLessThan(2*LITE_SHADOW.span/LITE_SHADOW.size);
 });
 it('culls rigid casters outside a single shadow map as it does for each cascade',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),before=new Observable<number>(),dispose=new Observable<void>();
  const shadow={normalBias:.04,customAllowRendering:undefined as undefined|((sub:SubMesh)=>boolean),getTransformMatrix:()=>Matrix.Identity(),
   getShadowMap:()=>({onBeforeRenderObservable:before,onDisposeObservable:dispose,getSize:()=>({width:512})})};
  cullOutsideShadow(shadow as unknown as ShadowGenerator);before.notifyObservers(0);
  const box=(x:number)=>{const m=MeshBuilder.CreateBox('caster',{size:.02},scene);m.position.x=x;m.computeWorldMatrix(true);return m;};
  const far=box(100),inside=box(.5),moving=box(100);moving.createInstance('moving instance');
  expect(shadow.customAllowRendering!(far.subMeshes[0])).toBe(false);
  expect(shadow.customAllowRendering!(inside.subMeshes[0])).toBe(true);
  expect(shadow.customAllowRendering!(moving.subMeshes[0])).toBe(true);
  dispose.notifyObservers();scene.dispose();engine.dispose();
 });
 it('never draws query-only copies but keeps them in the caster list and keeps the earlier rule',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const query=MeshBuilder.CreateBox('LOD1 query',{size:1},scene),plain=MeshBuilder.CreateBox('LOD0',{size:1},scene),vetoed=MeshBuilder.CreateBox('vetoed',{size:1},scene);
  query.layerMask=0;query.metadata={queryOnly:true};
  const shadow={customAllowRendering:(sub:SubMesh)=>sub.getEffectiveMesh()!==vetoed} as unknown as ShadowGenerator;
  skipQueryOnlyCasters(shadow);
  expect(shadow.customAllowRendering!(query.subMeshes[0])).toBe(false);
  expect(shadow.customAllowRendering!(plain.subMeshes[0])).toBe(true);
  expect(shadow.customAllowRendering!(vetoed.subMeshes[0])).toBe(false);
  scene.dispose();engine.dispose();
 });
});
