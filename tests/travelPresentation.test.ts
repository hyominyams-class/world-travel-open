import {it,expect} from 'vitest';
import {libraryLighting} from '../src/life/libraryLighting';
import {loadSensory} from '../src/travel/comfort';
it('keeps a consistent library light profile under storms',()=>{const day=libraryLighting(0,0,0),storm=libraryLighting(0,1,1);expect(storm.exposure).toBeLessThan(day.exposure);expect(storm.sun).toBeLessThan(day.sun);expect(storm.fill).toBeGreaterThan(0);expect(libraryLighting(1,0,0).lamp).toBeGreaterThan(day.lamp);});
it('honors the saved sensory preference and tolerates blocked storage',()=>{expect(loadSensory({getItem:()=> 'off'})).toBe('off');expect(loadSensory({getItem:()=>{throw new Error('blocked');}})).toBe('full');});
