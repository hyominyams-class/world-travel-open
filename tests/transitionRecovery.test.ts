import {describe,expect,it} from 'vitest';
import {newTravel,reduceTravel,validTravel,currentStep} from '../src/travel/state';
import {recoverFailedTransition} from '../src/travel/transitionRecovery';

describe('arrival destination failure recovery',()=>{
  for(const countryId of ['kr','sg','eg'] as const){
    it(`returns ${countryId} to country selection without replaying or resetting progress`,()=>{
      const ready={...newTravel(),hubIndex:3};
      const origin=reduceTravel(ready,{type:'selectDestination',countryId});
      const result=recoverFailedTransition(origin);
      expect(result.mode).toBe('hub');expect(result.hubIndex).toBe(3);
      expect(currentStep(result).id).not.toBe('cinematic');expect(validTravel(result)).toBe(true);
      expect(result.activeCountry).toBe(countryId);
      expect(result.kr).toBe(origin.kr);expect(result.sg).toBe(origin.sg);expect(result.eg).toBe(origin.eg);
      const retry=reduceTravel(result,{type:'selectDestination',countryId});
      expect(currentStep(retry).id).toBe('cinematic');expect(retry[countryId].runId).toBe(origin[countryId].runId);
    });
  }
  it('keeps ordinary map rollback checkpoints intact',()=>{
    const origin={...newTravel(),mode:'country' as const};
    expect(recoverFailedTransition(origin)).toBe(origin);
  });
});
