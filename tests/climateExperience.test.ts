import {describe,it,expect} from 'vitest';
import {mapClimate,climateWind,advanceColdExposure,coldReaction} from '../src/travel/climateExperience';
import {windEdgePlan,ambienceLevels} from '../src/life/LifeSoundscape';
import {visitProfiles,russiaWeather,rwandaWeather} from '../src/travel/newMaps/weather';
import {freshRussia,freshRwanda} from '../src/travel/newMaps/progress';

describe('map climate presentation',()=>{
 it('distinguishes winter wind, summer coast, dry desert and highlands',()=>{
  expect(mapClimate.ru_tiksi_town.wind).toBe('arctic');expect(mapClimate.ru_tiksi_station.exposure).toBeGreaterThan(mapClimate.ru_tiksi_town.exposure);
  expect(mapClimate.ru_tiksi_tundra.wind).toBe('coast');expect(mapClimate.eg_siwa.exposure).toBeLessThan(mapClimate.eg_giza.exposure);
  expect(mapClimate.sg_marina.exposure).toBeGreaterThan(mapClimate.sg_rainforest.exposure);
  expect(climateWind('rw_kigali',rwandaWeather(freshRwanda())).strength).toBeLessThan(climateWind('ru_tiksi_town',russiaWeather(freshRussia())).strength);
 });
 it('waits outdoors, respects clothes and stops the voice inside without changing stamina',()=>{
  let exposure={place:'ru_tiksi_town',seconds:0};
  for(let i=0;i<30;i++)exposure=advanceColdExposure(exposure,exposure.place,.5,-26,false,false);
  expect(coldReaction(exposure,-26,false,false,false)).toBe(0);
  for(let i=0;i<70;i++)exposure=advanceColdExposure(exposure,exposure.place,.5,-26,false,false);
  const bare=coldReaction(exposure,-26,false,false,false),dressed=coldReaction(exposure,-26,false,true,true);
  expect(bare).toBeGreaterThan(0);expect(dressed).toBeLessThan(bare);expect(dressed).toBeGreaterThan(0);
  expect(coldReaction(exposure,-26,true,false,false)).toBe(0);
  expect(advanceColdExposure(exposure,exposure.place,.5,-26,true,false).seconds).toBeLessThan(exposure.seconds);
  expect(advanceColdExposure(exposure,exposure.place,.5,-26,false,true)).toEqual(exposure);
  expect(advanceColdExposure(exposure,'ru_tiksi_station',0,-26,false,false).seconds).toBe(0);
 });
 it('does not add shivering to the summer coast or the Rwanda highlands',()=>{
  for(const temperature of [visitProfiles.ru_summer_light.temperatureC,18,24,32])expect(coldReaction({place:'test',seconds:90},temperature,false,false,false)).toBe(0);
 });
 it('attenuates the cutting wind indoors, at windbreaks, and with reduced effects',()=>{
  const state={outdoors:true,raining:false,umbrella:false,muted:false,windCharacter:'arctic' as const,windStrength:.8,windExposure:1};
  const full=windEdgePlan(state);
  expect(full.gain).toBeGreaterThan(windEdgePlan({...state,windCharacter:'highland'}).gain);
  expect(windEdgePlan({...state,windExposure:.03}).gain).toBeLessThan(full.gain*.04);
  expect(windEdgePlan({...state,outdoors:false}).gain).toBe(0);
  expect(windEdgePlan({...state,muted:true}).gain).toBe(0);
  expect(windEdgePlan({...state,sensory:'off'}).gain).toBe(0);
  expect(windEdgePlan({...state,sensory:'reduced'}).gain).toBe(full.gain*.25);
  expect(ambienceLevels({...state,windExposure:.03}).wind).toBeLessThan(ambienceLevels(state).wind*.04);
 });
});
