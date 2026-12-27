import { expect,it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Ray } from '@babylonjs/core/Culling/ray';
import { cityhallCameraColliders, indoorCameraColliders, foliageCameraColliders,forestBarkCameraMeshes } from '../src/life/cameraCollision';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';

it('registers bark before LOD activation, excluding leaves and lower detail models',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
 const bark=MeshBuilder.CreatePlane('bark',{size:1},scene),leaves=MeshBuilder.CreatePlane('leaves',{size:1},scene);
 bark.position.set(-2,0,3);leaves.position.set(2,0,3);bark.material=new StandardMaterial('SG bark-model',scene);leaves.material=new StandardMaterial('SG foliage',scene);
 const lower=bark.clone('tree LOD1_primitive0')!;bark.name='tree LOD0_primitive0';bark.setEnabled(false);
 const selected=forestBarkCameraMeshes([bark,leaves,lower]);expect(selected).toEqual([bark]);bark.setEnabled(true);bark.computeWorldMatrix(true);
 const ids=new Set(selected.map(m=>m.uniqueId));
 expect(scene.pickWithRay(new Ray(new Vector3(-2,0,0),new Vector3(0,0,1),5),m=>ids.has(m.uniqueId))?.hit).toBe(true);
 expect(scene.pickWithRay(new Ray(new Vector3(2,0,0),new Vector3(0,0,1),5),m=>ids.has(m.uniqueId))?.hit).toBe(false);
 scene.dispose();engine.dispose();
});

it('uses bounded Giza solids for the resting canopy and shelter, without visible proxy geometry',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;scene.activeCamera=new UniversalCamera('camera',new Vector3(21,1.5,60),scene);
 const proxies=cityhallCameraColliders(scene,{floorY:0,walkBounds:{minX:-260,maxX:170,minZ:-150,maxZ:150},colliders:[{x:16,z:64,width:.16,depth:.16},{x:31,z:59,width:2.1,depth:.6},{x:-20,z:-68,width:16,depth:.3}],collisionPolygons:[]},'eg_giza');
 const ids=new Set(proxies.map(p=>p.uniqueId));
 const hit=scene.pickWithRay(new Ray(new Vector3(-20,1.5,-65),new Vector3(0,0,-1),5),m=>ids.has(m.uniqueId));expect(hit?.hit).toBe(true);
 expect(proxies[0].getBoundingInfo().boundingBox.maximumWorld.y).toBeCloseTo(3.05);expect(proxies[1].getBoundingInfo().boundingBox.maximumWorld.y).toBeCloseTo(.9);
 scene.render();expect(scene.getActiveMeshes().data.slice(0,scene.getActiveMeshes().length).some(m=>ids.has(m.uniqueId))).toBe(false);expect(proxies.reduce((n,m)=>n+m.getTotalIndices()/3,0)).toBe(36);
 scene.dispose();engine.dispose();
});

it('blocks a camera ray with navigation solids without drawing them',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
  scene.activeCamera=new UniversalCamera('camera',new Vector3(0,1.5,0),scene);
  const proxies=cityhallCameraColliders(scene,{floorY:.14,walkBounds:{minX:-10,maxX:10,minZ:-10,maxZ:10},colliders:[{x:0,z:3,width:4,depth:.1}],collisionPolygons:[]});
  const ids=new Set(proxies.map(p=>p.uniqueId));
  const hit=scene.pickWithRay(new Ray(new Vector3(0,1.5,0),new Vector3(0,0,1),5),m=>ids.has(m.uniqueId)&&m.isVisible&&m.isEnabled());
  expect(hit?.hit).toBe(true);expect(hit?.distance).toBeCloseTo(2.95);
  scene.render();expect(scene.getActiveMeshes().data.slice(0,scene.getActiveMeshes().length).some(m=>ids.has(m.uniqueId))).toBe(false);
  scene.dispose();engine.dispose();
});

it('uses room furniture and wall proxies at their real heights without drawing them',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
  scene.activeCamera=new UniversalCamera('camera',new Vector3(0,1.5,0),scene);
  const proxies=indoorCameraColliders(scene,{floorY:0,walkBounds:{minX:-4,maxX:4,minZ:-5,maxZ:5},colliders:[
    {x:-3.52,z:0,width:.58,depth:6.75},{x:0,z:2,width:.7,depth:.67},{x:2.25,z:0,width:1.16,depth:5.75}
  ],collisionPolygons:[]},'cafe');
  const ids=new Set(proxies.map(m=>m.uniqueId));
  const hit=(origin:Vector3,direction:Vector3)=>scene.pickWithRay(new Ray(origin,direction,5),m=>ids.has(m.uniqueId)&&m.isVisible&&m.isEnabled());
  expect(hit(new Vector3(0,1.5,0),new Vector3(-1,0,0))?.hit).toBe(true);
  expect(hit(new Vector3(0,.8,0),new Vector3(0,0,1))?.hit).toBe(true);
  expect(hit(new Vector3(0,1.5,0),new Vector3(0,0,1))?.hit).toBe(false);
  scene.render();expect(scene.getActiveMeshes().data.slice(0,scene.getActiveMeshes().length).some(m=>ids.has(m.uniqueId))).toBe(false);
  scene.dispose();engine.dispose();
});

it('ignores grouping nodes when measuring a placed scenery hierarchy',async()=>{
  const {TransformNode}=await import('@babylonjs/core/Meshes/transformNode');
  const {MeshBuilder}=await import('@babylonjs/core/Meshes/meshBuilder');
  const {sceneryLayout}=await import('../src/life/sceneryLayout');
  const engine=new NullEngine(),scene=new Scene(engine),placement=sceneryLayout('cityhall')[0];
  const root=new TransformNode('placement',scene);root.metadata={assetId:placement.asset};root.position.set(placement.x,0,placement.z);
  const group=new TransformNode('nested group',scene);group.parent=root;
  const mesh=MeshBuilder.CreateBox('visible solid',{size:1},scene);mesh.parent=group;mesh.position.y=.5;
  const proxies=cityhallCameraColliders(scene,{floorY:0,walkBounds:{minX:-100,maxX:100,minZ:-100,maxZ:100},colliders:[{x:placement.x,z:placement.z,width:1,depth:1}],collisionPolygons:[]});
  expect(proxies).toHaveLength(1);expect(proxies[0].getBoundingInfo().boundingBox.extendSize.y).toBeCloseTo(.5);
  scene.dispose();engine.dispose();
});

it('stops the follow camera before the visible canopy while leaving the foliage rendered',async()=>{
 const {MeshBuilder}=await import('@babylonjs/core/Meshes/meshBuilder');
 const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
 scene.activeCamera=new UniversalCamera('camera',new Vector3(2.7,1.5,-7),scene);
 const leaf=MeshBuilder.CreateBox('Scenery multi-stem-tree 5 multi-stem-tree__Leaf',{width:2.6,height:2.3,depth:2.6},scene);leaf.position.set(3.6,1.9,-4);leaf.computeWorldMatrix(true);
 const bark=MeshBuilder.CreateBox('Scenery fan-leaf-tree 4 fan-leaf-tree__Bark',{size:.3},scene);
 const proxies=foliageCameraColliders(scene,[leaf,bark]);expect(proxies).toHaveLength(1);
 const ids=new Set(proxies.map(m=>m.uniqueId));const ray=new Ray(new Vector3(2.7,1.5,-7),new Vector3(0,0,1),4);
 const hit=scene.pickWithRay(ray,m=>ids.has(m.uniqueId));expect(hit?.hit).toBe(true);expect(hit!.distance).toBeLessThan(1.6);
 scene.render();expect(leaf.isEnabled()).toBe(true);expect(scene.getActiveMeshes().data.slice(0,scene.getActiveMeshes().length).some(m=>ids.has(m.uniqueId))).toBe(false);
 scene.dispose();engine.dispose();
});
