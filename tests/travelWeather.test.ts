import {it,expect} from 'vitest';
import {newTravel} from '../src/travel/state';
import {travelWeather} from '../src/travel/weather';
it('keeps the hub independent of the interrupted country weather',()=>{const s=newTravel();s.kr.rainStarted=true;s.kr.rainSeconds=30;expect(travelWeather(s).rainIntensity).toBe(0);});
it('shows clouding before the first sip, then drizzle and lasting wet streets without requiring a purchase',()=>{const s=newTravel();s.mode='country';s.kr.index=8;s.kr.cloudSeconds=8;expect(travelWeather(s).rainIntensity).toBe(0);expect(travelWeather(s).cloudCover).toBeGreaterThan(.7);s.kr.rainStarted=true;s.kr.wetness=.8;expect(travelWeather(s).rainIntensity).toBeGreaterThan(0);s.kr.rainSeconds=240;expect(travelWeather(s).rainIntensity).toBeGreaterThan(0);s.kr.completed.push('rain_rest');expect(travelWeather(s).rainIntensity).toBe(0);expect(travelWeather(s).wetness).toBe(.8);expect(s.kr.umbrella.paid).toBe(false);});

it('keeps rain during a slow cafe/store visit and repairs an expired save until the rain walk is done',async()=>{
 const {koreaSteps}=await import('../src/travel/story');const {reduceTravel,lifeAdapter}=await import('../src/travel/state');
 let s=newTravel();s.mode='country';s.kr.index=koreaSteps.findIndex(x=>x.id==='umbrella_open');s.kr.completed=koreaSteps.slice(0,s.kr.index).map(x=>x.id);s.kr.rainStarted=true;s.kr.rainSeconds=240;
 expect(travelWeather(s).rainIntensity).toBeGreaterThan(.5);expect(lifeAdapter(s).weather.started).toBe(true);
 for(let i=0;i<1500;i++)s=reduceTravel(s,{type:'tick',seconds:1});
 expect(s.kr.rainSeconds).toBe(120);expect(travelWeather(s).phase).toBe('shower');
 const index=koreaSteps.findIndex(x=>x.id==='autumn_depart');s.kr.index=index;s.kr.completed=koreaSteps.slice(0,index).map(x=>x.id);
 for(let i=0;i<300;i++)s=reduceTravel(s,{type:'tick',seconds:1});
 expect(s.kr.rainSeconds).toBe(240);expect(travelWeather(s).rainIntensity).toBe(0);
});

it('uses the hotter authored summer and drier winter consistently in the journey',async()=>{
 const {lifeWeather,JOURNEY_SUMMER_CLEAR_C,JOURNEY_WINTER_HUMIDITY_PCT}=await import('../src/life/weather');const {lifeAdapter}=await import('../src/travel/state');const {koreaSteps}=await import('../src/travel/story');
 const s=newTravel();s.mode='country';expect(travelWeather(s).temperatureC).toBe(35);expect(JOURNEY_SUMMER_CLEAR_C).toBe(35);
 s.kr.index=koreaSteps.findIndex(x=>x.id==='coat');expect(travelWeather(s).humidityPct).toBe(40);expect(lifeWeather(lifeAdapter(s)).humidityPct).toBe(JOURNEY_WINTER_HUMIDITY_PCT);expect(travelWeather(s).temperatureC).toBe(-6.8);
});
