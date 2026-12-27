import { describe, expect, it } from 'vitest';
import { SaveStore } from '../src/core/SaveStore';
import { JourneySession } from '../src/journey/JourneySession';
import { JourneyProgressStore } from '../src/journey/ProgressStore';
import type { Exposure, WeatherScenario } from '../src/shared/contracts';
import {translate} from '../src/i18n/catalog';

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();

  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function scenario(season: WeatherScenario['season'] = 'summer', id = `seoul-${season}`): WeatherScenario {
  const start = 1_700_000_000;
  const sample = {
    sourceEpochSeconds: start,
    temperatureC: season === 'winter' ? -3 : 30,
    relativeHumidityPct: 68,
    precipitationMm: 0,
    snowfallCm: 0,
    windSpeedMps: 2,
    windDirectionDeg: 180,
    cloudCoverPct: 25,
    shortwaveWm2: 560,
  };
  return {
    schemaVersion: 1,
    id,
    regionId: 'seoul',
    season,
    title: '서울 날씨',
    description: '여정 테스트',
    timeZone: 'Asia/Seoul',
    playbackDurationSeconds: 3_600,
    sourceStartEpochSeconds: start,
    sourceEndEpochSeconds: start + 3_600,
    source: {
      provider: 'test',
      url: 'https://example.test/weather',
      dataset: 'fixture',
      retrievedAt: '2026-09-09T00:00:00.000Z',
      attribution: 'test',
    },
    samples: [sample, { ...sample, sourceEpochSeconds: start + 3_600 }],
  };
}

const walking: Exposure = {
  rainBlock: 0,
  windBlock: 0,
  shade: 0,
  indoors: false,
  resting: false,
  moving: true,
  distanceMetres: 0.18,
  surface: 'stone',
};

function completeThroughTower(session: JourneySession): void {
  session.act('weather-board');
  session.setZone('myeongdong');
  session.act('myeongdong-sign');
  session.setZone('cafe');
  session.act('cafe-weather');
  session.setZone('namsan');
  session.act('namsan-shade');
  session.act('tower-visit');
}

describe('JourneySession', () => {
  it('localizes scenery feedback by stable action IDs and clears it when another notice takes over', () => {
    const session = new JourneySession(scenario(), { progressStore: null });
    session.setZone('cafe');session.act('cafe-weather');
    expect(session.getSnapshot().noticeMessage?.key).toBe('journey.notice.cafe');
    session.setZone('namsan');expect(session.getSnapshot().noticeMessage).toBeUndefined();
    session.act('namsan-shade');const before=session.getSnapshot(),message=before.noticeMessage!;
    expect(message.key).toBe('journey.notice.namsan');
    const labels=(['ko','en','es'] as const).map(locale=>translate(locale,message.key,message.params));
    expect(new Set(labels).size).toBe(3);expect(session.getSnapshot().facts).toEqual(before.facts);
    session.act('cafe-weather');expect(session.getSnapshot().noticeMessage).toBeUndefined();
    expect(session.getSnapshot().facts).toEqual(before.facts);
  });
  it('preserves simulation and equipment through zone transfers and keeps transfer pauses nested', () => {
    const session = new JourneySession(scenario(), { progressStore: null });
    session.act('weather-board');
    session.equip('umbrella');
    session.advance(0.1, walking);
    const beforeTransfer = session.getSnapshot().simulation;

    session.setPaused('transfer', true);
    session.setPaused('hidden', true);
    session.setZone('myeongdong');
    session.setPaused('transfer', false);
    session.advance(1, walking);
    const duringHidden = session.getSnapshot();

    expect(duringHidden.zone).toBe('myeongdong');
    expect(duringHidden.simulation.equipment.umbrella).toBe(true);
    expect(duringHidden.simulation.activeSeconds).toBe(beforeTransfer.activeSeconds);
    expect(duringHidden.simulation.pauseReasons).toEqual(['hidden']);

    session.setPaused('hidden', false);
    session.advance(0.1, walking);
    expect(session.getSnapshot().simulation.activeSeconds).toBe(beforeTransfer.activeSeconds + 0.1);
  });

  it('keeps a reading pause after the weather board removes only the intro hold', () => {
    const session = new JourneySession(scenario(), { progressStore: null });
    session.setPaused('reading', true);
    session.act('weather-board');
    session.advance(1, walking);

    expect(session.getSnapshot().simulation.pauseReasons).toEqual(['reading']);
    expect(session.getSnapshot().simulation.activeSeconds).toBe(0);

    session.setPaused('reading', false);
    session.advance(0.1, walking);
    expect(session.getSnapshot().simulation.activeSeconds).toBe(0.1);
  });

  it('rejects an action outside its zone and preserves valid early facts for later objectives', () => {
    const session = new JourneySession(scenario(), { progressStore: null });

    session.act('cafe-weather');
    expect(session.getSnapshot().facts).not.toContain('cafe-weather');

    session.setZone('namsan');
    session.act('tower-visit');
    session.act('namsan-shade');
    session.setZone('cafe');
    session.act('cafe-weather');
    session.setZone('cityhall');
    session.act('weather-board');

    expect(session.getSnapshot().facts).toEqual([
      'weather-board',
      'cafe-weather',
      'namsan-shade',
      'tower-visit',
    ]);
    expect(session.getSnapshot().objective).toBe('명동 길 표지를 살펴봐요');

    session.setZone('myeongdong');
    session.act('myeongdong-sign');
    expect(session.getSnapshot().objective).toBe('남산타워를 사진에 담아요');
  });

  it('keeps optional rest facts idempotent and uses cafe rest to refill water', () => {
    const session = new JourneySession(scenario(), { progressStore: null });
    session.equip('water');
    session.equip('water');
    expect(session.getSnapshot().simulation.equipment.water).toBe(1);

    session.setZone('cafe');
    session.act('cafe-rest');
    session.act('cafe-rest');

    const snapshot = session.getSnapshot();
    expect(snapshot.simulation.equipment.water).toBe(3);
    expect(snapshot.facts.filter((fact) => fact === 'cafe-rest')).toHaveLength(1);
    expect(snapshot.journal.filter((entry) => entry.id === 'cafe-rest')).toHaveLength(1);
    expect(snapshot.complete).toBe(false);
  });

  it('stores one real photo and handles concurrent or repeated save calls idempotently', async () => {
    const records: Parameters<SaveStore['saveTrip']>[0][] = [];
    const writer = {
      saveTrip: async (record: Parameters<SaveStore['saveTrip']>[0]) => {
        records.push(record);
        return { persistent: true };
      },
    };
    const session = new JourneySession(scenario(), {
      progressStore: null,
      saveStore: writer,
      idFactory: () => 'journey-test-id',
      now: () => new Date('2026-09-09T05:00:00.000Z'),
    });
    completeThroughTower(session);
    session.act('tower-photo');
    expect(session.getSnapshot().facts).not.toContain('tower-photo');

    const photo = new Blob(['real-canvas-output'], { type: 'image/webp' });
    const [first, concurrent] = await Promise.all([session.savePhoto(photo), session.savePhoto(photo)]);
    const repeated = await session.savePhoto(new Blob(['other'], { type: 'image/png' }));

    expect(first).toEqual({ persistent: true });
    expect(concurrent).toEqual(first);
    expect(repeated).toEqual(first);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      id: 'journey-test-id',
      scenarioId: 'seoul-summer',
      season: 'summer',
      createdAt: '2026-09-09T05:00:00.000Z',
      photo,
    });
    expect(session.getSnapshot().complete).toBe(true);
    expect(session.getSnapshot().facts.filter((fact) => fact === 'tower-photo')).toHaveLength(1);
    expect(session.getSnapshot().journal.filter((entry) => entry.id === 'tower-photo')).toHaveLength(1);
  });

  it('surfaces IndexedDB fallback, keeps the photo in memory, and does not fake durable restore', async () => {
    const storage = new MemoryStorage();
    const progressStore = new JourneyProgressStore({ storage, keyPrefix: 'fallback-test' });
    const tripStore = new SaveStore({ indexedDB: null });
    const weather = scenario();
    const session = new JourneySession(weather, { progressStore, saveStore: tripStore });
    completeThroughTower(session);

    const result = await session.savePhoto(new Blob(['photo'], { type: 'image/png' }));

    expect(result.persistent).toBe(false);
    expect(result.error).toContain('기기 저장');
    expect(session.getSnapshot().complete).toBe(true);
    expect(session.getSnapshot().notice).toBe('사진을 이 화면의 수첩에만 보관했어요');
    await expect(tripStore.listTrips()).resolves.toHaveLength(1);

    const restored = new JourneySession(weather, { progressStore, saveStore: tripStore });
    expect(restored.getSnapshot().facts).not.toContain('tower-photo');
    expect(restored.getSnapshot().complete).toBe(false);
  });

  it('keeps caller pauses while an asynchronous photo save owns and releases its pause', async () => {
    let finishSave: ((result: { persistent: boolean }) => void) | undefined;
    const writer = {
      saveTrip: () => new Promise<{ persistent: boolean }>((resolve) => { finishSave = resolve; }),
    };
    const session = new JourneySession(scenario(), { progressStore: null, saveStore: writer });
    completeThroughTower(session);
    session.setPaused('hidden', true);
    session.setPaused('photo', true);

    const saving = session.savePhoto(new Blob(['photo'], { type: 'image/png' }));
    expect(session.getSnapshot().simulation.pauseReasons).toEqual(['hidden', 'photo', 'photo-save']);
    finishSave?.({ persistent: true });
    await saving;

    expect(session.getSnapshot().simulation.pauseReasons).toEqual(['hidden', 'photo']);
    session.setPaused('photo', false);
    session.setPaused('hidden', false);
    expect(session.getSnapshot().simulation.paused).toBe(false);
  });

  it('rejects empty or non-image blobs without recording completion', async () => {
    let writes = 0;
    const session = new JourneySession(scenario(), {
      progressStore: null,
      saveStore: { saveTrip: async () => { writes += 1; return { persistent: true }; } },
    });
    completeThroughTower(session);

    await expect(session.savePhoto(new Blob([], { type: 'image/png' }))).resolves.toMatchObject({ persistent: false });
    await expect(session.savePhoto(new Blob(['text'], { type: 'text/plain' }))).resolves.toMatchObject({ persistent: false });
    expect(writes).toBe(0);
    expect(session.getSnapshot().facts).not.toContain('tower-photo');
  });
});
