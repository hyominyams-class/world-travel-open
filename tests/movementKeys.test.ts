import {afterEach,describe,expect,it,vi} from 'vitest';
import {MovementKeys} from '../src/life/movementKeys';

describe('30 Hz directional input',()=>{
  afterEach(()=>vi.restoreAllMocks());
  it('samples a completed tap once even if both events arrive on a skipped tick',()=>{
    vi.spyOn(performance,'now').mockReturnValue(8);
    const keys=new MovementKeys();
    keys.add('w');keys.delete('w');
    expect(keys.has('w')).toBe(false);
    expect(keys.active('w',33.33)).toBe(true);
    keys.sampled();
    expect(keys.active('w',66.67)).toBe(false);
  });
  it('does not add another step on release after a held or repeated key',()=>{
    const keys=new MovementKeys();
    keys.add('arrowup');keys.sampled();
    keys.add('arrowup');
    expect(keys.active('arrowup',performance.now())).toBe(true);
    keys.delete('arrowup');
    expect(keys.active('arrowup',performance.now())).toBe(false);
  });
  it('discards old gestures and cancels both held and fleeting directions on blur',()=>{
    vi.spyOn(performance,'now').mockReturnValue(0);
    const keys=new MovementKeys();
    keys.add('a');keys.delete('a');
    expect(keys.active('a',101)).toBe(false);
    keys.add('d');keys.add('w');keys.delete('w');
    keys.clear();
    expect(keys.active('d',42)).toBe(false);
    expect(keys.active('w',42)).toBe(false);
  });
});
