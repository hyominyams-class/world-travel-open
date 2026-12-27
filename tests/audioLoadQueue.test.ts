import {describe,it,expect,vi} from 'vitest';
import {AudioLoadQueue} from '../src/life/AudioLoadQueue';
import {placeAudioEvents} from '../src/life/audioPreload';
import {actionCuePlan} from '../src/life/LifeSoundscape';
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
describe('bounded audio work',()=>{
 it('keeps two complete fetch/decode jobs active, allows priority changes and deduplicates pending work',async()=>{
  const q=new AudioLoadQueue(),started:string[]=[],finish=new Map<string,()=>void>();
  const job=(key:string)=>()=>new Promise<void>(r=>{started.push(key);finish.set(key,r);});
  const a=q.enqueue('a',5,job('a')),b=q.enqueue('b',5,job('b')),c=q.enqueue('c',10,job('c')),d=q.enqueue('d',10,job('d'));
  expect(q.enqueue('a',0,job('duplicate'))).toBe(a);await flush();expect(started).toEqual(['a','b']);expect(q.stats.peak).toBe(2);
  q.prioritize('d',-10);finish.get('a')!();await a;await flush();expect(started).toEqual(['a','b','d']);
  finish.get('b')!();await b;await flush();expect(started).toEqual(['a','b','d','c']);
  finish.get('c')!();finish.get('d')!();await Promise.all([c,d]);expect(q.stats.active).toBe(0);q.dispose();
 });
 it('pauses pending work on mute and resumes it without restarting in-flight jobs',async()=>{
  const q=new AudioLoadQueue(1),starts:string[]=[],finish: (()=>void)[]=[];
  const a=q.enqueue('a',0,()=>new Promise<void>(r=>{starts.push('a');finish.push(r);})),b=q.enqueue('b',0,async()=>{starts.push('b');});
  await flush();q.pause();finish[0]();await a;await flush();expect(starts).toEqual(['a']);expect(q.stats.pending).toBe(1);
  q.resume();await b;expect(starts).toEqual(['a','b']);q.dispose();
 });
 it('aborts active fetches, resolves cancelled pending promises and never starts work after dispose',async()=>{
  const q=new AudioLoadQueue(1),pending=vi.fn();let signal!:AbortSignal,finish!:()=>void;
  const a=q.enqueue('a',0,s=>{signal=s;return new Promise<void>(r=>finish=r);}),b=q.enqueue('b',1,pending);
  await flush();q.dispose();await b;expect(signal.aborted).toBe(true);finish();await a;q.resume();await q.enqueue('c',0,pending);await flush();expect(pending).not.toHaveBeenCalled();
 });
 it('continues after a failed fetch or decoder',async()=>{
  const q=new AudioLoadQueue(1),success=vi.fn(async()=>{});await Promise.all([q.enqueue('bad',0,async()=>{throw Error('decode');}),q.enqueue('good',1,success)]);expect(success).toHaveBeenCalledOnce();expect(q.stats.active).toBe(0);q.dispose();
 });
 it('prioritizes current-place contact types across five countries without adding playback events',()=>{
  for(const place of ['library','cafe','convenience','myeongdong','gangnam','sg_kampong','sg_rainforest','eg_giza','rw_musanze','ru_tiksi_town','ru_tiksi_tundra'])for(const event of placeAudioEvents(place))expect(actionCuePlan(event),`${place}: ${event}`).not.toBeNull();
  expect(placeAudioEvents('ru_tiksi_town')).toContain('warm_cup_pick');expect(placeAudioEvents('rw_musanze')).toContain('tray_pick');expect(placeAudioEvents('eg_giza')).toContain('foot:camel:earth');expect(placeAudioEvents('library')).not.toContain('foot:snow');
 });
});
