import {it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {StormSheets} from '../src/travel/StormSheets';
import type {NavWorld} from '../src/life/navigation';
import {readFileSync} from 'node:fs';
it('keeps storm layers bounded at every quality and releases owned resources',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine),camera=new FreeCamera('eye',new Vector3(0,1.6,0),scene);
 const world=JSON.parse(readFileSync('public/assets/russia/tiksi_town.json','utf8')) as NavWorld;
 const before=scene.meshes.length,storm=new StormSheets(scene,world,'ru_tiksi_town'),mesh=scene.getMeshByName('RU windblown snow clouds')!;
 for(const [quality,count]of [['standard',44],['high',72]] as const){storm.update(.8,camera,.016,quality);expect(mesh.subMeshes[0].indexCount).toBe(count*6);expect(mesh.isEnabled()).toBe(true);}
 storm.update(0,camera,0,'high');expect(mesh.isEnabled()).toBe(false);
 storm.dispose();expect(scene.meshes.length).toBe(before);scene.dispose();engine.dispose();
});
