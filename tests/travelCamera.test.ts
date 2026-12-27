import {it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Ray} from '@babylonjs/core/Culling/ray';
import {cityhallCameraColliders} from '../src/life/cameraCollision';
import {travelColliders} from '../src/travel/layout';
it('blocks the follow camera before it enters the truck through the open service window',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
 const proxies=cityhallCameraColliders(scene,{floorY:.14,walkBounds:{minX:-180,maxX:180,minZ:-190,maxZ:190},colliders:travelColliders('gangnam'),collisionPolygons:[]},'gangnam');
 const ids=new Set(proxies.map(m=>m.uniqueId));const origin=new Vector3(-48.8,1.42,-17.07),direction=new Vector3(-.6,.12,-.8).normalize();
 const hit=scene.pickWithRay(new Ray(origin,direction,5.8),mesh=>ids.has(mesh.uniqueId)&&mesh.isEnabled()&&mesh.isVisible);
 expect(hit?.hit).toBe(true);expect(hit!.distance).toBeLessThan(5.8);expect(hit!.distance).toBeGreaterThan(1);
 const camera=origin.add(direction.scale(hit!.distance-.22));expect(camera.x).toBeGreaterThan(-51.825);
 expect(proxies.every(m=>m.layerMask===0)).toBe(true);
 scene.dispose();engine.dispose();
});

import {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {ThirdPersonPlayer} from '../src/life/ThirdPersonPlayer';
it('never treats the player clothing as a wall even if registered among scene blockers',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),camera=new UniversalCamera('camera',Vector3.Zero(),scene);
 const player=new ThirdPersonPlayer(scene,camera,'gangnam',{addShadowCaster:()=>{}} as unknown as ShadowGenerator);
 const coat=MeshBuilder.CreateBox('Travel coat',{width:1.5,height:2,depth:1.5},scene);coat.parent=player.root;coat.position.y=1;coat.material=new StandardMaterial('cloth',scene);coat.computeWorldMatrix(true);
 player.updateCamera(1,new Set([coat.uniqueId]),()=>0);
 expect(camera.position.subtract(player.position).length()).toBeGreaterThan(5);
 expect(coat.isVisible).toBe(true);expect(player.meshes.some(m=>m.isVisible)).toBe(true);
 player.dispose();scene.dispose();engine.dispose();
});
