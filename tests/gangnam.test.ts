import {describe,it,expect} from 'vitest';
import {missing} from './localSources';
import {readFileSync} from 'node:fs';
import {newTrip} from '../src/life/state';
import {findRoute,getDestination} from '../src/life/navigation';
import {thirdPersonWorld,resolvePlayerSpawn,validPlayerPoint} from '../src/life/thirdPersonWorld';
const read=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
describe('OSM Gangnam integration',()=>{
 it.skipIf(missing('public/assets/life/gangnam-hero-v2/hero.json'))('registers three differentiated, OSM-linked storefronts and directional lights',()=>{
  const hero=read('public/assets/life/gangnam-hero-v2/hero.json');
  expect(new Set(hero.shops.map((s:any)=>s.style)).size).toBe(3);
  for(const shop of hero.shops){expect(shop.osm).toMatch(/^way\//);expect(shop.frontageWidth).toBeGreaterThan(5);}
  for(const light of hero.lights){expect(light.position).toHaveLength(3);expect(light.target).toHaveLength(3);expect(light.range).toBeGreaterThan(0);}
 });
 it('ships real OSM outlines with declared height sources and no underground shopping-center tower',()=>{
  const source=read('data/processed/geo/gangnam/scene-input.json'),meta=read('public/assets/life/gangnam.json');
  expect(source.buildings.length).toBeGreaterThan(200);expect(meta.glb).toBe('/assets/life/gangnam-windows-media-v9/gangnam.glb');
  expect(source.buildings.some((b:any)=>b.tags.name?.includes('지하'))).toBe(false);
  for(const b of source.buildings){expect(b.id).toMatch(/^way\//);expect(b.heightSource).toBeTruthy();expect(meta.collisionPolygons.find((p:any)=>p.id===b.id).ring).toEqual(b.ring.map(([x,y]:number[])=>[x,-y]));}
 });
 it('keeps a grounded arrival and a reachable winter observation goal on the new footprint map',()=>{
  const meta=read('public/assets/life/gangnam.json'),world=thirdPersonWorld('gangnam',meta),s={...newTrip('korea_journey'),stage:'winter_walk' as const};
  const spawn=resolvePlayerSpawn(world,meta.spawn,meta.spawn),dest=getDestination(s,'gangnam')!;
  expect(validPlayerPoint(world,spawn[0],spawn[2])).toBe(true);expect(findRoute(world,spawn,dest.position).length).toBeGreaterThan(1);
 });
 it.skipIf(missing('public/assets/life/gangnam-osm-v1/production.json'))('records fictional names separately and keeps transport/crowd production traceable',()=>{
  const p=read('public/assets/life/gangnam-osm-v1/production.json');
  expect(p.people.length).toBeGreaterThanOrEqual(80);expect(p.signs.length).toBeGreaterThan(50);
  for(const sign of p.signs){expect(['OSM','fictional authored name']).toContain(sign.nameSource);if(sign.nameSource==='OSM')expect(sign.poi).toMatch(/^node\//);}
 });
});
