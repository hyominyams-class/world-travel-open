import {describe,expect,it} from 'vitest';
import {isPerfQaHost,parsePerfFlags,perfFlagDefaults,resolvePerfFlags} from '../src/life/perfFlags';
import {frameBudget,longFrameSource,percentile,summarizeFrames,summarizeReveal,type FrameSample} from '../src/life/perfStats';

const frame=(t:number,interval:number,extra:Partial<FrameSample>={}):FrameSample=>({t,interval,logic:2,render:8,gpu:6,draws:{main:100,shadow:50,probe:0,target:0},...extra});

describe('perf flags',()=>{
 it('parses +/- tokens and ignores unknown names',()=>{
  expect(parsePerfFlags('+recorder,-nothing,unknown')).toEqual({recorder:true});
  expect(parsePerfFlags('-recorder')).toEqual({recorder:false});
  expect(parsePerfFlags('1')).toEqual({recorder:true});
  expect(parsePerfFlags(null)).toEqual({});
 });
 it('ignores overrides outside QA hosts',()=>{
  expect(resolvePerfFlags({search:'?perf=1',stored:'+recorder',qaHost:false})).toEqual(perfFlagDefaults);
 });
 it('lets the URL win over storage on QA hosts',()=>{
  expect(resolvePerfFlags({search:'?qa=1&perf=-recorder',stored:'+recorder',qaHost:true}).recorder).toBe(false);
  expect(resolvePerfFlags({search:'?qa=1',stored:'+recorder',qaHost:true}).recorder).toBe(true);
 });
 it('treats only the dev server and local QA URLs as QA hosts',()=>{
  expect(isPerfQaHost({hostname:'127.0.0.1',search:'?qa=1'},false)).toBe(true);
  expect(isPerfQaHost({hostname:'example.org',search:'?qa=1'},false)).toBe(false);
  expect(isPerfQaHost({hostname:'192.168.0.5',search:''},true)).toBe(true);
  expect(isPerfQaHost({hostname:'192.168.0.5',search:''},false,true)).toBe(true);
  expect(isPerfQaHost({hostname:'192.168.0.5',search:'?qa=1'},false,false)).toBe(false);
 });
});

describe('frame budget statistics',()=>{
 it('uses nearest-rank percentiles',()=>{
  expect(percentile([1,2,3,4,5,6,7,8,9,10],.95)).toBe(10);
  expect(percentile([1,2,3,4],.5)).toBe(2);
  expect(percentile([],.5)).toBeNull();
 });
 it('passes a steady 30fps run and fails a run with a missed vsync share above 2%',()=>{
  const steady=Array.from({length:100},(_,i)=>frame(i*33.3,33.3));
  expect(summarizeFrames(steady).pass.all).toBe(true);
  const jittery=steady.map((f,i)=>i%20===0?{...f,interval:50}:f);
  const summary=summarizeFrames(jittery);
  expect(summary.slowShare).toBe(.05);
  expect(summary.pass.slow).toBe(false);
  expect(summary.pass.all).toBe(false);
 });
 it('fails on any stall over 100ms even with a good p95',()=>{
  const frames=Array.from({length:200},(_,i)=>frame(i*33.3,i===50?120:33.3));
  const summary=summarizeFrames(frames);
  expect(summary.intervalP95).toBe(33.3);
  expect(summary.stalls).toBe(1);
  expect(summary.pass.all).toBe(false);
 });
 it('reports median draws by pass and ignores missing GPU samples',()=>{
  const summary=summarizeFrames([frame(0,33,{gpu:null}),frame(33,33,{gpu:10,draws:{main:200,shadow:20,probe:0,target:4}}),frame(66,33,{gpu:12,draws:{main:200,shadow:20,probe:0,target:4}})]);
  expect(summary.draws).toEqual({main:200,shadow:20,probe:0,target:4});
  expect(summary.gpuP50).toBe(10);
 });
 it('reports the render split only from frames that measured it',()=>{
  const summary=summarizeFrames([frame(0,33),frame(33,33,{animation:2,updates:5,submit:9}),frame(66,33,{animation:4,updates:7,submit:11})]);
  expect([summary.animationP50,summary.updatesP50,summary.submitP50]).toEqual([2,5,9]);
 });
 it('attributes long frames to React, rendering and workers',()=>{
  expect(longFrameSource({invoker:'MessagePort.onmessage',type:'event-listener',source:'/node_modules/.vite/deps/react-dom_client.js'})).toBe('react');
  expect(longFrameSource({invoker:'FrameRequestCallback',type:'user-callback',source:'/src/life/framePacing.ts'})).toBe('render');
  expect(longFrameSource({invoker:'Worker.onmessage',type:'event-listener',source:'/assets/decoders/meshopt_decoder.js'})).toBe('worker');
  expect(longFrameSource({invoker:'MessagePort.onmessage',type:'event-listener',source:'/assets/index-C1x2.js'})).toBe('react');
  expect(longFrameSource({invoker:'FrameRequestCallback',type:'user-callback',source:'/assets/third-person-CCu4.js'})).toBe('render');
  const summary=summarizeFrames([frame(0,33)],[{start:0,duration:80,blocking:30,styleAndLayout:5,scripts:[{invoker:'MessagePort.onmessage',type:'event-listener',source:'react-dom_client.js',duration:40}]}]);
  expect(summary.longFrames.bySource.react).toBe(40);
 });
 it('judges the reveal window by stalls only',()=>{
  expect(summarizeReveal([16,33,90]).pass).toBe(true);
  expect(summarizeReveal([16,33,frameBudget.stallMs+1]).pass).toBe(false);
 });
});
