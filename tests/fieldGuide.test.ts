import fs from 'node:fs';
import {describe,it,expect} from 'vitest';
import {foods,placePhotos,foodForAction,orderFoods,guidePhotos,guideMedia,photoForPlace} from '../src/travel/fieldGuide';
import {guideConversations} from '../src/travel/guideContent';
import {messages} from '../src/i18n/catalog';
import {quizDefinitions} from '../src/travel/activities';
describe('travel food and real-place imagery',()=>{
 it('uses authentic country-specific food at each ordering and eating action',()=>{
  expect(orderFoods('sg','sg_order')).toEqual(['bandung','curry']);
  expect(foodForAction('sg','sg_eat')).toBe('curry');
  expect(foodForAction('sg','sg_drink')).toBe('bandung');
  expect(orderFoods('kr','snack_order')).toEqual(['bungeoppang']);
  expect(foodForAction('kr','hotDrinkDrink')).toBe('broth');
  expect(orderFoods('rw','rw_meal_order')).toEqual(['rw_potato_beans','rw_water']);
  expect(orderFoods('ru','ru_meal_order')).toEqual(['ru_fish_soup','ru_warm_water']);
  expect(foodForAction('ru','ru_drink_sip')).toBe('ru_warm_water');
 });
 it('keeps image files and localized descriptions for every offered food',()=>{
  for(const entry of Object.values(foods)){
   expect(fs.existsSync('public'+entry.image),entry.id).toBe(true);
   for(const key of [entry.name,entry.detail])expect(messages[key],key).toHaveLength(3);
  }
 });
 it('shows a credited real photo beside conversations at real places, never at the invented café or shop',()=>{
  for(const [guide,ids] of Object.entries(guidePhotos)){expect(guideConversations[guide],guide).toBeDefined();expect(ids.length).toBeGreaterThan(0);}
  for(const guide of ['convenience','cafe','iced','winter','winterClothes'])expect(guideMedia(guide)?.photo,guide).toBeUndefined();
  expect(guideMedia('heat')?.photo?.id).toBe('cityhall-plaza');expect(guideMedia('summerRain')?.photo?.id).toBe('myeongdong-street-01');expect(guideMedia('sg_arcade')?.photo?.id).toBe('kampong-glam-kandahar-facade');
  for(const key of ['namsanAutumn','towerSunset','marinaSkyline','kampongStreet'])for(const k of ['travel.field.'+key,'travel.field.'+key+'.detail'])expect(messages[k as keyof typeof messages],k).toHaveLength(3);
 });
 it('keeps Giza pyramid views independent of list order and preserves the Sphinx entry',()=>{
  expect(photoForPlace('eg_giza')?.id).toBe('egypt-giza-pyramids');
  for(const id of ['eg_arrival','eg_pyramids']){
   expect(guideMedia(id,'eg_giza')?.photo?.id).toBe('egypt-giza-pyramids');
   expect(guideMedia(id)?.photo?.creator).toBe('Ricardo Liberato');
  }
  expect(placePhotos.some(p=>p.id==='egypt-sphinx-front')).toBe(true);
 });
 it('resolves all guide images and keeps a meal distinct from a street view',()=>{
  for(const [guide,ids] of Object.entries(guidePhotos)){
   for(const id of ids)expect(placePhotos.some(photo=>photo.id===id),guide).toBe(true);
   expect(guideMedia(guide)?.photo?.id).toBe(ids[0]);
  }
  expect(guideMedia('sg_meal')?.food).toBe('bandung');
  expect(guideMedia('sg_afterRain')?.photo?.id).toBe('kampong-glam-gareth-street');
 });
 it('ships only attributed licensed real-place photos with resolvable images',()=>{
  expect(new Set(placePhotos.map(entry=>entry.id)).size).toBe(placePhotos.length);
  expect(placePhotos.filter(entry=>entry.country==='eg').map(entry=>entry.place).sort()).toEqual(['eg_cairo','eg_giza','eg_giza','eg_siwa']);
  expect(placePhotos.filter(entry=>entry.country==='rw').map(entry=>entry.place).sort()).toEqual(['rw_kigali','rw_kinigi','rw_musanze']);
  expect(placePhotos.filter(entry=>entry.country==='ru').map(entry=>entry.place).sort()).toEqual(['ru_tiksi_station','ru_tiksi_station','ru_tiksi_town','ru_tiksi_tundra']);
  for(const entry of placePhotos){
   expect(fs.existsSync('public'+entry.url),entry.id).toBe(true);
   expect(entry.creator.length).toBeGreaterThan(0);
   if(entry.license==='Public domain')expect(entry.licenseUrl).toBe('https://commons.wikimedia.org/wiki/Template:PD-USGov-NOAA');
   else expect(entry.licenseUrl).toMatch(/^https:\/\/creativecommons.org\/licenses\//);
   for(const key of [entry.name,entry.detail])expect(messages[key],key).toHaveLength(3);
  }
 });
 it('gives every quiz choice its own reply, with one correct answer',()=>{
  for(const [id,quiz] of Object.entries(quizDefinitions)){
   expect(quiz.options,id).toHaveLength(3);expect(quiz.options.filter(x=>x===quiz.correct),id).toHaveLength(1);
   for(const answer of quiz.options)for(const key of [`travel.quiz.${id}.${answer}`,`travel.quiz.${id}.reply.${answer}`])expect(messages[key as keyof typeof messages],key).toHaveLength(3);
  }
 });
});
