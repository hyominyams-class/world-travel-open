import { describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/instancedMesh';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { ThirdPersonPlayer, cameraMovement, shortestAngle } from '../src/life/ThirdPersonPlayer';
import { nextThirdPerson } from '../src/life/thirdPersonProgress';
import { newTrip } from '../src/life/state';
import type { LifeState, Place } from '../src/life/state';
import { resolvePlayerSpawn, thirdPersonWorld, validPlayerPoint } from '../src/life/thirdPersonWorld';
import { findRoute, getDestination } from '../src/life/navigation';
import { readFileSync } from 'node:fs';
import { loadPlayerAvatar, playerAvatars, savePlayerAvatar } from '../src/life/playerAvatar';

describe('temporary player avatars',()=>{
  it('uses the woman and migrates a legacy male preference without touching progress',()=>{
    expect(Object.keys(playerAvatars)).toEqual(['woman']);
    for(const avatar of Object.values(playerAvatars)){
      const bytes=readFileSync(`public${avatar.url}`);
      const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
      expect(gltf.skins).toHaveLength(1);
      expect(gltf.meshes).toHaveLength(1);
      expect(gltf.animations.map((a:{name:string})=>a.name)).toEqual(expect.arrayContaining(Object.values(avatar.motions)));
    }
    const values=new Map<string,string>();
    const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};
    expect(loadPlayerAvatar(storage)).toBe('woman');
    expect(savePlayerAvatar(storage,'man')).toBe(true);
    expect(loadPlayerAvatar(storage)).toBe('woman');
    values.set('seoul.player.avatar.v1','man');
    values.set('travel-progress','keep-me');
    expect(loadPlayerAvatar(storage)).toBe('woman');
    expect(values.get('travel-progress')).toBe('keep-me');
  });
});

describe('third person movement and camera',()=>{
  it('keeps the player mesh list independent of Babylon light array hooks',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);
    const camera=new UniversalCamera('camera',Vector3.Zero(),scene);
    const light=new DirectionalLight('sun',new Vector3(0,-1,0),scene);
    const shadow=new ShadowGenerator(128,light);
    const player=new ThirdPersonPlayer(scene,camera,'library',shadow);
    const replacement=MeshBuilder.CreateBox('replacement',{},scene);
    player.meshes.splice(0,player.meshes.length,replacement);
    expect(player.meshes).toEqual([replacement]);
    player.dispose();scene.dispose();engine.dispose();
  });
  it('uses the camera direction without accelerating diagonals',()=>{
    expect(cameraMovement(0,1,0)).toEqual({x:0,z:-1});
    expect(cameraMovement(Math.PI/2,1,0).x).toBeCloseTo(1);
    const diagonal=cameraMovement(1,1,1);expect(Math.hypot(diagonal.x,diagonal.z)).toBeCloseTo(1);
    expect(shortestAngle(Math.PI-.01,-Math.PI+.01)).toBeCloseTo(.02);
  });
  it('keeps library walls opaque and the camera inside windows and ceiling',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
    const camera=new UniversalCamera('library camera',Vector3.Zero(),scene);scene.activeCamera=camera;
    const light=new DirectionalLight('sun',new Vector3(0,-1,0),scene),shadow=new ShadowGenerator(32,light);
    const player=new ThirdPersonPlayer(scene,camera,'library',shadow);player.reset(Vector3.Zero(),[0,1,-4]);
    const wall=MeshBuilder.CreateBox('Library front wall',{width:10,height:4,depth:.2},scene);wall.position.set(0,2,2);wall.computeWorldMatrix(true);
    const room={minX:-5.15,maxX:5.15,minZ:-4.25,maxZ:4.25,ceilingY:3.6};
    player.updateCamera(.1,new Set([wall.uniqueId]),()=>0,room);
    expect(wall.visibility).toBe(1);expect(camera.position.z).toBeLessThan(1.9);
    player.distance=10;
    for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5])for(const pitch of [-.2,.4,1.05]){
      player.yaw=yaw;player.pitch=pitch;
      for(let frame=0;frame<90;frame++)player.updateCamera(1/60,new Set(),()=>0,room);
      expect(camera.position.x).toBeGreaterThanOrEqual(-4.98);expect(camera.position.x).toBeLessThanOrEqual(4.98);
      expect(camera.position.z).toBeGreaterThanOrEqual(-4.08);expect(camera.position.z).toBeLessThanOrEqual(4.08);
      expect(camera.position.y).toBeLessThanOrEqual(3.401);expect(wall.visibility).toBe(1);
    }
    player.dispose();scene.dispose();engine.dispose();
  });
  it('uses an unobstructed eye-level viewing position at the observatory window',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
    const camera=new UniversalCamera('window',Vector3.Zero(),scene);scene.activeCamera=camera;
    const light=new DirectionalLight('sun',new Vector3(0,-1,0),scene),shadow=new ShadowGenerator(32,light);
    const player=new ThirdPersonPlayer(scene,camera,'observatory',shadow);
    player.reset(new Vector3(0,0,-10.7),[0,-100,-220]);player.updateCamera(1/60,new Set(),()=>0,{minX:-3.7,maxX:3.7,minZ:-11.05,maxZ:-8.1,ceilingY:3.4});
    expect(camera.position.y).toBeCloseTo(1.6);expect(camera.position.z).toBeCloseTo(-10.7);
    expect(player.meshes.every(m=>!m.isVisible)).toBe(true);expect(player.position.y).toBe(0);
    player.dispose();scene.dispose();engine.dispose();
  });
  it('retains late transform updates in accelerated camera contacts',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
    const camera=new UniversalCamera('late transform',Vector3.Zero(),scene);scene.activeCamera=camera;
    const light=new DirectionalLight('sun',new Vector3(0,-1,0),scene),shadow=new ShadowGenerator(32,light);
    const player=new ThirdPersonPlayer(scene,camera,'cityhall',shadow);player.reset(Vector3.Zero(),[0,1,-4]);player.yaw=0;player.pitch=0;
    const wall=MeshBuilder.CreateBox('moving wall',{width:10,height:6,depth:.1},scene);wall.position.set(0,3,20);wall.computeWorldMatrix(true);
    wall.position.z=3;
    expect(wall.isSynchronized()).toBe(false);
    player.updateCamera(.1,new Set([wall.uniqueId]),()=>0,undefined,(ray,mesh)=>{mesh.computeWorldMatrix(true);return ray.intersectsMesh(mesh,false);});
    expect(camera.position.z).toBeLessThan(2.95);
    player.dispose();scene.dispose();engine.dispose();
  });
  it('orbits without moving the actor and retracts before a wall',()=>{
    const engine=new NullEngine();const scene=new Scene(engine);scene.useRightHandedSystem=true;
    const camera=new UniversalCamera('test',Vector3.Zero(),scene);scene.activeCamera=camera;
    const light=new DirectionalLight('sun',new Vector3(0,-1,0),scene);const shadow=new ShadowGenerator(32,light);
    const player=new ThirdPersonPlayer(scene,camera,'cityhall',shadow);player.reset(Vector3.Zero(),[0,1,-4]);
    player.updateCamera(.1,new Set());const before=player.position.clone();player.orbit(80,0);player.updateCamera(.1,new Set());
    expect(player.position.equals(before)).toBe(true);expect(camera.position.subtract(before).length()).toBeGreaterThan(2);
    expect(player.getPose().position).toEqual([0,1.45,0]);expect(player.getPose().position).not.toEqual(camera.position.asArray());
    player.yaw=0;const wall=MeshBuilder.CreateBox('wall',{width:10,height:5,depth:.1},scene);wall.position.set(0,2,2);wall.computeWorldMatrix(true);
    player.updateCamera(.1,new Set([wall.uniqueId]));expect(camera.position.z).toBeLessThan(1.95);expect(player.position.equals(before)).toBe(true);
    player.animate(.1,{x:2,z:0},false,false);expect(player.root.rotation.y).toBeLessThan(0);
    player.dispose();
    wall.name='Room front wall';
    const indoor=new ThirdPersonPlayer(scene,camera,'apartment',shadow);indoor.reset(Vector3.Zero(),[0,1,-4]);
    indoor.updateCamera(.1,new Set([wall.uniqueId]));expect(wall.visibility).toBe(1);expect(camera.position.z).toBeLessThan(1.95);
    indoor.yaw=Math.PI;indoor.updateCamera(.1,new Set([wall.uniqueId]));expect(wall.visibility).toBe(1);
    const template=MeshBuilder.CreateBox('Clock template',{width:.6,height:.8,depth:.08},scene);template.isVisible=false;
    const clock=template.createInstance('Scenery wall-clock regression');clock.position.set(0,1.8,2);clock.computeWorldMatrix(true);
    indoor.yaw=0;indoor.updateCamera(.1,new Set([clock.uniqueId]));expect(clock.visibility).toBe(1);expect(clock.isVisible).toBe(true);expect(camera.position.z).toBeLessThan(2);
    indoor.pitch=-.2;indoor.updateCamera(.1,new Set(),()=>1.5);expect(camera.position.y).toBeGreaterThanOrEqual(1.82);
    wall.position.z=.65;wall.computeWorldMatrix(true);indoor.yaw=0;indoor.pitch=.2;
    indoor.updateCamera(.1,new Set([wall.uniqueId]));
    expect(wall.visibility).toBe(1);expect(indoor.meshes.every(m=>!m.isVisible)).toBe(true);
    indoor.yaw=Math.PI;for(let i=0;i<90;i++)indoor.updateCamera(1/60,new Set([wall.uniqueId]));
    expect(indoor.meshes.every(m=>m.isVisible)).toBe(true);
    indoor.dispose();scene.dispose();engine.dispose();
  },20000);
  it('keeps the first-person lens separate from the saved anchor and restores look elevation',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
    const camera=new UniversalCamera('eyes',Vector3.Zero(),scene);scene.activeCamera=camera;
    const light=new DirectionalLight('sun',new Vector3(0,-1,0),scene);
    const player=new ThirdPersonPlayer(scene,camera,'cafe',new ShadowGenerator(32,light),true);
    const feet=new Vector3(2,0,-3);
    player.reset(feet,[2,1.6,-4]);
    player.orbit(120,160);
    const saved=player.getPose(),yaw=player.yaw,pitch=player.pitch;
    player.setTravelPose(undefined,true,1,1,.45);
    player.frameFirstPerson(.86);
    expect(camera.position.x).toBe(2);
    expect(camera.position.y).toBeCloseTo(1.26);
    expect(camera.position.z).toBe(-3);
    expect(player.meshes.every(mesh=>!mesh.isVisible)).toBe(true);
    expect(saved.position).toEqual([2,1.45,-3]);
    player.setTravelPose(undefined,false);
    player.reset(feet,saved.target,true);
    player.frameFirstPerson(.86);
    expect(camera.position.asArray()).toEqual([2,1.6,-3]);
    expect(player.yaw).toBeCloseTo(yaw,10);
    expect(player.pitch).toBeCloseTo(pitch,10);
    player.dispose();scene.dispose();engine.dispose();
  });
  it('smooths a step in the lens without changing traversal or the saved anchor',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
    const camera=new UniversalCamera('eyes',Vector3.Zero(),scene);scene.activeCamera=camera;
    const light=new DirectionalLight('sun',new Vector3(0,-1,0),scene);
    const player=new ThirdPersonPlayer(scene,camera,'namsan',new ShadowGenerator(32,light),true);
    player.reset(Vector3.Zero(),[0,1.6,-1]);
    player.position.set(1,.18,-1);
    player.updateFirstPersonGroundHeight(1/60);
    player.frameFirstPerson(.86);
    expect(camera.position.x).toBe(1);
    expect(camera.position.z).toBe(-1);
    expect(camera.position.y).toBeGreaterThan(1.6);
    expect(camera.position.y).toBeLessThan(1.78);
    expect(player.getPose().position).toEqual([1,1.63,-1]);
    for(let frame=0;frame<30;frame++)player.updateFirstPersonGroundHeight(1/60);
    player.frameFirstPerson(.86);
    expect(camera.position.y).toBeCloseTo(1.78,4);
    player.position.y=.36;
    player.updateFirstPersonGroundHeight(0);
    player.frameFirstPerson(.86);
    expect(camera.position.y).toBeCloseTo(1.96);
    player.dispose();scene.dispose();engine.dispose();
  });
});

describe('equipment-free transition',()=>{
  it('continues after observing rain without pretending to use an umbrella',()=>{
    const initial=newTrip('summer_shower');
    const state:LifeState={...initial,stage:'library_exit_rain',pack:{water:true,umbrella:true,cap:false},weather:{...initial.weather,started:true,phase:'shower'}};
    const result=nextThirdPerson(state);expect(result.stage).toBe('return_point');expect(result.umbrellaPracticed).toBe(false);expect(result.umbrellaOpen).toBe(false);expect(result.pack).toEqual(state.pack);
    expect(nextThirdPerson({...state,weather:{...state.weather,phase:'clouding'}}).stage).toBe('library_exit_rain');
  });
  it('resumes a saved shop stage without requiring a deferred wearable',()=>{
    const state:LifeState={...newTrip('summer'),stage:'shop_purchase'};
    const result=nextThirdPerson(state);expect(result.stage).toBe('return_point');expect(result.pack.umbrella).toBe(false);
  });
});

describe('asset placement and grounded spawns',()=>{
  const metadata=(place:Place)=>JSON.parse(readFileSync(new URL(`../public/assets/life/${place}.json`,import.meta.url),'utf8'));
  it('uses the enlarged room and explicit furniture collisions',()=>{
    const meta=metadata('apartment'),world=thirdPersonWorld('apartment',meta);
    const bytes=readFileSync(new URL('../public'+meta.glb,import.meta.url));
    const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    const floor=gltf.meshes.find((m:{name:string})=>m.name==='Room floor');
    expect(floor).toBeDefined();
    const bounds=gltf.accessors[floor.primitives[0].attributes.POSITION];
    expect(bounds.max[0]-bounds.min[0]).toBeCloseTo(7.4);
    expect(bounds.max[2]-bounds.min[2]).toBeCloseTo(8.2);
    expect(gltf.nodes.some((n:{name:string})=>n.name==='Room side wall -3.7')).toBe(true);
    expect(world.walkBounds.maxX-world.walkBounds.minX).toBeGreaterThan(6.8);
    expect(world.walkBounds.maxZ-world.walkBounds.minZ).toBeGreaterThan(7.5);
    expect(validPlayerPoint(world,0,0)).toBe(true);
    expect(validPlayerPoint(world,2.6,-1.3)).toBe(false);
  });
  it.each(['apartment','cityhall','library','convenience','myeongdong','cafe','namsan','observatory'] as Place[])('has a traversable spawn in %s',place=>{
    const meta=metadata(place),world=thirdPersonWorld(place,meta);const initial=meta.views?.[0]?.position??meta.spawn??[0,1.45,0];
    const point=resolvePlayerSpawn(world,initial,initial);expect(validPlayerPoint(world,point[0],point[2])).toBe(true);
  });
  it.each([['cityhall','plaza_outbound','summer_shower'],['myeongdong','myeongdong_walk','monsoon_day'],['namsan','namsan_walk','autumn_cool']] as const)('keeps the main route open in %s',(place,stage,scenario)=>{
    const meta=metadata(place),world=thirdPersonWorld(place,meta);const initial=meta.views?.[0]?.position??meta.spawn;
    const start=resolvePlayerSpawn(world,initial,initial);const state:LifeState={...newTrip(scenario),stage};const dest=getDestination(state,place)!;
    expect(findRoute(world,start,dest.position).length).toBeGreaterThan(1);
  });
});
