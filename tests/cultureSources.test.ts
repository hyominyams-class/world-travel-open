import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import sources from '../data/culture/sources.json';
import {countryDefinitions,countryOrder} from '../src/travel/countries';

const thresholds={geo:3,climate:4,nature:3,food:5,building:3,history:3,life:3,work:2,today:2};
const rows=readFileSync('data/culture/topics.tsv','utf-8').trim().split('\n').slice(1)
 .map(line=>line.split('\t'));
describe('regional learning source register',()=>{
 it('tracks a source and one stable identifier per topic',()=>{
  expect(rows.length).toBeGreaterThanOrEqual(140);
  for(const column of [0,4])expect(new Set(rows.map(row=>row[column])).size).toBe(rows.length);
  expect(new Set(rows.map(row=>row[3]))).toEqual(new Set(Object.keys(sources)));
  for(const row of rows){
   const [id,,category,ref,claim]=row;
   expect(row.length,id).toBe(5);
   expect(id).toMatch(/^(kr|sg|eg|rw|ru)_[a-z_]+$/);
   expect(category in thresholds).toBe(true);
   expect(claim.length).toBeGreaterThan(10);
   const source=sources[ref as keyof typeof sources];
   expect(source.publisher).toBeTruthy();
   expect(new URL(source.url).protocol).toBe('https:');
  }
 });
 for(const country of countryOrder)it(country+' has all nine strands and all its places',()=>{
  const local=rows.filter(row=>row[0].startsWith(country+'_'));
  const places=[...countryDefinitions[country].places,...country==='kr'?['apartment']:[]];
  expect(new Set(local.map(row=>row[1]))).toEqual(new Set(places));
  for(const [key,min] of Object.entries(thresholds))
   expect(local.filter(row=>row[2]===key).length,key).toBeGreaterThanOrEqual(min);
 });
});
