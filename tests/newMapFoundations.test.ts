import {describe,it,expect} from 'vitest';
import {advanceEvent,driftTiming,eventPhase,freshEvent,presentationReady,rainTiming,skipEvent,startEvent,validEvent} from '../src/travel/newMaps/authoredEvent';
import {protectionAt,retainedRoom,type RoomVolume} from '../src/life/roomVolumes';
import {heightAt,validHeightField,encodeHeightField} from '../src/life/heightField';
import {groundHeight} from '../src/life/navigation';
import {rwandaSteps} from '../src/travel/rwanda/story';
import {russiaSteps} from '../src/travel/russia/story';
import {newMapQuizzes} from '../src/travel/newMaps/quizzes';
import {messages,translate} from '../src/i18n/catalog';

describe('new-map weather presentation and escape paths',()=>{
 for(const timing of [rainTiming,driftTiming])it(`holds before shelter, presents the peak then clears in ${timing.presentationSeconds}s`,()=>{
  let event=startEvent(freshEvent());
  const tick=(sheltered:boolean,presenting=false)=>event=advanceEvent(event,timing,{seconds:.25,paused:false,sheltered,presenting,peakVisible:presenting});
  for(let i=0;i<500;i++)tick(false);
  expect(eventPhase(event,timing)).toBe('warning');expect(event.seenPeak).toBe(false);expect(presentationReady(event,timing)).toBe(false);
  while(!presentationReady(event,timing))tick(true);
  for(let i=0;i<64;i++)tick(true,true);
  expect(event.completed).toBe(true);expect(event.seenPeak).toBe(true);expect(validEvent(event,timing)).toBe(true);
  expect(advanceEvent(event,timing,{seconds:99,paused:false,sheltered:false,presenting:false,peakVisible:false})).toBe(event);
 });
 it('freezes every paused frame and discards suspended-tab catch-up',()=>{
  const event=startEvent(freshEvent());
  expect(advanceEvent(event,rainTiming,{seconds:999,paused:true,sheltered:true,presenting:true,peakVisible:true})).toBe(event);
  expect(advanceEvent(event,rainTiming,{seconds:999,paused:false,sheltered:true,presenting:false,peakVisible:false}).elapsedActiveSeconds).toBe(.25);
 });
 it('skipping never manufactures a seen peak; conflicting persisted clocks are rejected',()=>{
  const skipped=skipEvent(freshEvent(),rainTiming);
  expect(skipped.seenPeak).toBe(false);expect(validEvent(skipped,rainTiming)).toBe(true);
  expect(validEvent({...skipped,completed:false},rainTiming)).toBe(false);
  expect(validEvent({...freshEvent(),seenPeak:true},rainTiming)).toBe(false);
  expect(validEvent({...freshEvent(),elapsedActiveSeconds:NaN},rainTiming)).toBe(false);
 });
});
describe('shared ground and position-based protection',()=>{
 it('encodes negative and positive terrain heights within a millimetre for rain shaders',()=>{const field={originX:0,originZ:0,cellSize:10,columns:2,rows:2,heights:[-2,3,11,4.5]},encoded=encodeHeightField(field);field.heights.forEach((height,i)=>{const decoded=encoded.minimum+(encoded.data[i*4]*256+encoded.data[i*4+1])/65535*encoded.range;expect(Math.abs(decoded-height)).toBeLessThan(.001);});});
 const room:RoomVolume={id:'shelter',polygon:[[-2,-2],[2,-2],[2,2],[-2,2]],minY:0,maxY:3,ceilingY:3,kind:'interior',windAttenuation:.95,audioZone:'room',entryAnchors:[[0,0,2]]};
 it('distinguishes an open roof, a windbreak and an interior without changing outdoor weather',()=>{
  expect(protectionAt([room],[0,1,0])).toMatchObject({indoors:true,blocksRain:true});
  expect(protectionAt([{...room,kind:'roof'}],[0,1,0])).toMatchObject({indoors:false,blocksRain:true});
  expect(protectionAt([{...room,kind:'windbreak'}],[0,1,0])).toMatchObject({indoors:false,blocksRain:false});
  expect(protectionAt([room],[0,4,0]).blocksRain).toBe(false);
  expect(retainedRoom([room],[2.1,1,0],room.id)).toBe(room);
  expect(protectionAt([room],[2.1,1,0]).blocksRain).toBe(false);
  expect(retainedRoom([room],[2.2,1,0],room.id)).toBeUndefined();
 });
 it('grounds diagonal slopes on the same triangles as the terrain mesh and preserves old slopes',()=>{
  const heightField={originX:0,originZ:0,cellSize:10,columns:2,rows:2,heights:[0,1,0,2]};
  expect(validHeightField(heightField)).toBe(true);expect(heightAt(heightField,5,5)).toBe(1);
  expect(groundHeight({floorY:.1,heightField},5,5)).toBe(1.1);
  expect(groundHeight({floorY:.1,terrain:{kind:'slope',northOffset:10,slope:.1,maxHeight:3}},5,5)).toBe(.6);
  expect(validHeightField({...heightField,heights:[1]})).toBe(false);
  expect(groundHeight({floorY:0,heightField,surfaceLevels:[{id:'floor',minX:0,maxX:10,minZ:0,maxZ:10,height:3}]},5,5)).toBe(3);
 });
});
describe('authored two-country content',()=>{
 it('registers all sixty objectives and twenty guide intros in all three languages',()=>{
  for(const steps of [rwandaSteps,russiaSteps]){
   expect(steps).toHaveLength(30);expect(new Set(steps.map(s=>s.id)).size).toBe(30);
   expect(new Set(steps.map(s=>s.place)).size).toBe(3);
   expect(steps.filter(s=>s.presentationPolicy==='actionThenGuide')).toHaveLength(4);
   for(const step of steps){
    const key=`travel.step.${step.id}` as keyof typeof messages;
    for(const locale of ['ko','en','es'] as const)expect(translate(locale,key)).not.toBe(key);
    if(step.guide){const [prefix,...name]=step.guide.split('_');expect(messages[`${'travel'}.${prefix}.guide.${name.join('_')}.1` as keyof typeof messages]).toHaveLength(3);}
   }
  }
 });
 it('has three choices, one correct answer and localized feedback for every answer',()=>{
  expect(Object.keys(newMapQuizzes)).toHaveLength(10);
  for(const [id,quiz] of Object.entries(newMapQuizzes)){
   expect(quiz.options).toHaveLength(3);expect(quiz.options.filter(x=>x===quiz.correct)).toHaveLength(1);
   for(const part of ['question',...quiz.options,...quiz.options.map(x=>'reply.'+x)])expect(messages[`travel.quiz.${id}.${part}` as keyof typeof messages]).toHaveLength(3);
  }
 });
});
