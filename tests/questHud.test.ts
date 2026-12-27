import { describe, expect, it } from 'vitest';
import { translate } from '../src/i18n';
import { currentHudQuest, isQuestMovement } from '../src/life/questHudPresentation';
import { newTrip, reduceTrip, type LifeState } from '../src/life/state';
import { nextThirdPerson } from '../src/life/thirdPersonProgress';

describe('one quest at a time', () => {
  it('changes the weather objective only when the doorway event permits continuing', () => {
    let state: LifeState = { ...newTrip('summer_shower'), stage: 'library_exit_rain' };
    const firstId = currentHudQuest(state).id;
    expect(currentHudQuest(state).waiting).toBe(true);
    expect(nextThirdPerson(state)).toBe(state);
    for (let second = 0; second < 16; second++) state = reduceTrip(state, { type: 'clock', seconds: 1 });
    expect(currentHudQuest(state).waiting).toBe(false);
    expect(currentHudQuest(state).id).not.toBe(firstId);
    expect(nextThirdPerson(state).stage).toBe('return_point');
  });

  it('keeps the quest identity across item choices, clock ticks, and all three languages', () => {
    const state: LifeState = { ...newTrip('autumn_cool'), stage: 'library_select' };
    const before = currentHudQuest(state);
    const selected = reduceTrip(state, { type: 'book', book: 5 });
    expect(currentHudQuest(selected).id).toBe(before.id);
    for (const locale of ['ko', 'en', 'es'] as const) {
      for (const key of [before.title, before.dialogue, before.action]) expect(translate(locale, key)).not.toBe(key);
    }
    expect(currentHudQuest(nextThirdPerson(selected)).id).not.toBe(before.id);
    expect(selected.selectedBook).toBe(5);
  });
});

describe('collapse on player movement', () => {
  it('responds to walking but ignores height changes, noise and scene teleports', () => {
    expect(isQuestMovement([0, 1, 0], [.2, 1, 0])).toBe(true);
    expect(isQuestMovement([0, 1, 0], [0, 1.3, 0])).toBe(false);
    expect(isQuestMovement([0, 1, 0], [.0001, 1, .0001])).toBe(false);
    expect(isQuestMovement([0, 1, 0], [15, 1, 20])).toBe(false);
    expect(isQuestMovement([0, 1, 0], [NaN, 1, 0])).toBe(false);
  });
});
