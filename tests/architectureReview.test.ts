import { describe, expect, it } from 'vitest';
import { architectureReview } from '../src/life/architectureReview';

describe('architecture comparison isolation', () => {
  it('cannot override live gameplay, other places, or production cameras', () => {
    expect(architectureReview('?architecture=C1', false, true, 'cityhall')).toBeUndefined();
    expect(architectureReview('?architecture=C1', true, false, 'cityhall')).toBeUndefined();
    expect(architectureReview('?architecture=C1', true, true, 'library')).toBeUndefined();
  });
  it('accepts only known cameras and leaves ordinary previews alone', () => {
    for (const query of ['', '?architecture=toString', '?architecture=__proto__', '?architecture=C6']) {
      expect(architectureReview(query, true, true, 'cityhall')).toBeUndefined();
    }
    expect(architectureReview('?architecture=C3', true, true, 'cityhall')).toMatchObject({camera:'C3', width:1600, height:900});
  });
});
