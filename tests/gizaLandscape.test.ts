import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
import giza from '../public/assets/egypt/giza.json';
import {findRoute} from '../src/life/navigation';
import {validPlayerPoint} from '../src/life/thirdPersonWorld';
import {gizaSphinxAt} from '../src/travel/egypt/radarGeometry';
describe('Giza landscape v4',()=>{
 it('keeps real cemetery footprints and identifies authored height instead of claiming a survey',()=>{
  const geo=JSON.parse(fs.readFileSync('data/processed/geo/egypt/giza.json','utf8'));
  expect(giza.egyptRuins.length).toBeGreaterThan(150);
  for(const ruin of giza.egyptRuins){const source=geo.features.find((f:{id:string})=>f.id===ruin.osmId);expect(source.tags.historic).toBe('ruins');expect(ruin.footprint).toEqual(source.outer[0]);expect(ruin.interpretation).toContain('authored');}
 });
 it('preserves mandatory and tourist movement and allows optional Sphinx viewing',()=>{
  // The walk area was reduced on 2026-12-05; every mandatory point now sits in a compact loop.
  expect(giza.walkBounds).toEqual({minX:-50,maxX:125,minZ:-35,maxZ:132});
  const at=giza.gizaLandscape.sphinxView;expect(validPlayerPoint(giza,at[0],at[2])).toBe(true);
  expect(findRoute(giza,[38,0,44],at).length).toBeGreaterThan(1);
  const sphinx=giza.landmarks.find(p=>p.name==='The Great Sphinx')!;expect(gizaSphinxAt[0]).toBeCloseTo(sphinx.centre[0],4);expect(gizaSphinxAt[2]).toBeCloseTo(sphinx.centre[1],4);
  for(const person of giza.egyptResidents){if(person.behavior==='sit')continue;expect(validPlayerPoint(giza,...person.at as [number,number]),person.id).toBe(true);}
 });
});
