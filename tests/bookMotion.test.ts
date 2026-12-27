import {describe,expect,it} from 'vitest';
import {BOOK_OPEN_ANGLE,BOOK_REACH_LEAN,bookOpenMotion,bookReachLean} from '../src/travel/objectMotion';

describe('standing travel-book motion',()=>{
 it('reaches, opens fully and returns both hands without crouching',()=>{
  const start=bookOpenMotion(0),turn=bookOpenMotion(.55),done=bookOpenMotion(1);
  expect(start).toEqual({angle:0,coverContact:0,spineContact:0,crouch:0});
  expect(turn.angle).toBeGreaterThan(BOOK_OPEN_ANGLE*.4);
  expect(turn.coverContact).toBe(1);expect(turn.spineContact).toBe(1);
  expect(done.angle).toBe(BOOK_OPEN_ANGLE);
  expect(done.coverContact).toBe(0);expect(done.spineContact).toBe(0);expect(done.crouch).toBe(0);
 });
});

describe('book reach waist bend',()=>{
 it('bends into the grip or release and stands upright while carrying',()=>{
  for(const kind of ['pick','place'] as const){
   const samples=Array.from({length:101},(_,i)=>bookReachLean(kind,i/100));
   expect(samples[0]).toBe(0);expect(samples[100]).toBe(0);
   expect(Math.max(...samples)).toBeGreaterThan(BOOK_REACH_LEAN*.9);
   expect(Math.max(...samples)).toBeLessThanOrEqual(BOOK_REACH_LEAN);
  }
  // Peak bend coincides with the hands meeting the book: grip at .42, release at .72.
  expect(bookReachLean('pick',.42)).toBeGreaterThan(BOOK_REACH_LEAN*.9);
  expect(bookReachLean('place',.72)).toBeGreaterThan(BOOK_REACH_LEAN*.9);
  expect(bookReachLean('pick',.9)).toBeLessThan(BOOK_REACH_LEAN*.05);
 });
});
