import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {thirdPersonWorld,resolveSavedPlayerPose,validPlayerPoint} from '../src/life/thirdPersonWorld';

const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
const zones=['kigali','musanze','kinigi','tiksi_town','tiksi_station','tiksi_tundra'] as const;
describe('delivered OSM building provenance',()=>{
 for(const zone of zones)it(`${zone} preserves source rings and tagged heights and levels`,()=>{
  const country=zone.startsWith('tiksi')?'russia':'rwanda';
  const inventory=read(`data/processed/geo/new-map-buildings/${zone}.json`);
  const source=new Map<string,any>(read(inventory.source).features.map((f:any)=>[f.id,f]));
  const meta=read(`public/assets/${country}/${zone}.json`);
  const world=thirdPersonWorld(inventory.place,meta);
  const built=new Set(meta.source.buildingIds);
  expect(meta.revision).toBe('osm-buildings-v5');
  if(zone==='tiksi_station'||zone==='tiksi_tundra'){
   expect(inventory.authoredFacility).toContain('historical station');
   expect(meta.source.buildingExclusions.map((x:{reason:string})=>x.reason)).toContain('outside_rendered_land_surface');
  }else expect(built.size).toBeGreaterThan(0);
  expect(built.size+meta.source.buildingExclusions.length).toBe(inventory.selected.length);
  for(const row of inventory.selected){
   const original=source.get(row.id)!;
   expect(row.parts.map((p:any)=>p.outer.flat().length)).toEqual(original.outer.map((p:number[][])=>p.slice(0,-1).flat().length));
   for(const [i,part] of row.parts.entries()){
    const points=(ring:number[][])=>ring.map(p=>JSON.stringify(p)).sort();
    expect(points(part.outer)).toEqual(points(original.outer[i].slice(0,-1)));
    const collision=meta.collisionPolygons.filter((p:any)=>p.id.startsWith(`${row.id}-${i}-`)).map((p:any)=>p.ring);
    expect(collision).toEqual(row.near&&built.has(row.id)?part.holes.length?part.roofTriangles:[part.outer]:[]);
   }
   if(original.heightSource==='tag-height')expect(row.heightM).toBe(original.heightM);
   if(row.levelsSource==='osm:building:levels')expect(row.levels).toBe(Number(original.tags['building:levels']));
   if(row.heightSource==='estimated:single-storey')expect(row.levels).toBe(1);
  }
  const solid=meta.collisionPolygons.find((p:any)=>p.ring.some(([x,z]:number[])=>x>world.walkBounds.minX+2&&x<world.walkBounds.maxX-2&&z>world.walkBounds.minZ+2&&z<world.walkBounds.maxZ-2));
  if(solid){
   const [x,z]=solid.ring[0];
   const safe=resolveSavedPlayerPose(world,{position:[x,0,z],target:[x,1,z-1]},{position:meta.spawn,target:meta.lookAt});
   expect(validPlayerPoint(world,safe.position[0],safe.position[2])).toBe(true);
   expect(safe.position).not.toEqual([x,0,z]);
  }
 });
});
