import { describe, expect, it } from 'vitest';
import { environmentWeights } from '../src/life/outdoorEnvironment';

describe('weather reflection transitions',()=>{
  it('removes all daytime radiance at night and restores clear weather exactly',()=>{
    expect(environmentWeights(0,0)).toEqual([1,0,0]);
    expect(environmentWeights(0,1)).toEqual([0,1,0]);
    expect(environmentWeights(1,0)).toEqual([0,0,1]);
    expect(environmentWeights(1,1)).toEqual([0,0,1]);
    expect(environmentWeights(0,0)).toEqual([1,0,0]);
  });
  it('preserves total radiance weight continuously through mixed sky conditions',()=>{
    for(let night=0;night<=1;night+=.1)for(let cloud=0;cloud<=1;cloud+=.1){
      const weights=environmentWeights(night,cloud);
      expect(weights.reduce((sum,v)=>sum+v,0)).toBeCloseTo(1);
      expect(weights.every(v=>v>=0&&v<=1)).toBe(true);
      const next=environmentWeights(night+.001,cloud+.001);
      expect(Math.max(...weights.map((v,i)=>Math.abs(v-next[i])))).toBeLessThan(.003);
    }
  });
});
