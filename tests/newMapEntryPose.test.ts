import {describe,it,expect} from 'vitest';
import {newTravel,lifeAdapter} from '../src/travel/state';
describe('new map entry camera ownership',()=>{
 for(const country of ['rw','ru'] as const){
  const place=country==='rw'?'rw_kigali':'ru_tiksi_town';
  it(`${country}: leaves a fresh entry to the authored metadata camera`,()=>{const s=newTravel();s.activeCountry=country;s.mode='country';expect(lifeAdapter(s).poses[place]).toBeUndefined();});
  it(`${country}: preserves an existing saved player position and heading`,()=>{const s=newTravel();s.activeCountry=country;s.mode='country';const pose={position:[1,2,3],target:[4,5,6]};s[country].poses[place]=pose;expect(lifeAdapter(s).poses[place]).toEqual(pose);});
 }
});
