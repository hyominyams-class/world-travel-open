import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {LocaleContext} from '../src/i18n/context';
import {translate,type Locale} from '../src/i18n/catalog';
import {cultureNotes,topics,stopTopics} from '../src/travel/culture/atlas.generated';
import {buildExhibit} from '../src/travel/culture/exhibits';
import {stops,stopIds,nearestStop} from '../src/travel/culture/stops';
import Atlas from '../src/travel/culture/Atlas';
import ledger from '../data/sources/culture-food-v1.json';
import {foods,regionalFoods} from '../src/travel/fieldGuide';

describe('released atlas content',()=>{
 it('delivers distinct named images for the new regional food cards within the package budget',()=>{
  expect(regionalFoods.length).toBe(16);
  expect(ledger.assets.reduce((n,a)=>n+a.bytes,0)).toBeLessThan(16*100000);
  expect(new Set(ledger.assets.map(a=>a.sha256)).size).toBe(16);
  for(const food of regionalFoods){
   const asset=ledger.assets.find(a=>a.id===food.id)!;
   expect(asset.file).toBe('public'+food.image);
   const bytes=readFileSync(asset.file);
   expect(bytes.length).toEqual(asset.bytes);
   expect(bytes.toString('ascii',8,12)).toBe('WEBP');
   expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.sha256);
   expect(asset.prompt).toBeTruthy();expect(asset.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
  }
 });
 it('maps all stops onto active points without a location tie hiding a stop',()=>{
  for(const id of stopIds){
   const s=stops[id];
   expect(nearestStop(s.place,[s.at[0],0,s.at[1]])?.id,id).toBe(id);
  }
 });
 it.each(['ko','en','es'] as Locale[])('renders every stop with source, illustration and no missing keys in %s',locale=>{
  for(const [k,row] of Object.entries(cultureNotes)){
   expect(row.every(t=>!!t.trim()),k).toBe(true);
   expect(new Set(row.map(t=>(t.match(/\{\w+\}/g)??[]).sort().join())).size,k).toBe(1);
  }
  let count=0;
  for(const id of stopIds){
   const {country,place}=stops[id];
   const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale,setLocale:()=>{},languageChosen:true}},createElement(Atlas,{country,place,initial:id})));
   expect(html,id).not.toMatch(/\{\w+\}|travel\.culture\.|undefined|rw_memory/);
   for(const key of [...stopTopics[id].onsite,...stopTopics[id].context]){
    const topic=topics[key];
    expect(html).toContain('data-topic="'+key+'"');
    if(topic.food)expect(html).toContain(foods[topic.food].image);
    count++;
   }
   expect(html,id).toContain(translate(locale,'travel.culture.source'));
  }
  expect(count).toBe(139);
 });
 it.each([true,false])('renders a single static teaching mesh over the service counter, basket=%s',basket=>{
  const engine=new NullEngine();const scene=new Scene(engine);
  try{
   const root=new TransformNode('root',scene);
   const mesh=buildExhibit(scene,root,new PBRMaterial('material',scene),basket);
   root.computeWorldMatrix(true);mesh.computeWorldMatrix(true);
   expect(scene.meshes).toHaveLength(1);expect(mesh.getTotalVertices()).toBeLessThan(20000);
   const {minimumWorld:lo,maximumWorld:hi}=mesh.getBoundingInfo().boundingBox;
   const x=basket?-17:-18,z=basket?-16.9:-10.9;
   expect(lo.x).toBeGreaterThan(x-1.3);expect(hi.x).toBeLessThan(x+1.3);
   expect(lo.z).toBeGreaterThan(z-.4);expect(hi.z).toBeLessThan(z+.4);
   expect(lo.y).toBeCloseTo(1.02,2);expect(hi.y).toBeLessThan(1.7);
  }finally{scene.dispose();engine.dispose();}
 });
});

it('offers the exhibit story from each viewing position while keeping the food counter reachable',()=>{
 expect(nearestStop('ru_tiksi_town',[-17.24,0,-10])?.id).toBe('ru_shelter');
 expect(nearestStop('ru_tiksi_town',[-18,0,-10])?.id).toBe('ru_kitchen');
 expect(nearestStop('rw_musanze',[-17.77,0,-16])?.id).toBe('rw_harvest');
});
