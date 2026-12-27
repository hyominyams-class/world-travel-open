import { describe, expect, it } from 'vitest';
import { GameSession } from '../src/core/GameSession';
import { JourneySession } from '../src/journey/JourneySession';
import { JourneyProgressStore } from '../src/journey/ProgressStore';
import type { WeatherScenario } from '../src/shared/contracts';

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function scenario(season: WeatherScenario['season'] = 'summer', id = 'seoul-journey'): WeatherScenario {
  const start = 1_700_000_000;
  const sample = {
    sourceEpochSeconds: start,
    temperatureC: 28,
    relativeHumidityPct: 60,
    precipitationMm: 0,
    snowfallCm: 0,
    windSpeedMps: 2,
    windDirectionDeg: 180,
    cloudCoverPct: 20,
    shortwaveWm2: 500,
  };
  return {
    schemaVersion: 1,
    id,
    regionId: 'seoul',
    season,
    title: '서울 날씨',
    description: '체크포인트 테스트',
    timeZone: 'Asia/Seoul',
    playbackDurationSeconds: 3_600,
    sourceStartEpochSeconds: start,
    sourceEndEpochSeconds: start + 3_600,
    source: { provider: 'test', url: 'https://example.test', dataset: 'fixture', retrievedAt: '2026-09-09', attribution: 'test' },
    samples: [sample, { ...sample, sourceEpochSeconds: start + 3_600 }],
  };
}

describe('journey checkpoints', () => {
  it('restores the matching scenario state without carrying transient pauses', () => {
    const storage = new MemoryStorage();
    const progressStore = new JourneyProgressStore({ storage, keyPrefix: 'restore-test' });
    const weather = scenario();
    const first = new JourneySession(weather, { progressStore, idFactory: () => 'stable-trip-id' });
    first.act('weather-board');
    first.equip('umbrella');
    first.setPaused('reading', true);
    first.setZone('myeongdong');
    first.setPaused('reading', false);
    first.act('myeongdong-sign');
    first.setZone('cafe');
    first.act('cafe-weather');

    const restored = new JourneySession(weather, { progressStore });
    const snapshot = restored.getSnapshot();

    expect(snapshot.zone).toBe('cafe');
    expect(snapshot.facts).toEqual(['weather-board', 'myeongdong-sign', 'cafe-weather']);
    expect(snapshot.simulation.equipment.umbrella).toBe(true);
    expect(snapshot.simulation.paused).toBe(false);
    expect(snapshot.notice).toBe('이어서 탐험해요');
  });

  it('keeps seasons and scenario ids isolated', () => {
    const storage = new MemoryStorage();
    const progressStore = new JourneyProgressStore({ storage, keyPrefix: 'season-test' });
    const summer = scenario('summer');
    const summerSession = new JourneySession(summer, { progressStore });
    summerSession.act('weather-board');
    summerSession.setZone('myeongdong');
    summerSession.act('myeongdong-sign');

    const winter = new JourneySession(scenario('winter'), { progressStore });
    expect(winter.getSnapshot()).toMatchObject({ zone: 'cityhall', season: 'winter', facts: [] });
    expect(winter.getSnapshot().simulation.pauseReasons).toContain('intro');

    const otherScenario = new JourneySession(scenario('summer', 'different-scenario'), { progressStore });
    expect(otherScenario.getSnapshot()).toMatchObject({ zone: 'cityhall', facts: [] });
  });

  it('returns null for malformed checkpoint data and reports blocked storage writes', () => {
    const weather = scenario();
    const malformed = new MemoryStorage();
    malformed.setItem('bad:seoul-journey:summer', '{not-json');
    const malformedStore = new JourneyProgressStore({ storage: malformed, keyPrefix: 'bad' });
    expect(malformedStore.load(weather)).toBeNull();

    const blocked = {
      getItem: () => null,
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => undefined,
      clear: () => undefined,
      key: () => null,
      length: 0,
    } as Storage;
    const blockedStore = new JourneyProgressStore({ storage: blocked });
    const checkpoint = {
      schemaVersion: 1 as const,
      scenarioId: weather.id,
      season: weather.season,
      tripId: 'blocked-test',
      zone: 'cityhall' as const,
      facts: [],
      journal: [],
      simulation: new GameSession(weather).createCheckpoint(),
      updatedAt: '2026-09-09T00:00:00.000Z',
    };

    expect(blockedStore.save(checkpoint)).toMatchObject({ persistent: false });
  });
});
