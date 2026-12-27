import {placeAudioEvents,countryAudioEvents} from '../src/life/audioPreload';
import {actionCuePlan} from '../src/life/LifeSoundscape';
import {expect,it} from 'vitest';
import {dressingFrame,wearSeconds} from '../src/travel/wardrobe';

import {vi,afterEach} from 'vitest';
import {readWardrobe,saveOutfit,slotFor,garments,garmentLabels} from '../src/travel/wardrobe';
import {messages} from '../src/i18n/catalog';
import {countryDefinitions} from '../src/travel/countries';
import {visitOptions} from '../src/travel/culture/explore';
import {newTravel,validTravel} from '../src/travel/state';

afterEach(()=>vi.unstubAllGlobals());
it('preserves layers and gloves and ignores invalid saved slots',()=>{
 const storage=new Map<string,string>();
 vi.stubGlobal('localStorage',{setItem:(k:string,v:string)=>storage.set(k,v),getItem:(k:string)=>storage.get(k)});
 saveOutfit({layer:'eg_prepare',gloves:'ru_gloves'});
 expect(readWardrobe()).toEqual({layer:'eg_prepare',gloves:'ru_gloves'});
 saveOutfit({layer:'gloves',gloves:'coat'});
 expect(readWardrobe()).toEqual({});
});
it('covers all authored clothing actions and does not change a travel save',()=>{
 const s=newTravel(),original=JSON.stringify(s);
 const targets=Object.values(countryDefinitions).flatMap(c=>c.steps.filter(step=>step.kind==='clothe').map(step=>step.id));
 expect(targets.sort()).toEqual([...garments].sort());
 const places=new Set(['library',...Object.values(countryDefinitions).flatMap(c=>visitOptions(c.id))]);
 expect(places.size).toBeGreaterThanOrEqual(21);
 for(const place of places){
  for(const events of [placeAudioEvents(place),countryAudioEvents(place)]){
   expect(events.filter(event=>event==='fabric_swipe'),place).toHaveLength(1);
   expect(events,place).not.toContain('coat_zip');
  }
 }
 expect(actionCuePlan('fabric_swipe')?.map(cue=>cue.asset)).toEqual(['clothPull']);
 for(const id of garments){
  expect(messages[garmentLabels[id]].every(text=>!!text)).toBe(true);
  saveOutfit({[slotFor(id)]:id});
 }
 expect(JSON.stringify(s)).toBe(original);
 expect(validTravel(s)).toBe(true);
});

it.each(garments)('uses one short motion for %s',id=>{
 expect(wearSeconds).toBeGreaterThan(0);
 expect(wearSeconds).toBeLessThan(1);
 expect(dressingFrame(id,-1)?.t).toBe(0);
 expect(dressingFrame(id,.5)?.t).toBe(.5);
 expect(dressingFrame(id,2)?.t).toBe(1);
 expect(messages['dress.wear'][0]).toBe('착용');
});
