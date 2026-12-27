import {describe,it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {Skeleton} from '@babylonjs/core/Bones/skeleton';
import {Bone} from '@babylonjs/core/Bones/bone';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {ThirdPersonPlayer} from '../src/life/ThirdPersonPlayer';
import {perfFlagDefaults,perfFlags} from '../src/life/perfFlags';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {FirstPersonGarmentClip} from '../src/life/FirstPersonGarmentClip';
import type {UniformBuffer} from '@babylonjs/core/Materials/uniformBuffer';
import {gizaRestSeat,siwaWeaveSeat} from '../src/travel/egypt/gizaLayout';

// The arm geometry is hidden by default (`firstPersonHands`); these fixtures exercise the path that draws it.
function fixture(firstPerson=true,hands=true){
 perfFlags().firstPersonHands=hands;
 const engine=new NullEngine(),scene=new Scene(engine),camera=new UniversalCamera('camera',Vector3.Zero(),scene);
 const light=new DirectionalLight('sun',new Vector3(0,-1,0),scene),shadow=new ShadowGenerator(32,light);
 const player=new ThirdPersonPlayer(scene,camera,'library',shadow,firstPerson);
 function source(){
  const mesh=new Mesh('skin',scene);mesh.parent=player.root;
  const skeleton=new Skeleton('skin rig','skin rig',scene);new Bone('LeftHand',skeleton);new Bone('RightHand',skeleton);mesh.skeleton=skeleton;
  const data=new VertexData();data.positions=[-1,0,0,0,1,0,0,0,0,1,0,0,1,1,0,2,0,0];data.indices=[0,1,2,3,4,5];
  data.matricesIndices=[0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0];data.matricesWeights=Array.from({length:24},(_,i)=>i%4===0?1:0);data.applyToMesh(mesh);
  player.meshes.push(mesh);return mesh;
 }
 const arms=()=>scene.meshes.filter(m=>m.name.startsWith('First person '));
 return {scene,camera,player,source,arms,dispose(){player.dispose();scene.dispose();engine.dispose();}};
}
describe('first-person preparation',()=>{
 it('registers sleeve shader hooks before constructor options are available',()=>{
  const f=fixture();try{
   const material=new PBRMaterial('base clothes',f.scene);
   const clip=new FirstPersonGarmentClip(material,f.player.rigNodes,false,true,.08);
   expect(material.pluginManager?.getPlugin('FirstPersonGarmentClip')).toBe(clip);
   // A missing varying hook or a constructor exception hides the whole hand in the app.
   const hooks=(material.pluginManager as unknown as {_codeInjectionPoints:Record<string,Record<string,unknown>>})._codeInjectionPoints;
   expect(hooks.vertex).toHaveProperty('CUSTOM_VERTEX_DEFINITIONS');
   expect(hooks.vertex).toHaveProperty('CUSTOM_VERTEX_MAIN_BEGIN');
   expect(hooks.vertex).toHaveProperty('CUSTOM_VERTEX_UPDATE_WORLDPOS');
   expect(hooks.fragment).toHaveProperty('CUSTOM_FRAGMENT_DEFINITIONS');
   expect(hooks.fragment).toHaveProperty('CUSTOM_FRAGMENT_UPDATE_ALBEDO');
   expect(clip.getCustomCode('fragment')?.CUSTOM_FRAGMENT_MAIN_BEGIN).toContain('> 0.08');
   const coat=new FirstPersonGarmentClip(new PBRMaterial('coat',f.scene),f.player.rigNodes);
   expect(coat.getCustomCode('fragment')?.CUSTOM_FRAGMENT_MAIN_BEGIN).toContain('> 0.10');
  }finally{f.dispose();}
 });
 it('enables the original summer sleeve only for the fitted base material',()=>{
  const f=fixture();try{
   const fitted=new FirstPersonGarmentClip(new PBRMaterial('summer',f.scene),f.player.rigNodes,false,true,.08,true);
   const coat=new FirstPersonGarmentClip(new PBRMaterial('coat',f.scene),f.player.rigNodes);
   const glove=new FirstPersonGarmentClip(new PBRMaterial('glove',f.scene),f.player.rigNodes,true);
   const values=new Map<string,number>();
   const buffer={updateFloat:(name:string,value:number)=>values.set(name,value),updateVector3:()=>{}} as unknown as UniformBuffer;
   for(const clip of [fitted,coat,glove]){
    clip.fpClip=true;clip.baseSleeve=true;clip.bindForSubMesh(buffer);
    expect(values.get('fpClip')).toBe(1);expect(values.get('fpBaseSleeve')).toBe(clip===fitted?1:0);
    clip.baseSleeve=false;clip.bindForSubMesh(buffer);expect(values.get('fpBaseSleeve')).toBe(0);
    clip.fpClip=false;clip.bindForSubMesh(buffer);expect(values.get('fpClip')).toBe(0);
   }
   const vertex=fitted.getCustomCode('vertex')!.CUSTOM_VERTEX_UPDATE_WORLDPOS;
   const fragment=fitted.getCustomCode('fragment')!;
   expect(vertex).toContain('fpClip > 0.5 && fpBaseSleeve > 0.5');
   expect(vertex).toContain('!(abs(vGarmentRestPosition.x) > 0.174');
   expect(vertex).not.toContain('vNormalW');
   expect(fragment.CUSTOM_FRAGMENT_MAIN_BEGIN).toContain('fpBaseSleeve > 0.5 ? 0.060 : 0.08');
   expect(fragment.CUSTOM_FRAGMENT_MAIN_BEGIN).not.toContain('along < 0.46');
   expect(fragment.CUSTOM_FRAGMENT_MAIN_BEGIN).toContain('gl_FragCoord.xy');
   expect(fragment.CUSTOM_FRAGMENT_UPDATE_ALBEDO).toContain('!gl_FrontFacing');
   expect(coat.getCustomCode('fragment')!.CUSTOM_FRAGMENT_MAIN_BEGIN).toContain('along > sleeveReveal');
   expect(glove.getCustomCode('fragment')!.CUSTOM_FRAGMENT_MAIN_BEGIN).not.toContain('along >');
  }finally{f.dispose();}
 });
 it('prepares hidden arms once, preserving source geometry, rig and display selection',()=>{
  const f=fixture();try{
   const source=f.source(),indices=Array.from(source.getIndices()!);
   f.player.prepareFirstPersonHands();const arms=f.arms();expect(arms).toHaveLength(2);
   expect(arms.every(m=>!m.isVisible&&m.skeleton===source.skeleton)).toBe(true);
   expect(Array.from(source.getIndices()!)).toEqual(indices);expect(source.getTotalVertices()).toBe(6);
   expect(arms.map(m=>m.getTotalVertices())).toEqual([3,3]);
   f.player.prepareFirstPersonHands();f.player.setFirstPersonHands(true,false);
   expect(f.arms()).toEqual(arms);expect(arms.map(m=>m.isVisible)).toEqual([true,false]);
   source.setEnabled(false);f.player.setFirstPersonHands(true,true);expect(arms.every(m=>!m.isVisible)).toBe(true);
   source.setEnabled(true);f.player.setFirstPersonHands(false,true);expect(arms.map(m=>m.isVisible)).toEqual([false,true]);
   f.player.setFirstPersonHands(true,true,new Set([source]));expect(arms.every(m=>!m.isVisible)).toBe(true);expect(source.isEnabled()).toBe(true);
   f.player.setFirstPersonHands(false,true);expect(arms.map(m=>m.isVisible)).toEqual([false,true]);
   f.player.setFirstPersonHands(false,false);expect(arms.every(m=>!m.isVisible)).toBe(true);
   f.player.dispose();expect(arms.every(m=>m.isDisposed())).toBe(true);
   const count=f.scene.meshes.length;f.player.prepareFirstPersonHands();f.player.setFirstPersonHands(true,true);expect(f.scene.meshes.length).toBe(count);
  }finally{f.dispose();}
 });
 it('retains lazy preparation for later equipment without recreating existing arms',()=>{
  const f=fixture();try{
   f.source();f.player.prepareFirstPersonHands();const original=f.arms();f.source();f.player.setFirstPersonHands(true,true);
   expect(f.arms()).toHaveLength(4);expect(f.arms().slice(0,2)).toEqual(original);
  }finally{f.dispose();}
 });
 it('adds no arm geometry to third-person scenes',()=>{
  const f=fixture(false);try{f.source();f.player.prepareFirstPersonHands();f.player.setFirstPersonHands(true,true);expect(f.arms()).toHaveLength(0);}finally{f.dispose();}
 });
 it.each([
  {name:'Giza rest',position:gizaRestSeat.position,height:gizaRestSeat.height,eye:1.35,target:new Vector3(-90,70,-308)},
  {name:'Cairo meal',position:[-7,0,-6],height:.49,eye:1.30,target:new Vector3(-7.9,.74,-6)},
  {name:'Siwa weave',position:siwaWeaveSeat.position,height:siwaWeaveSeat.height,eye:1.26,target:new Vector3(25.70,.70,-37.15)},
 ])('keeps the seated eye and gaze for $name, then restores standing',({position,height,eye,target})=>{
  const f=fixture();try{
   f.player.position.copyFromFloats(position[0],position[1],position[2]);
   for(const blend of [.25,.5,1]){
    f.player.setTravelPose(undefined,true,1,blend,height);
    f.player.frameFirstPerson(.78,target,undefined,100);
    expect(f.camera.position.y).toBeCloseTo(1.60+(eye-1.60)*blend,6);
    const expected=target.subtract(f.camera.position).normalize();
    expect(Vector3.Distance(f.camera.getForwardRay().direction,expected)).toBeLessThan(3e-4);
    expect(f.camera.fov).toBe(.78);
   }
   f.player.setTravelPose(undefined,false);f.player.frameFirstPerson(.78);
   expect(f.camera.position.y).toBeCloseTo(1.60,6);expect(f.camera.fov).toBe(.78);
  }finally{f.dispose();}
 });
});

it('keeps first-person arms hidden and unbuilt by default',()=>{
 expect(perfFlagDefaults.firstPersonHands).toBe(false);
 const f=fixture(true,false);try{
  f.source();f.player.prepareFirstPersonHands();f.player.setFirstPersonHands(true,true);
  expect(f.arms()).toHaveLength(0);expect(f.player.firstPersonHandsShown).toBe(false);
 }finally{f.dispose();perfFlags().firstPersonHands=perfFlagDefaults.firstPersonHands;}
});
