import {describe,it,expect,vi} from 'vitest';
import {newTravel,reduceTravel,migrateTravel,validTravel,retainTravelPhotos,type TravelPhoto} from '../src/travel/state';
import {koreaSteps} from '../src/travel/story';
import {photoSubjects} from '../src/travel/photo';
vi.mock('../src/life/photoStore',()=>({savePhoto:vi.fn().mockRejectedValue(Error('quota')),loadPhoto:vi.fn(),deletePhotos:vi.fn().mockResolvedValue(undefined)}));
import {persistPhoto,readPhoto,discardPhoto,canCapturePhoto,MAX_PENDING_PHOTOS} from '../src/travel/photoMemory';
import {serviceReaction} from '../src/travel/serviceEvents';

describe('v5 photo completion receipts',()=>{
 const accepted=()=>{const s=newTravel();s.mode='country';s.kr.index=koreaSteps.findIndex(st=>st.id==='coffee_stand');s.kr.completed=koreaSteps.slice(0,s.kr.index).map(st=>st.id);return reduceTravel(s,{type:'photoAccepted',id:'rain_window',runId:s.kr.runId,photo:{id:'rain-evidence',place:'cafe',minute:780,mission:'rain_window',subject:photoSubjects.rain_window.subject}});};
 it('retains required photos after more than 40 photographs',()=>{
  let s=accepted();for(let i=0;i<50;i++)s=reduceTravel(s,{type:'photo',id:'free-'+i,place:'cafe',minute:780});
  expect(s.kr.photos).toHaveLength(40);expect(s.kr.photos.some(p=>p.id==='rain-evidence')).toBe(true);expect(validTravel(s)).toBe(true);
 });
 it('album or blob loss cannot undo a completed activity',()=>{const s=accepted();s.kr.photos=[];expect(validTravel(s)).toBe(true);expect(migrateTravel(s)?.kr.activities.rain_window.status).toBe('complete');});
 it('preserves earlier street photos and completion after the cafe subject changes',()=>{const s=accepted();s.kr.photos[0].subject='myeongdong-opposite-street';expect(validTravel(s)).toBe(true);const restored=migrateTravel(s)!;expect(restored.kr.activities.rain_window.status).toBe('complete');expect(restored.kr.photos[0].subject).toBe('myeongdong-opposite-street');});
 it('migrates a v4 receipt even with its album item already missing',()=>{const s:any=accepted();s.version=4;s.kr.photos=[];delete s.kr.photoCompletions;const restored=migrateTravel(s)!;expect(restored.version).toBe(10);expect(restored.kr.completed).toEqual(s.kr.completed);expect(restored.kr.photoCompletions.rain_window?.photoId).toBe('rain-evidence');});
 it('does not manufacture completion for a pending mission',()=>{const s:any=newTravel();s.version=4;delete s.kr.photoCompletions;expect(migrateTravel(s)?.kr.photoCompletions).toEqual({});});
 it('keeps pending photos even when all album entries are protected',()=>{const photos:TravelPhoto[]=Array.from({length:42},(_,i)=>({id:String(i),place:'cafe',minute:780,storage:'session'}));expect(retainTravelPhotos(photos,'run')).toEqual(photos);});
 it('limits additional capture without evicting earlier failed saves',async()=>{
  const blob=new Blob(['image'],{type:'image/jpeg'});
  for(let i=0;i<MAX_PENDING_PHOTOS;i++)expect(await persistPhoto('quota-'+i,blob)).toBe('session');
  expect(canCapturePhoto()).toBe(false);await expect(persistPhoto('overflow',blob)).rejects.toThrow('capacity');expect(await readPhoto('quota-0')).toBe(blob);
  for(let i=0;i<MAX_PENDING_PHOTOS;i++)await discardPhoto('quota-'+i);expect(canCapturePhoto()).toBe(true);
 });
});
describe('service presentation events',()=>{
 it('separates start, successful completion and cancellation',()=>{expect(serviceReaction('clerk',{id:'umbrella_pay',nonce:1,phase:'start'})).toEqual({clip:'scan'});expect(serviceReaction('clerk',{id:'umbrella_pay',nonce:1,phase:'cancel'})).toEqual({clip:'idle'});expect(serviceReaction('clerk',{id:'umbrella_pay',nonce:1,phase:'complete'})?.message).toBe('travel.service.paid');});
 it('does not react to other scenes or ordinary player drinking',()=>{expect(serviceReaction('barista',{id:'snack_pay',nonce:1,phase:'start'})).toBeUndefined();expect(serviceReaction('vendor',{id:'hotDrinkDrink',nonce:2,phase:'start'})).toBeUndefined();});
});
