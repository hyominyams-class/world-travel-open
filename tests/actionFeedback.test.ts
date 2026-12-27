import {expect,it} from 'vitest';
import {actionFeedback} from '../src/travel/actionFeedback';
import {dressingView} from '../src/travel/dressingView';
import {updateVitality,freshVitality,vitalityConfig} from '../src/travel/comfort';
import {newTravel,type TravelState} from '../src/travel/state';
import {newMapClimate,newMapClimateStatus,shouldShowClimateNotice,bearingTo,climateClothing} from '../src/travel/newMaps/climate';
import {reduceTravel} from '../src/travel/state';
import {wornItems} from '../src/travel/wornItems';
import {waypointTopBelow} from '../src/travel/TravelWaypoint';
import {hudActionLabel} from '../src/travel/hudPresentation';
import {countryDefinitions} from '../src/travel/countries';
import {messages,translate,type Locale} from '../src/i18n/catalog';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {LocaleContext} from '../src/i18n/context';
import {MobileTravelHud} from '../src/travel/MobileTravelHud';

const inCountry=(country:TravelState['activeCountry'],stamina=60):TravelState=>{const s=newTravel();return {...s,mode:'country',activeCountry:country,[country]:{...s[country],vitals:{...s[country].vitals,stamina}}};};

it('names what dressing does with the figures the stamina rules use',()=>{
 const coat=actionFeedback({id:'coat',kind:'clothe'},inCountry('kr')),gloves=actionFeedback({id:'gloves',kind:'clothe'},inCountry('kr'));
 expect(coat).toMatchObject({icon:'wear',title:'travel.done.coat',effect:'travel.done.effect.coldLess',params:{percent:30}});
 expect(gloves).toMatchObject({title:'travel.done.gloves',params:{percent:15}});
 const winter={summer:false,winter:true,indoors:false,shade:false,fire:false,stationary:true,running:false,coat:false,gloves:false};
 const bare=100-updateVitality(freshVitality(),1,winter).stamina,dressed=100-updateVitality(freshVitality(),1,{...winter,coat:true}).stamina;
 expect(dressed/bare).toBeCloseTo(1-vitalityConfig.coatColdCut);
 expect(actionFeedback({id:'eg_prepare',kind:'clothe'},inCountry('eg'))).toMatchObject({title:'travel.done.sunOutfit',effect:'travel.done.effect.sunLess',params:{percent:42}});
});

it('quotes the polar and highland clothing figures the climate rules use',()=>{
 expect(actionFeedback({id:'ru_coat',kind:'clothe'},inCountry('ru'))).toMatchObject({icon:'wear',title:'travel.done.parka',effect:'travel.done.effect.arcticLess',params:{percent:70}});
 expect(actionFeedback({id:'ru_gloves',kind:'clothe'},inCountry('ru'))).toMatchObject({title:'travel.done.gloves',params:{percent:30}});
 const coated=inCountry('ru');coated.ru={...coated.ru,russia:{...coated.ru.russia!,winterKit:{...coated.ru.russia!.winterKit,coat:true}}};
 expect(actionFeedback({id:'ru_gloves',kind:'clothe'},coated)).toMatchObject({title:'travel.done.gloves',effect:'travel.done.effect.arcticBoth',params:{percent:79}});
 const seoul=inCountry('kr');seoul.kr={...seoul.kr,coat:true};
 expect(actionFeedback({id:'gloves',kind:'clothe'},seoul)).toMatchObject({effect:'travel.done.effect.coldBoth',params:{percent:41}});
 expect(actionFeedback({id:'rw_layer',kind:'clothe'},inCountry('rw'))).toMatchObject({title:'travel.done.jacket',effect:'travel.done.effect.highlandLess',params:{percent:60}});
});

it('makes Tiksi cold severe without polar clothing and keeps the dressed walk at its tuned rate',()=>{
 const open={indoors:false,blocksRain:false,windMultiplier:1},tiksi={temperatureC:-26,windSpeedMps:4,rainIntensity:0};
 const at=(coat:boolean,gloves:boolean,extra={})=>newMapClimate({country:'ru',weather:tiksi,protection:open,winter:true,exposed:true,coat,gloves,jacket:false,...extra});
 expect(at(true,true).drain).toBeCloseTo(.14);expect(at(true,true).feel).toBe('ru_dressed');
 expect(at(false,false).drain).toBeCloseTo(.14/.21);expect(at(false,false).feel).toBe('ru_no_coat');
 expect(at(true,false).drain).toBeCloseTo(.2);expect(at(true,false).feel).toBe('ru_no_gloves');
 expect(at(false,false).drain).toBeGreaterThan(vitalityConfig.coldDrain*.8);
 expect(at(false,false,{exposed:false}).drain).toBe(0);
 expect(at(false,false,{protection:{indoors:true,blocksRain:true,windMultiplier:.03}})).toEqual({drain:0,feel:'indoors'});
 expect(at(true,true,{protection:{indoors:false,blocksRain:true,windMultiplier:.5}}).drain).toBeCloseTo(.07);
 expect(newMapClimate({country:'ru',weather:{temperatureC:7,windSpeedMps:3,rainIntensity:0},protection:open,winter:false,exposed:true,coat:false,gloves:false,jacket:false})).toEqual({drain:0,feel:'ru_summer'});
});

it('makes short sleeves a little cold on the Kinigi highland and lets the jacket keep the wind off',()=>{
 const open={indoors:false,blocksRain:false,windMultiplier:1},base={country:'rw' as const,protection:open,winter:false,exposed:true,coat:false,gloves:false};
 expect(newMapClimate({...base,weather:{temperatureC:24,windSpeedMps:2,rainIntensity:0},jacket:false})).toEqual({drain:0,feel:'rw_mild'});
 expect(newMapClimate({...base,weather:{temperatureC:18,windSpeedMps:2,rainIntensity:0},jacket:false})).toEqual({drain:0,feel:'rw_cool'});
 const kinigi={temperatureC:16,windSpeedMps:3,rainIntensity:0},bare=newMapClimate({...base,weather:kinigi,jacket:false}),dressed=newMapClimate({...base,weather:kinigi,jacket:true});
 expect(bare.feel).toBe('rw_chilly');expect(bare.drain).toBeCloseTo(.075);
 expect(dressed.feel).toBe('rw_jacket');expect(dressed.drain/bare.drain).toBeCloseTo(.4);
 const shower=newMapClimate({...base,weather:{temperatureC:15,windSpeedMps:4,rainIntensity:.8},jacket:true});
 expect(shower.feel).toBe('rw_rain');expect(shower.drain).toBeCloseTo(.1+.12*.4);
 expect(newMapClimate({...base,weather:{temperatureC:15,windSpeedMps:4,rainIntensity:.8},protection:{indoors:false,blocksRain:true,windMultiplier:.75},jacket:true}).drain).toBeCloseTo(.12*.75*.4);
});

it('tells the traveller once when their clothes do not suit the weather',()=>{
 const ru=inCountry('ru');expect(newMapClimateStatus(ru,[0,0,80])).toMatchObject({feel:'ru_no_coat',status:'travel.climate.ru.noCoat',notice:undefined});
 const coatIndex=countryDefinitions.ru.steps.findIndex(step=>step.id==='ru_coat'),waiting={...ru,ru:{...ru.ru,index:coatIndex}};
 expect(newMapClimateStatus(waiting,[0,0,80])).toMatchObject({status:'travel.climate.ru.noCoat',notice:'travel.climate.ru.noCoatNotice'});
 expect(newMapClimateStatus(waiting,[-10,0,-10])).toMatchObject({feel:'indoors',status:undefined,notice:undefined});
 expect(newMapClimateStatus(inCountry('rw'),[0,0,0])).toMatchObject({feel:'rw_mild',status:'travel.climate.rw.mild',notice:undefined});
 expect(newMapClimateStatus(inCountry('kr'),[0,0,0])).toBeUndefined();expect(newMapClimateStatus(newTravel(),[0,0,0])).toBeUndefined();
});

it('reports the stamina a meal or drink will restore, capped by what is missing',()=>{
 expect(actionFeedback({id:'snack_eat',kind:'eat'},inCountry('kr',60))).toMatchObject({icon:'food',effect:'travel.done.effect.recover',params:{amount:25}});
 expect(actionFeedback({id:'rw_meal_eat',kind:'eat'},inCountry('rw',90))).toMatchObject({params:{amount:10}});
 expect(actionFeedback({id:'sg_drink',kind:'drink'},inCountry('sg',100))).toMatchObject({icon:'drink',effect:'travel.done.effect.full'});
 expect(actionFeedback({id:'eg_water',kind:'drink',travelAction:'egyptWater'},inCountry('eg',50))).toMatchObject({params:{amount:15}});
});

it('stays quiet for actions without an effect to report',()=>{
 expect(actionFeedback({id:'coat',kind:'clothe'},newTravel())).toBeUndefined();
 expect(actionFeedback({id:'coffee_pay',kind:'card'},inCountry('kr'))).toBeUndefined();
 expect(actionFeedback({id:'bench',kind:'sit',travelAction:'benchRest'},inCountry('kr'))).toBeUndefined();
 expect(actionFeedback({id:'hotDrink',kind:'drink',travelAction:'hotDrinkDrink'},inCountry('kr'))).toBeUndefined();
});

it('has every notice line in Korean, English and Spanish',()=>{
 const keys=Object.keys(messages).filter(key=>key.startsWith('travel.done.')||key.startsWith('travel.climate.')||key.startsWith('travel.worn.')||key==='travel.stamina.now'||key==='travel.hud.action.jacket');
 expect(keys.length).toBe(36);
 for(const key of keys)for(const text of Object.values((messages as Record<string,Record<string,string>>)[key]))expect(text.trim().length).toBeGreaterThan(0);
});

it('moves the head for dressing and returns it exactly to where it was',()=>{
 for(const kind of ['coat','gloves','outfit'] as const){
  for(const phase of [0,1,-1,2,Number.NaN]){const view=dressingView(kind,phase);expect(Math.abs(view.yaw)+Math.abs(view.pitch)+Math.abs(view.roll)).toBe(0);}
  let down=0,side=0;
  for(let phase=0;phase<=1;phase+=.01){const view=dressingView(kind,phase);down=Math.max(down,view.pitch);side=Math.max(side,Math.abs(view.yaw));expect(Math.abs(view.roll)).toBeLessThan(4*Math.PI/180);}
  expect(down).toBeCloseTo(2*Math.PI/180);
  expect(side).toBe(0);
 }
});

it('defers clothing advice until the exploration HUD is available and does not replace other notices',()=>{
 const key='travel.climate.ru.noCoatNotice';
 expect(shouldShowClimateNotice(key,undefined,false,false)).toBe(false);
 expect(shouldShowClimateNotice(key,undefined,true,true)).toBe(false);
 expect(shouldShowClimateNotice(key,undefined,true,false)).toBe(true);
 expect(shouldShowClimateNotice(key,key,true,false)).toBe(false);
 expect(shouldShowClimateNotice(undefined,key,true,false)).toBe(false);
});

it('shows the localized climate status directly in the mobile stamina button',()=>{
 for(const locale of ['ko','en','es'] as Locale[]){
  const status=translate(locale,'travel.climate.ru.noCoat');
  const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value:{locale,languageChosen:true,setLocale:()=>{}}},
   createElement(MobileTravelHud,{objective:'test',stamina:{value:92,low:false,empty:false,rising:false,status},onObjective:()=>{},onMenu:()=>{},inert:false})));
  expect(html).toContain('mobile-hud-stamina has-status');
  expect(html).toContain(status);
  expect(html).toContain('92%');
 }
});

it('stops the Tiksi cold at a floor until the coat is on',()=>{
 const coatIndex=countryDefinitions.ru.steps.findIndex(step=>step.id==='ru_coat');
 let state:TravelState={...inCountry('ru')};state.ru={...state.ru,index:coatIndex};
 const expose={type:'exposure' as const,place:'ru_tiksi_town' as const,seconds:.25,position:[0,0,80],shade:false,stationary:true,running:false,moving:false};
 for(let i=0;i<800;i++)state=reduceTravel(state,expose);
 expect(state.ru.vitals.stamina).toBe(climateClothing.arcticCoatFloor);
 // Already below the floor (for example after running): the cold does not lift it, and does not lower it either.
 state.ru={...state.ru,vitals:{...state.ru.vitals,stamina:20}};state=reduceTravel(state,expose);expect(state.ru.vitals.stamina).toBe(20);
 // With the coat on the floor no longer applies.
 state.ru={...state.ru,vitals:{...state.ru.vitals,stamina:40},russia:{...state.ru.russia!,winterKit:{...state.ru.russia!.winterKit,coat:true}}};
 for(let i=0;i<200;i++)state=reduceTravel(state,expose);
 expect(state.ru.vitals.stamina).toBeLessThan(climateClothing.arcticCoatFloor);
});

it('points to the warm shelter while the cold drains stamina, and nowhere indoors or without one',()=>{
 const ru=inCountry('ru'),coatIndex=countryDefinitions.ru.steps.findIndex(step=>step.id==='ru_coat'),out={...ru,ru:{...ru.ru,index:coatIndex}};
 expect(newMapClimateStatus(out,[0,0,80])?.shelter).toEqual([-10,0,-3]);
 expect(newMapClimateStatus(out,[-10,0,-10])?.shelter).toBeUndefined();
 expect(newMapClimateStatus(ru,[0,0,80])?.shelter).toBeUndefined();
 // Facing north (−z) at yaw 0: a point to the east is a quarter turn clockwise, one behind is half a turn.
 expect(bearingTo([0,0,0],0,[10,0,0])).toMatchObject({distance:10});expect(bearingTo([0,0,0],0,[10,0,0]).angle).toBeCloseTo(Math.PI/2);
 expect(bearingTo([0,0,0],0,[0,0,-5]).angle).toBeCloseTo(0);expect(Math.abs(bearingTo([0,0,0],0,[0,0,5]).angle)).toBeCloseTo(Math.PI);
 expect(bearingTo([0,0,0],Math.PI/2,[10,0,0]).angle).toBeCloseTo(0);
});

it('lists the clothes worn against the weather in each country',()=>{
 expect(wornItems(newTravel())).toEqual([]);
 const kr=inCountry('kr');kr.kr={...kr.kr,coat:true,gloves:true};expect(wornItems(kr).map(item=>item.id)).toEqual(['coat','gloves']);
 const ru=inCountry('ru');expect(wornItems(ru)).toEqual([]);
 ru.ru={...ru.ru,russia:{...ru.ru.russia!,winterKit:{coat:true,gloves:false,storedForSummer:false}}};expect(wornItems(ru).map(item=>item.id)).toEqual(['coat']);
 ru.ru={...ru.ru,russia:{...ru.ru.russia!,winterKit:{coat:true,gloves:true,storedForSummer:true}}};expect(wornItems(ru)).toEqual([]);
 const rw=inCountry('rw');rw.rw={...rw.rw,rwanda:{...rw.rw.rwanda!,lightJacket:true}};expect(wornItems(rw)).toEqual([{id:'jacket',label:'travel.worn.jacket'}]);
 for(const item of [...wornItems(kr),...wornItems(rw)])expect(messages[item.label]).toHaveLength(3);
});

it('keeps the desktop waypoint below the objective panel',()=>{
 expect(waypointTopBelow(254,900)).toBeCloseTo(350/900);expect(waypointTopBelow(600,700)).toBe(.72);
 expect(hudActionLabel('rw_layer','travel.acting')).toBe('travel.hud.action.jacket');expect(hudActionLabel('ru_coat','travel.acting')).toBe('travel.hud.action.coat');
});
