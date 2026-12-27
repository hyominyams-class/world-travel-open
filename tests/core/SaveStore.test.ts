import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { SaveStore } from '../../src/core/SaveStore';
import type { TripRecord } from '../../src/shared/contracts';

function trip(id: string, createdAt = '2026-09-09T01:00:00.000Z'): TripRecord {
  return {
    id,
    regionId: 'seoul',
    season: 'summer',
    createdAt,
    scenarioId: 'seoul-summer-2023',
    weather: {
      sourceEpochSeconds: 1_700_000_000,
      temperatureC: 31,
      relativeHumidityPct: 70,
      precipitationMm: 1.2,
      snowfallCm: 0,
      windSpeedMps: 2.3,
      windDirectionDeg: 180,
      cloudCoverPct: 75,
      shortwaveWm2: 210,
    },
    photo: new Blob(['photo-bytes'], { type: 'image/webp' }),
    note: '비가 와서 우산을 펼쳤어요.',
  };
}

describe('SaveStore', () => {
  it('persists the photo Blob and metadata together for a later store instance', async () => {
    const factory = new IDBFactory();
    const writer = new SaveStore({ indexedDB: factory, databaseName: 'trip-persistence-test' });
    const reader = new SaveStore({ indexedDB: factory, databaseName: 'trip-persistence-test' });

    await expect(writer.saveTrip(trip('trip-1'))).resolves.toEqual({ persistent: true });
    const records = await reader.listTrips();

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id: 'trip-1', regionId: 'seoul', note: '비가 와서 우산을 펼쳤어요.' });
    expect(records[0].photo).toBeInstanceOf(Blob);
    await expect(records[0].photo?.text()).resolves.toBe('photo-bytes');
  });

  it('upserts by trip id and lists newest records first', async () => {
    const store = new SaveStore({ indexedDB: new IDBFactory(), databaseName: 'trip-order-test' });
    await store.saveTrip(trip('older', '2026-09-08T01:00:00.000Z'));
    await store.saveTrip(trip('newer', '2026-09-09T01:00:00.000Z'));
    await store.saveTrip({ ...trip('older', '2026-09-10T01:00:00.000Z'), note: '다시 저장했어요.' });

    const records = await store.listTrips();
    expect(records.map((record) => record.id)).toEqual(['older', 'newer']);
    expect(records[0].note).toBe('다시 저장했어요.');
  });

  it('keeps a usable tab-memory notebook and reports persistence failure', async () => {
    const failingFactory = {
      open: () => {
        throw new Error('blocked for test');
      },
    } as unknown as IDBFactory;
    const store = new SaveStore({ indexedDB: failingFactory });

    const result = await store.saveTrip(trip('memory-trip'));
    expect(result.persistent).toBe(false);
    expect(result.error).toContain('기기에 저장하지 못했어요');
    await expect(store.listTrips()).resolves.toMatchObject([{ id: 'memory-trip' }]);
  });

  it('reports unavailable IndexedDB explicitly while retaining the record', async () => {
    const store = new SaveStore({ indexedDB: null });
    const result = await store.saveTrip(trip('unsupported-trip'));

    expect(result).toEqual({
      persistent: false,
      error: '이 브라우저에서는 기기 저장을 사용할 수 없어요.',
    });
    await expect(store.listTrips()).resolves.toMatchObject([{ id: 'unsupported-trip' }]);
  });
});
