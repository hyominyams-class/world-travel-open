import {describe,expect,it} from 'vitest';
import {currentStep,reduceTravel} from '../src/travel/state';
import {followsThrough,hotDrinkFollowsThrough} from '../src/travel/followThrough';
import {advanceTo} from './advanceTravel';

describe('meal follow-through',()=>{
 it.each([
  ['kr','umbrella_counter'],['kr','umbrella_pay'],['kr','umbrella_collect'],
  ['kr','snack_pay'],['kr','snack_pick'],['kr','snack_clean'],
  ['rw','rw_meal_sit'],['rw','rw_meal_eat'],['rw','rw_meal_tidy'],['rw','rw_meal_stand'],
  ['ru','ru_meal_sit'],['ru','ru_drink_sip'],['ru','ru_drink_return'],['ru','ru_meal_tidy'],['ru','ru_meal_stand'],
 ] as const)('plays %s %s on from the press before it',(country,id)=>{
  const s=advanceTo(country,id);
  expect(currentStep(s).id).toBe(id);
  expect(followsThrough(s)).toBe(true);
 });

 it.each([
  ['kr','umbrella_pick'],['kr','snack_order'],['kr','snack_eat'],['kr','coffee_stand'],
  ['rw','rw_meal_order'],['rw','rw_meal_pick'],['rw','rw_meal_table'],
  ['ru','ru_meal_order'],['ru','ru_meal_eat'],['ru','ru_drink_pick'],
 ] as const)('leaves %s %s to the player',(country,id)=>{
  expect(followsThrough(advanceTo(country,id))).toBe(false);
 });

 it('picks up the cup by itself once the traveller chose water alone',()=>{
  const seated=advanceTo('ru','ru_meal_eat'),step=currentStep(seated);
  const water=reduceTravel(seated,{type:'fieldContinue',runId:seated.ru.runId,stepId:step.id,position:[step.at[0],0,step.at[1]]});
  expect(currentStep(water).id).toBe('ru_drink_pick');
  expect(water.ru.fieldRest).toBe('water');
  expect(followsThrough(water)).toBe(true);
 });

 it('keeps every press in journeys saved before field objectives',()=>{
  for(const [country,id] of [['kr','snack_pay'],['kr','umbrella_pay'],['rw','rw_meal_eat'],['ru','ru_drink_sip']] as const){
   expect(followsThrough(advanceTo(country,id,false))).toBe(false);
  }
  expect(hotDrinkFollowsThrough(advanceTo('kr','return_library'))).toBe(true);
  expect(hotDrinkFollowsThrough(advanceTo('kr','return_library',false))).toBe(false);
 });
});
