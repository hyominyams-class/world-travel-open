import {describe,it,expect} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {currentPlace,lifeAdapter,reduceTravel,validTravel} from '../src/travel/state';
import {travelWeather} from '../src/travel/weather';
import {seedMobileMap} from '../tools/qa/mobile_map_fixture';
import {weatherFilmFixture} from '../tools/qa/weather_film_fixture';
import {countryDefinitions,countryOrder} from '../src/travel/countries';
import {singaporeWeather} from '../src/travel/singapore/weather';
import {russiaWeather} from '../src/travel/newMaps/weather';
import {freshRussia} from '../src/travel/newMaps/progress';
import data from '../src/travel/egypt/weatherData.generated.json';

describe('regional outdoor readings',()=>{
 it('uses the Cairo local morning from ERA5 and never shifts the environment clock by one hour',()=>{
  const bytes=readFileSync('data/raw/weather/egypt/eg_cairo-2023-06-09-utc.json');
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(data.eg_cairo.sha256);
  const source=JSON.parse(bytes.toString()).hourly;
  const i=source.time.indexOf('2023-06-09T07:00');
  const state=seedMobileMap('eg','eg_cairo');
  expect(travelWeather(state)).toMatchObject({temperatureC:32.2,humidityPct:35,minute:600,dateTime:'2023-06-09T10:00:00+03:00',sourceKind:'reanalysis'});
  expect(source.temperature_2m[i]).toBe(32.2);expect(source.relative_humidity_2m[i]).toBe(35);
  state.eg.egypt!.secondsByPlace.eg_cairo=360;
  expect(travelWeather(state).temperatureC).toBeCloseTo(33.95);
  expect(lifeAdapter(state).minute).toBe(630);
 });
 it('keeps each destination on the same clock as the readout and bounds weather values',()=>{
  for(const id of countryOrder)for(const place of countryDefinitions[id].places){
    const s=seedMobileMap(id,place),w=travelWeather(s);
    expect(currentPlace(s)).toBe(place);
    expect(lifeAdapter(s).minute,place).toBe(w.minute);
    expect(Number.isFinite(w.temperatureC)).toBe(true);
    expect(w.humidityPct).toBeGreaterThanOrEqual(0);expect(w.humidityPct).toBeLessThanOrEqual(100);
    expect(w.windSpeedMps).toBeGreaterThanOrEqual(0);
  }
 });
 it('keeps street squalls out of the forest and marina on revisits',()=>{
  const progress=seedMobileMap('sg','sg_kampong').sg;
  const street=singaporeWeather(progress,'sg_kampong');
  expect(street.temperatureC).toBeCloseTo(27.7);
  expect(street).toMatchObject({humidityPct:94,windSpeedMps:11,rainIntensity:1});
  expect(singaporeWeather(progress,'sg_marina')).toMatchObject({temperatureC:32.2,humidityPct:72,rainIntensity:0,wetness:0});
  expect(singaporeWeather(progress,'sg_rainforest')).toMatchObject({temperatureC:28.4,humidityPct:92,rainIntensity:0});
 });
 it('keeps air temperature stable under wind and differentiates the coastal station',()=>{
  const progress=freshRussia();
  progress.drift={...progress.drift,started:true,elapsedActiveSeconds:17};
  expect(russiaWeather(progress)).toMatchObject({temperatureC:-26,humidityPct:82,groundSnowDrift:.8,windSpeedMps:12,snowIntensity:0});
  expect(russiaWeather(progress,'ru_tiksi_station')).toMatchObject({temperatureC:-27,humidityPct:79,groundSnowDrift:0,windSpeedMps:8});
 });
 for(const [place,at,channel] of [
  ['eg_giza',[99,0,105],'dustIntensity'],['sg_kampong',[-8,0,-4],'rainIntensity'],
  ['ru_tiksi_town',[-5,0,-11],'groundSnowDrift'],['rw_kinigi',[-12,4,9],'rainIntensity'],
 ] as const)it(place+' progresses from onset to peak and clearance on the country clock',()=>{
  let s=weatherFilmFixture(place,0),peak=0;
  for(let i=0;i<605;i++){
   s=reduceTravel(s,{type:'tick',seconds:.25,position:[...at]});
   peak=Math.max(peak,travelWeather(s)[channel]??0);
  }
  expect(peak).toBeGreaterThanOrEqual(.8);
  expect(travelWeather(s)[channel]).toBe(0);
  expect(validTravel(s)).toBe(true);
 });
});
