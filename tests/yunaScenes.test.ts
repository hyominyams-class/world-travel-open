import {it,expect} from 'vitest';
import {HighlandEffort} from '../src/travel/highlandEffort';
import {guideExpression,foodExpression,yuna} from '../src/travel/YunaPortrait';
import {guideConversations} from '../src/travel/guideContent';
import {menu} from '../src/travel/foodJourney/catalog';
import {messages} from '../src/i18n/catalog';
import {readFileSync} from 'node:fs';
import {places} from '../src/life/state';
import {quizLook,yunaLooks,yunaSheet} from '../src/travel/YunaPortrait';
import {stops} from '../src/travel/culture/stops';
import {foods} from '../src/travel/fieldGuide';
import {quizDefinitions,type QuizId} from '../src/travel/activities';

it('slows the scene while the independent effort clock continues into blackout',()=>{
 const h=new HighlandEffort();
 for(let i=1;i<=40;i++){
  const before=[h.fade,h.pace];
  h.advance(.25,true,true,false);
  expect(h.fade).toBeGreaterThanOrEqual(before[0]);
  expect(h.pace).toBeLessThanOrEqual(before[1]);
  if(i===26)expect(h.fade).toBe(0);
  if(i===33){expect(h.fade).toBeCloseTo(.5);expect(h.pace).toBeCloseTo(.58)}
 }
 expect(h.stage).toBe('faint');
 expect(h.fade).toBe(1);expect(h.pace).toBeCloseTo(.16);
 h.recovered();expect([h.fade,h.pace]).toEqual([0,1]);
});
it('resting before blackout restores sight and movement',()=>{
 const h=new HighlandEffort();
 for(let i=0;i<36;i++)h.advance(.25,true,true,false);
 expect(h.fade).toBeGreaterThan(.7);
 for(let i=0;i<6;i++)h.advance(.25,false,false,false);
 expect([h.fade,h.pace]).toEqual([0,1]);
});
it('uses distinct responses for arrivals, weather, discoveries and food',()=>{
 for(const id of Object.keys(guideConversations))expect(Object.values(yuna)).toContain(guideExpression(id));
 for(const code of ['sg','eg','rw','ru']){
  expect(guideExpression(code+'_arrival')).toBe(yuna.warm);
  expect(guideExpression(code+'_complete')).toBe(yuna.cheer);
 }
 for(const id of ['sg_squall','eg_dust_warn','rw_clouds','ru_wind'])expect(guideExpression(id)).toBe(yuna.surprised);
 for(const {food} of menu)expect(Object.values(yuna)).toContain(foodExpression(food));
 expect(new Set(menu.map(item=>foodExpression(item.food))).size).toBe(4);
 for(const key of ['travel.hill.wake','travel.hill.air','travel.hill.rest'] as const)expect(messages[key]).toHaveLength(3);
});


it('covers all locations and loads an individual WebP atlas for each climate',()=>{
 expect(Object.keys(yunaLooks).sort()).toEqual([...places].sort());
 const sheets=new Set(places.map(place=>yunaSheet(yunaLooks[place])));
 expect(sheets.size).toBe(7);
 for(const url of sheets){
  const bytes=readFileSync('public'+url);
  expect(bytes.toString('ascii',8,12)).toBe('WEBP');
  if(bytes.toString('ascii',12,16)==='VP8L'){
   const packed=bytes.readUInt32LE(21);
   expect((packed&0x3fff)+1).toBe(1374);
   expect(((packed>>>14)&0x3fff)+1).toBe(1145);
   expect((packed>>>28)&1).toBe(1);
   continue;
  }
  expect(bytes.toString('ascii',12,16)).toBe('VP8X');
  expect(bytes.readUIntLE(24,3)+1).toBe(1374);
  expect(bytes.readUIntLE(27,3)+1).toBe(1145);
  expect(bytes[20]&16).toBe(16);
 }
 expect(yunaLooks.library).toBe('original');
 expect(yunaLooks.gangnam).not.toEqual(yunaLooks.cityhall);
 expect(yunaLooks.ru_tiksi_town).not.toEqual(yunaLooks.ru_tiksi_tundra);
});

it('ties tastings to the stop and journal quizzes to their original destination',()=>{
 for(const {food,stop} of menu){
  const look=yunaLooks[stops[stop].place];
  expect(look==='original'?'kr':look.slice(0,2),food).toBe(foods[food].country);
 }
 for(const id of Object.keys(quizDefinitions) as QuizId[]){
  const look=quizLook(id);
  const expected=['eg','rw','ru','sg'].find(code=>id.startsWith(code+'_'))??'kr';
  expect(look==='original'?'kr':look.slice(0,2),id).toBe(expected);
 }
 expect(quizLook('ru_tundra_summer')).toBe('ru-summer');
 expect(quizLook('winter_wind')).toBe('kr-winter');
});
