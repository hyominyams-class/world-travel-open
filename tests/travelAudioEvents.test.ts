import { describe, expect, it } from 'vitest';
import { newMapActionSound,newMapSoundPhase,travelActionSound,travelSoundPhase } from '../src/travel/audioEvents';
import type { TravelRequest } from '../src/travel/sceneContract';

const request = (id: string, kind: TravelRequest['kind'], extra: Partial<TravelRequest> = {}): TravelRequest => ({ nonce: 1, id, kind, seconds: 1, ...extra });

describe('travel action sound mapping', () => {
  it('uses contact-specific book, cafe and retail sounds', () => {
    expect(travelActionSound(request('book','pick'))).toBe('book_pickup');
    expect(travelActionSound(request('book_table','place'))).toBe('book_place');
    expect(travelActionSound(request('coffee_pick','pick'))).toBe('cup_pickup');
    expect(travelActionSound(request('coffee_drink','drink'))).toBe('straw_sip');
    expect(travelActionSound(request('water_fill','inspect'))).toBe('water_fill');
    expect(travelActionSound(request('umbrella_pay','card'))).toBe('retail_payment');
    expect(travelActionSound(request('snack_eat','eat'))).toBe('bungeoppang_bite');
  });

  it('distinguishes opening from folding and keeps safe fallbacks', () => {
    expect(travelActionSound(request('umbrella_toggle','open',{umbrellaToggle:'open'}))).toBe('umbrella_open');
    expect(travelActionSound(request('umbrella_toggle','open',{umbrellaToggle:'close'}))).toBe('umbrella_close');
    expect(travelActionSound(request('coat','clothe'))).toBe('fabric_swipe');
    expect(travelActionSound(request('gloves','clothe'))).toBe('fabric_swipe');
  });
});

it('matches the authored cup, bite and umbrella contact times',()=>{
 expect(travelSoundPhase(request('sg_drink_pick','pick'))).toBe(.42);
 expect(travelSoundPhase(request('sg_drink_table','place'))).toBe(.72);
 expect(travelSoundPhase(request('sg_eat','eat'))).toBe(.4);
 expect(travelActionSound(request('sg_eat','eat'))).toBe('curry_puff_bite');
 expect(travelSoundPhase(request('sg_open','open'))*4).toBeCloseTo(1.068);
});

it('starts dressing immediately and times Singapore tidy to contact',()=>{
 expect(travelActionSound(request('sg_tidy','place'))).toBe('sg_tidy');
 expect(travelSoundPhase(request('sg_tidy','place'))).toBe(.36);
 expect(travelSoundPhase(request('gloves','clothe'))).toBe(0);
});

it('uses Rwanda and Russia contact frames rather than the Seoul cafe ones',()=>{
 // Hands grip at 24% and objects leave at 32%; trays and cups land at 85%.
 expect(newMapSoundPhase(request('rw_meal_pick','pick'),false)).toBe(.24);
 expect(newMapSoundPhase(request('ru_drink_pick','pick'),true)).toBe(.24);
 expect(newMapSoundPhase(request('rw_meal_table','place'),false)).toBe(.85);
 expect(newMapSoundPhase(request('ru_drink_return','place'),true)).toBe(.85);
 expect(newMapSoundPhase(request('rw_meal_tidy','place'),false)).toBe(.72);
 expect(newMapSoundPhase(request('rw_meal_pay','card'),false)).toBe(.24);
 expect(newMapSoundPhase(request('ru_drink_sip','drink'),true)).toBe(.62);
 expect(newMapSoundPhase(request('rw_meal_eat','eat'),false)).toBe(.32);
 expect(newMapSoundPhase(request('rw_meal_eat','eat'),true)).toBe(.38);
 expect(newMapActionSound(request('rw_meal_eat','eat'))).toBe('spoon_scoop');
 expect(newMapActionSound(request('ru_gloves','clothe'))).toBe('fabric_swipe');
 expect(newMapActionSound(request('ru_coat','clothe'))).toBe('fabric_swipe');
 expect(newMapActionSound(request('rw_meal_pick','pick'))).toBe('tray_pick');
});

import {graspedLift} from '../src/travel/objectMotion';
it('keeps a picked object on its surface until the palm arrives',()=>{
 expect(graspedLift(.40,undefined)).toBe(0);
 expect(graspedLift(.46,.46)).toBe(0);
 expect(graspedLift(1,.46)).toBeCloseTo(1);
 expect(graspedLift(.59,undefined)).toBe(0);
 expect(graspedLift(1,undefined)).toBeCloseTo(1);
});

it('taps the card on the reader the moment it arrives',()=>{
 expect(travelSoundPhase(request('coffee_pay','card'))).toBe(.5);
 expect(travelSoundPhase(request('sg_pay','card'))).toBe(.5);
});
