import {describe,it,expect} from 'vitest';
import {FramePacer,pacedFrameRequester} from '../src/life/framePacing';
describe('display jitter at the capped rendering deadline',()=>{
 it.each([30,60])('keeps %i fps on a 120 Hz display without a late extra display tick',fps=>{
  const pacer=new FramePacer(),frames:number[]=[];
  for(let i=0;i<1200;i++){const time=i*1000/120+(i%3-1)*.4;if(pacer.accept(time,fps))frames.push(time);}
  const intervals=frames.slice(1).map((t,i)=>t-frames[i]);
  expect(frames.length).toBeGreaterThanOrEqual(fps*10-1);expect(frames.length).toBeLessThanOrEqual(fps*10+1);
  expect(Math.max(...intervals)).toBeLessThan(1000/fps+1);expect(pacer.fps).toBeCloseTo(fps,0);
 });
 it('changes between menu and game rates immediately without a catch-up burst',()=>{
  const pacer=new FramePacer();expect(pacer.accept(0,30)).toBe(true);
  expect(pacer.accept(5,15)).toBe(true);expect(pacer.accept(10,15)).toBe(false);
  expect(pacer.accept(1000,30)).toBe(true);expect(pacer.accept(1001,30)).toBe(false);
 });
 it('keeps the average 30 fps rate on a 60 Hz display',()=>{
  const pacer=new FramePacer();let count=0;
  for(let i=0;i<600;i++)if(pacer.accept(i*1000/60+(i%2?-.3:.3),30))count++;
  expect(count).toBe(300);
 });
 it.each([60,90,120])('keeps 24 fps on a %i Hz display and can switch back to standard',refresh=>{
  const pacer=new FramePacer();let count=0;
  for(let i=0;i<refresh*10;i++)if(pacer.accept(i*1000/refresh+(i%3-1)*.4,24))count++;
  expect(count).toBeGreaterThanOrEqual(239);expect(count).toBeLessThanOrEqual(241);
  expect(pacer.accept(10000,30)).toBe(true);expect(pacer.accept(10001,30)).toBe(false);
 });
 it('does not render a burst after a late game frame',()=>{
  const pacer=new FramePacer();expect(pacer.accept(0,30)).toBe(true);
  expect(pacer.accept(80,30)).toBe(true);expect(pacer.accept(88,30)).toBe(false);
 });
 it('cancels the latest native callback after skipped display ticks',()=>{
  let serial=0,presented=0;const callbacks=new Map<number,FrameRequestCallback>();
  const requester=pacedFrameRequester(new FramePacer(),()=>30,callback=>{callbacks.set(++serial,callback);return serial;},handle=>{callbacks.delete(handle);});
  const deliver=(time:number)=>{const [id,callback]=callbacks.entries().next().value!;callbacks.delete(id);callback(time);};
  requester.requestAnimationFrame(()=>presented++);deliver(0);
  const id=requester.requestAnimationFrame(()=>presented++);deliver(8);deliver(16);
  requester.cancelAnimationFrame(id);expect(callbacks.size).toBe(0);expect(presented).toBe(1);
 });
 it('reports display ticks it withholds so deferred work can use them (1-4)',()=>{
  const callbacks=new Map<number,FrameRequestCallback>();let serial=0,presented=0;const skipped:number[]=[];
  const requester=pacedFrameRequester(new FramePacer(),()=>30,callback=>{callbacks.set(++serial,callback);return serial;},handle=>{callbacks.delete(handle);},time=>skipped.push(time));
  const deliver=(time:number)=>{const [id,callback]=callbacks.entries().next().value!;callbacks.delete(id);callback(time);};
  const loop=()=>requester.requestAnimationFrame(()=>{presented++;loop();});loop();
  for(let i=0;i<120;i++)deliver(i*1000/60);
  expect(presented).toBe(60);expect(skipped).toHaveLength(60);
  expect(skipped.every(time=>Math.round(time*60/1000)%2===1)).toBe(true);
 });
 it('separates withheld display ticks from accepted ticks during optional QA recording',()=>{
  const pacer=new FramePacer();pacer.startTrace();
  expect(pacer.lastTraceIndex).toBeUndefined();
  for(const [index,ms] of [0,8.33,16.67,42,48.5,59].entries()){
   pacer.accept(ms,60);
   expect(pacer.lastTraceIndex).toBe(index);
  }
  const trace=pacer.stopTrace();
  expect(trace.map(tick=>tick.timestamp)).toEqual([0,8.33,16.67,42,48.5,59]);
  expect(trace.map(tick=>tick.accepted)).toEqual([true,false,true,true,true,false]);
  pacer.accept(65,60);
  expect(pacer.lastTraceIndex).toBeUndefined();
  expect(pacer.stopTrace()).toEqual([]);
 });
});
