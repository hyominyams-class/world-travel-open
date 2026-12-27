import { describe, expect, it } from 'vitest';
import { GameSession } from '../../src/core/GameSession';
import type { Exposure, WeatherScenario } from '../../src/shared/contracts';

function scenario(overrides: Partial<WeatherScenario['samples'][number]> = {}): WeatherScenario {
  const sample = {
    sourceEpochSeconds: 1_700_000_000,
    temperatureC: 31,
    relativeHumidityPct: 72,
    precipitationMm: 0,
    snowfallCm: 0,
    windSpeedMps: 2,
    windDirectionDeg: 180,
    cloudCoverPct: 20,
    shortwaveWm2: 650,
    ...overrides,
  };

  return {
    schemaVersion: 1,
    id: 'test-scenario',
    regionId: 'seoul',
    season: 'summer',
    title: '테스트 날씨',
    description: '고정 규칙 테스트',
    timeZone: 'Asia/Seoul',
    playbackDurationSeconds: 3_600,
    sourceStartEpochSeconds: sample.sourceEpochSeconds,
    sourceEndEpochSeconds: sample.sourceEpochSeconds + 3_600,
    source: {
      provider: 'test',
      url: 'https://example.test/weather',
      dataset: 'fixture',
      retrievedAt: '2026-09-09T00:00:00.000Z',
      attribution: 'test',
    },
    samples: [sample, { ...sample, sourceEpochSeconds: sample.sourceEpochSeconds + 3_600 }],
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

const resting: Exposure = {
  rainBlock: 1,
  windBlock: 1,
  shade: 1,
  indoors: true,
  resting: true,
  moving: false,
  distanceMetres: 0,
  surface: 'wood',
};

function advanceFor(session: GameSession, seconds: number, exposure: Exposure, frameSeconds = 0.1): void {
  const frames = Math.round(seconds / frameSeconds);
  for (let frame = 0; frame < frames; frame += 1) {
    session.advance(frameSeconds, {
      ...exposure,
      distanceMetres: exposure.distanceMetres * (frameSeconds / 0.1),
    });
  }
}

describe('GameSession clock and rules', () => {
  it('holds the intro and honors overlapping pause reasons without catch-up', () => {
    const session = new GameSession(scenario());

    session.advance(0.2, walking);
    expect(session.getSnapshot()).toMatchObject({ activeSeconds: 0, paused: true, pauseReasons: ['intro'] });

    session.readBoard();
    session.setPaused('bag', true);
    session.setPaused('background', true);
    session.setPaused('bag', false);
    session.advance(0.2, walking);
    expect(session.getSnapshot()).toMatchObject({ activeSeconds: 0, paused: true, pauseReasons: ['background'] });

    session.setPaused('background', false);
    session.advance(0.1, walking);
    expect(session.getSnapshot()).toMatchObject({ activeSeconds: 0.1, paused: false });
  });

  it('produces the same 10 Hz result across normal frame chunking', () => {
    const coarse = new GameSession(scenario());
    const fine = new GameSession(scenario());
    coarse.readBoard();
    fine.readBoard();

    advanceFor(coarse, 30, walking, 0.1);
    advanceFor(fine, 30, walking, 0.01);

    expect(fine.getSnapshot().activeSeconds).toBe(30);
    expect(fine.getSnapshot().condition).toEqual(coarse.getSnapshot().condition);
    expect(fine.getSnapshot().weather).toEqual(coarse.getSnapshot().weather);
  });

  it('caps a delayed frame instead of simulating all elapsed wall time', () => {
    const session = new GameSession(scenario());
    session.readBoard();

    session.advance(12, { ...walking, distanceMetres: 21.6 });

    expect(session.getSnapshot().activeSeconds).toBe(0.2);
    expect(session.getSnapshot().condition.fatigue).toBeLessThan(1);
  });

  it('slows sustained fatigue but keeps movement available, then recovers while resting', () => {
    const session = new GameSession(scenario({ temperatureC: 20, relativeHumidityPct: 45, shortwaveWm2: 0 }));
    session.readBoard();

    advanceFor(session, 900, walking);
    const exhausted = session.getSnapshot();
    expect(exhausted.condition.fatigue).toBeGreaterThanOrEqual(85);
    expect(exhausted.movementMultiplier).toBe(0.7);

    advanceFor(session, 110, resting);
    const recovered = session.getSnapshot();
    expect(recovered.condition.fatigue).toBeLessThan(35);
    expect(recovered.movementMultiplier).toBe(1);
  });

  it('reduces rain exposure with equipment without instantly drying existing wetness', () => {
    const rain = scenario({ precipitationMm: 5, windSpeedMps: 0, temperatureC: 20, shortwaveWm2: 0 });
    const unprotected = new GameSession(rain);
    const protectedSession = new GameSession(rain);
    unprotected.readBoard();
    protectedSession.readBoard();
    protectedSession.toggleUmbrella();

    advanceFor(unprotected, 60, walking);
    advanceFor(protectedSession, 60, walking);

    expect(unprotected.getSnapshot().condition.wetness).toBeGreaterThan(40);
    expect(protectedSession.getSnapshot().condition.wetness).toBeLessThan(unprotected.getSnapshot().condition.wetness / 2);
    protectedSession.toggleUmbrella();
    expect(protectedSession.getSnapshot().condition.wetness).toBeGreaterThan(0);
    protectedSession.dryClothes();
    expect(protectedSession.getSnapshot().condition.wetness).toBeLessThanOrEqual(5);
  });

  it('uses hysteresis before clearing a recovered heat status', () => {
    const session = new GameSession(scenario({ temperatureC: 26, relativeHumidityPct: 72 }));
    const standingInSun = { ...walking, moving: false, distanceMetres: 0 };
    session.readBoard();

    advanceFor(session, 90, standingInSun);
    expect(session.getSnapshot()).toMatchObject({ status: '몸이 더워요' });

    advanceFor(session, 10, resting);
    expect(session.getSnapshot().condition.heat).toBeGreaterThan(30);
    expect(session.getSnapshot().status).toBe('몸이 더워요');

    advanceFor(session, 20, resting);
    expect(session.getSnapshot().condition.heat).toBeLessThan(30);
    expect(session.getSnapshot().status).toBe('상태가 좋아요');
  });

  it('makes warm clothing reduce cold accumulation in wind', () => {
    const winter = scenario({ temperatureC: -5, relativeHumidityPct: 50, windSpeedMps: 10, shortwaveWm2: 0 });
    const light = new GameSession(winter);
    const warm = new GameSession(winter);
    light.readBoard();
    warm.readBoard();
    warm.setClothing('warm');
    const exposed = { ...walking, moving: false, distanceMetres: 0 };

    advanceFor(light, 90, exposed);
    advanceFor(warm, 90, exposed);

    expect(light.getSnapshot().condition.cold).toBeGreaterThan(60);
    expect(warm.getSnapshot().condition.cold).toBeLessThan(30);
  });

  it('restores hydration with limited water uses and refills the bottle', () => {
    const session = new GameSession(scenario());
    session.readBoard();
    advanceFor(session, 600, walking);
    const beforeDrink = session.getSnapshot().condition.hydration;

    session.drink();
    expect(session.getSnapshot().condition.hydration).toBeGreaterThan(beforeDrink);
    session.drink();
    session.drink();
    session.drink();
    expect(session.getSnapshot()).toMatchObject({
      equipment: { water: 0 },
      notice: '쉼터에서 물을 채워요',
    });

    session.refillWater();
    expect(session.getSnapshot().equipment.water).toBe(3);
  });

  it('records out-of-order quest facts once and completes only all three goals', () => {
    const session = new GameSession(scenario());

    session.completePhoto();
    expect(session.getSnapshot().quest.photoTaken).toBe(false);
    session.visitTower();
    session.visitTower();
    session.completePhoto();
    session.completePhoto();
    expect(session.getSnapshot()).toMatchObject({
      complete: false,
      quest: { boardRead: false, towerVisited: true, photoTaken: true },
    });

    session.readBoard();
    session.readBoard();
    expect(session.getSnapshot()).toMatchObject({
      complete: true,
      quest: { boardRead: true, towerVisited: true, photoTaken: true },
      notice: '탐험을 마쳤어요',
    });
  });
});
