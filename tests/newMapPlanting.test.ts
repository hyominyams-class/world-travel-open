import {describe,it,expect,vi} from 'vitest';
import fs from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {thirdPersonWorld,validPlayerPoint} from '../src/life/thirdPersonWorld';
import {groundHeight} from '../src/life/navigation';
import {rwandaPlaces} from '../src/travel/rwanda/story';
import {russiaPlaces} from '../src/travel/russia/story';
import {newMapPlanting,sampleRoad,segmentDistance} from '../src/travel/newMaps/planting';
import layouts from '../src/travel/newMaps/spatialLayout.json';
import {NewMapScenery} from '../src/travel/newMaps/NewMapScenery';
const worlds=[...rwandaPlaces,...russiaPlaces].map(place=>({place,world:thirdPersonWorld(place,JSON.parse(fs.readFileSync(`public/assets/${place.startsWith('rw')?'rwanda':'russia'}/${place.slice(3)}.json`,'utf8')))}));
describe('new map planting in delivered navigation geometry',()=>{
 for(const {place,world} of worlds)it(`${place} keeps plants grounded and outside usable routes`,()=>{
  const plants=newMapPlanting(place,world),roads=layouts[place].roads.map(r=>({...r,width:r.width+2*(r.sidewalkWidth+.18*(r.sidewalkWidth>0?1:0)),points:sampleRoad(r.points)}));
  expect(plants.length).toBeGreaterThan(10);expect(newMapPlanting(place,world)).toEqual(plants);
  let invalid=0,heightError=0,minimumClearance=Infinity;
  for(const p of plants){if(p.kind!=='tree'&&!validPlayerPoint(world,p.x,p.z))invalid++;heightError=Math.max(heightError,Math.abs(p.y-groundHeight(world,p.z,p.x)));for(const r of roads)for(let i=1;i<r.points.length;i++)minimumClearance=Math.min(minimumClearance,segmentDistance(p.x,p.z,r.points[i-1],r.points[i])-r.width/2);}
  expect(invalid).toBe(0);expect(heightError).toBe(0);expect(minimumClearance).toBeGreaterThanOrEqual(.69999);
 },15_000);
 it('retains essential clusters on Performance, culls distant cells, and releases owned resources',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),{world}=worlds[5];const before={meshes:scene.meshes.length,materials:scene.materials.length};
  const scenery=new NewMapScenery(scene,'ru_tiksi_tundra',world,[]);scenery.update(1,new Vector3(0,2,20),'high');const high=scenery.stats;
  const cells=scenery.meshes.filter(mesh=>mesh.name.startsWith('New map grass cell '));
  const vertices=cells.map(mesh=>mesh.getVertexBuffer('position')?.getBuffer());
  const matrices=cells.map(mesh=>mesh.getVertexBuffer('world0')?.getBuffer());
  expect(vertices.every(Boolean)).toBe(true);expect(matrices.every(Boolean)).toBe(true);
  expect(new Set(vertices).size).toBeLessThan(cells.length);
  expect(new Set(matrices).size).toBe(cells.length);
  expect(new Set(cells.map(mesh=>mesh.geometry?.getIndexBuffer())).size).toBe(cells.length);
  const owner=scene.meshes.find(mesh=>mesh.name.startsWith('Nature ')&&
   cells.some(cell=>cell.getVertexBuffer('position')?.getBuffer()===mesh.getVertexBuffer('position')?.getBuffer()))!;
  const shared=owner.getVertexBuffer('position')!.getWrapperBuffer();
  const borrowed=cells.filter(cell=>cell.getVertexBuffer('position')?.getWrapperBuffer()===shared);
  expect(borrowed.length).toBeGreaterThan(1);
  const rebuild=vi.spyOn(shared,'_rebuild');
  scene._rebuildGeometries();
  expect(rebuild).toHaveBeenCalledTimes(1);
  expect(borrowed.every(cell=>cell.getVertexBuffer('position')?.getBuffer()===owner.getVertexBuffer('position')?.getBuffer())).toBe(true);
  expect(new Set(cells.map(cell=>cell.getVertexBuffer('world0')?.getBuffer())).size).toBe(cells.length);
  rebuild.mockRestore();
  for(const mesh of scenery.meshes.filter(m=>/cell (rock|moss):/.test(m.name))){const normals=mesh.getVerticesData('normal')!;for(let i=0;i<normals.length;i+=3)expect(Math.hypot(normals[i],normals[i+1],normals[i+2])).toBeCloseTo(1,4);expect(normals[normals.length-2]).toBeGreaterThan(.7);}
  const watched=cells.find(mesh=>mesh.isEnabled())!;
  const changed=vi.spyOn(watched,'setEnabled');
  scenery.update(1,new Vector3(0,3,20),'high');
  expect(scenery.stats).toEqual(high);
  expect(changed).not.toHaveBeenCalled();
  scenery.update(1,new Vector3(.001,3,20),'high');
  expect(changed).not.toHaveBeenCalled();
  scenery.update(0,new Vector3(.001,3,20),'standard');expect(scenery.stats.visibleInstances).toBeLessThanOrEqual(high.visibleInstances);expect(scenery.stats.visibleInstances).toBeGreaterThan(0);
  changed.mockRestore();
  scenery.update(1,new Vector3(1000,2,1000),'standard');expect(scenery.stats.visibleCells).toBe(0);
  scenery.dispose();scenery.dispose();expect(scene.meshes.length).toBe(before.meshes);expect(scene.materials.length).toBe(before.materials);scene.dispose();engine.dispose();
 });
});
