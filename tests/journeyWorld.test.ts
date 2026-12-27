import { describe, expect, it } from 'vitest';
import {
  exposureAt,
  groundHeight,
  nearbyInteractions,
  nextDestination,
} from '../src/journey/worldLogic';
import type {
  JourneySnapshot,
  JourneyWorldMeta,
  JourneyZone,
  QuestStep,
  WorldInteraction,
} from '../src/journey/contracts';

const STEP_DEFINITIONS: readonly Omit<QuestStep, 'complete'>[] = [
  { id: 'weather-board', label: '날씨 확인', zone: 'cityhall' },
  { id: 'myeongdong-sign', label: '명동 표지', zone: 'myeongdong' },
  { id: 'cafe-weather', label: '카페 날씨', zone: 'cafe' },
  { id: 'namsan-shade', label: '남산 그늘', zone: 'namsan' },
  { id: 'tower-visit', label: '타워 방문', zone: 'namsan' },
  { id: 'tower-photo', label: '타워 사진', zone: 'namsan' },
];

function interaction(
  id: string,
  options: Partial<WorldInteraction> = {},
): WorldInteraction {
  return {
    id,
    label: id,
    position: [0, 0, 0],
    radius: 2,
    ...options,
  };
}

function meta(id: JourneyZone, interactions: WorldInteraction[] = []): JourneyWorldMeta {
  return {
    schemaVersion: 1,
    id,
    name: id,
    glb: `/assets/${id}.glb`,
    walkBounds: { minX: -100, maxX: 100, minZ: -100, maxZ: 100 },
    floorY: 0.25,
    spawn: [0, 1.8, 0],
    lookAt: [0, 1.5, -1],
    orbit: { target: [0, 0, 0], alpha: 1, beta: 1, radius: 10 },
    colliders: [],
    collisionPolygons: [],
    interactions,
    shelters: [],
    viewpoints: [],
  };
}

function snapshot(completed: string[] = []): JourneySnapshot {
  const steps = STEP_DEFINITIONS.map((step) => ({ ...step, complete: completed.includes(step.id) }));
  return {
    zone: 'cityhall',
    season: 'summer',
    simulation: {
      season: 'summer',
      activeSeconds: 0,
      paused: false,
      pauseReasons: [],
      weather: {
        sourceEpochSeconds: 0,
        temperatureC: 25,
        relativeHumidityPct: 60,
        precipitationMm: 0,
        snowfallCm: 0,
        windSpeedMps: 1,
        windDirectionDeg: 0,
        cloudCoverPct: 20,
        shortwaveWm2: 400,
      },
      condition: { heat: 0, cold: 0, hydration: 100, wetness: 0, fatigue: 0 },
      equipment: { umbrella: false, clothing: 'light', water: 3 },
      quest: { boardRead: false, towerVisited: false, photoTaken: false },
      movementMultiplier: 1,
      status: '상태가 좋아요',
      notice: null,
      complete: false,
    },
    facts: [],
    steps,
    objective: steps.find((step) => !step.complete)?.label ?? '완료',
    notice: null,
    complete: steps.every((step) => step.complete),
    journal: [],
  };
}

describe('journey world geometry', () => {
  it('returns the flat floor or adds a clamped authored slope height', () => {
    expect(groundHeight(meta('cityhall'), -80)).toBe(0.25);

    const sloped = meta('namsan');
    sloped.terrain = { kind: 'slope', northOffset: 100, slope: 0.1, maxHeight: 20 };
    expect(groundHeight(sloped, 120)).toBe(0.25);
    expect(groundHeight(sloped, 50)).toBe(5.25);
    expect(groundHeight(sloped, -200)).toBe(20.25);
  });

  it('uses the strongest overlapping shelter protection and shade-area union', () => {
    const world = meta('myeongdong');
    world.shelters = [
      { id: 'awning', center: [0, 0, 0], width: 10, depth: 8, rainBlock: 1, windBlock: 0.2, shade: 0.8, indoors: false },
      { id: 'room', center: [2, 0, 0], width: 4, depth: 4, rainBlock: 0.7, windBlock: 1, shade: 1, indoors: true },
    ];
    world.shadeAreas = [{ x: 8, z: 0, width: 4, depth: 4 }];

    expect(exposureAt(world, { x: 2, z: 0 }, true, 1.4, true)).toEqual({
      rainBlock: 1,
      windBlock: 1,
      shade: 1,
      indoors: true,
      resting: true,
      moving: true,
      distanceMetres: 1.4,
      surface: 'stone',
    });
    expect(exposureAt(world, { x: 8, z: 0 }, false, -3, false)).toMatchObject({
      rainBlock: 0,
      windBlock: 0,
      shade: 1,
      indoors: false,
      distanceMetres: 0,
    });
  });

  it('selects surface from the zone', () => {
    expect(exposureAt(meta('cafe'), { x: 0, z: 0 }, false, 0, false).surface).toBe('wood');
    expect(exposureAt(meta('namsan'), { x: 0, z: 0 }, false, 0, false).surface).toBe('soil');
    expect(exposureAt(meta('cityhall'), { x: 0, z: 0 }, false, 0, false).surface).toBe('stone');
  });

  it('returns interactions inside the inclusive horizontal radius in metadata order', () => {
    const world = meta('myeongdong', [
      interaction('edge', { position: [3, 100, 4], radius: 5 }),
      interaction('near', { position: [1, -100, 1], radius: 2 }),
      interaction('far', { position: [6, 0, 0], radius: 5 }),
    ]);

    expect(nearbyInteractions(world, { x: 0, z: 0 }).map((item) => item.id)).toEqual(['edge', 'near']);
  });
});

describe('next journey destination', () => {
  const cityhall = meta('cityhall', [
    interaction('board', { action: 'weather-board' }),
    interaction('to-myeongdong', { targetZone: 'myeongdong' }),
  ]);
  const myeongdong = meta('myeongdong', [
    interaction('sign', { action: 'myeongdong-sign' }),
    interaction('to-cafe', { targetZone: 'cafe' }),
    interaction('to-namsan', { targetZone: 'namsan' }),
    interaction('to-cityhall', { targetZone: 'cityhall' }),
  ]);
  const cafe = meta('cafe', [
    interaction('weather', { action: 'cafe-weather' }),
    interaction('exit', { targetZone: 'myeongdong' }),
  ]);
  const namsan = meta('namsan', [
    interaction('shade', { action: 'namsan-shade' }),
    interaction('visit', { action: 'tower-visit' }),
    interaction('photo', { action: 'tower-photo' }),
    interaction('back', { targetZone: 'myeongdong' }),
  ]);

  it('guides from the weather board to Myeongdong, the cafe, and then Namsan', () => {
    expect(nextDestination(cityhall, snapshot())?.id).toBe('board');
    expect(nextDestination(cityhall, snapshot(['weather-board']))?.id).toBe('to-myeongdong');
    expect(nextDestination(myeongdong, snapshot(['weather-board']))?.id).toBe('sign');
    expect(nextDestination(myeongdong, snapshot(['weather-board', 'myeongdong-sign']))?.id).toBe('to-cafe');
    expect(nextDestination(cafe, snapshot(['weather-board', 'myeongdong-sign']))?.id).toBe('weather');
    expect(nextDestination(cafe, snapshot(['weather-board', 'myeongdong-sign', 'cafe-weather']))?.id).toBe('exit');
    expect(nextDestination(myeongdong, snapshot(['weather-board', 'myeongdong-sign', 'cafe-weather']))?.id).toBe('to-namsan');
  });

  it('guides through shade, tower visit, and tower photo inside Namsan', () => {
    const beforeNamsan = ['weather-board', 'myeongdong-sign', 'cafe-weather'];
    expect(nextDestination(namsan, snapshot(beforeNamsan))?.id).toBe('shade');
    expect(nextDestination(namsan, snapshot([...beforeNamsan, 'namsan-shade']))?.id).toBe('visit');
    expect(nextDestination(namsan, snapshot([...beforeNamsan, 'namsan-shade', 'tower-visit']))?.id).toBe('photo');
  });

  it('routes back toward an earlier incomplete zone and stops when complete', () => {
    expect(nextDestination(namsan, snapshot(['weather-board']))?.id).toBe('back');
    expect(nextDestination(myeongdong, snapshot())?.id).toBe('to-cityhall');
    expect(nextDestination(namsan, snapshot(STEP_DEFINITIONS.map((step) => step.id)))).toBeUndefined();
  });

  it('returns undefined when metadata has no interaction for the required action or route', () => {
    expect(nextDestination(meta('cityhall'), snapshot())).toBeUndefined();
    expect(nextDestination(meta('cafe'), snapshot())).toBeUndefined();
  });
});
