import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  findRoute, getDestination, getReturnDestination, groundHeight, invalidateNavigation, type NavWorld,
} from '../src/life/navigation';
import { newTrip } from '../src/life/state';
import { validWalkPoint } from '../src/world/cityhallGeometry';

const world = (overrides: Partial<NavWorld> = {}): NavWorld => ({
  walkBounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
  colliders: [], collisionPolygons: [], floorY: 0.2, ...overrides,
});

function expectWalkableRoute(meta: NavWorld, route: number[][]): void {
  expect(route.length).toBeGreaterThan(1);
  const rects = [...meta.colliders, ...(meta.navObstacles ?? []).filter(item => 'width' in item)];
  const rings = [...meta.collisionPolygons.map(item => item.ring), ...(meta.navObstacles ?? []).flatMap(item => 'ring' in item ? [item.ring] : [])];
  for (let i = 0; i < route.length; i++) {
    const p = route[i];
    expect(validWalkPoint({ x: p[0], z: p[2] }, meta.walkBounds, rects, rings)).toBe(true);
    expect(p[1]).toBeCloseTo(groundHeight(meta, p[2]) + 0.06);
    if (i) {
      const a = route[i - 1];
      expect(Math.hypot(a[0] - p[0], a[2] - p[2])).toBeLessThanOrEqual(0.250001);
      // Midpoints catch a shortcut that merely puts its visible vertices outside a wall.
      expect(validWalkPoint({ x: (a[0] + p[0]) / 2, z: (a[2] + p[2]) / 2 }, meta.walkBounds, rects, rings)).toBe(true);
    }
  }
}

describe('ground navigation', () => {
  it('takes a direct route in open space and ignores camera eye height', () => {
    const meta = world(), route = findRoute(meta, [-4, 1.65, 2], [4, 100, 2]);
    expect(route[0]).toEqual([-4, 0.26, 2]);
    expect(route.at(-1)).toEqual([4, 0.26, 2]);
    expect(route.every(p => p[2] === 2)).toBe(true);
    expectWalkableRoute(meta, route);
  });

  it('routes around a building wall without cutting its corners', () => {
    const meta = world({ colliders: [{ x: 0, z: 0, width: 2, depth: 10 }] });
    const route = findRoute(meta, [-5, 2, 0], [5, 2, 0]);
    expect(route.some(p => Math.abs(p[2]) > 5.38)).toBe(true);
    expectWalkableRoute(meta, route);
  });

  it('goes around nonwalkable lawn polygons and respects a concave building footprint', () => {
    const meta = world({
      navObstacles: [{ ring: [[-2, -3], [2, -3], [2, 2], [0, 3], [-2, 2]] }],
      collisionPolygons: [{ id: 'concave', ring: [[-8, 4], [-4, 4], [-4, 8], [-5, 8], [-5, 5], [-7, 5], [-7, 8], [-8, 8]] }],
    });
    expectWalkableRoute(meta, findRoute(meta, [-6, 2, -1], [6, 2, -1]));
    expectWalkableRoute(meta, findRoute(meta, [-6, 2, 7], [0, 2, 7]));
  });

  it('does not jump across a sealed wall or invent a route for invalid endpoints', () => {
    const meta = world({ colliders: [{ x: 0, z: 0, width: 0.1, depth: 20 }] });
    expect(findRoute(meta, [-3, 2, 0], [3, 2, 0])).toEqual([]);
    expect(findRoute(meta, [-3, 2, 0], [0, 2, 0])).toEqual([]);
    expect(findRoute(meta, [-30, 2, 0], [3, 2, 0])).toEqual([]);
    expect(findRoute(meta, [NaN, 2, 0], [3, 2, 0])).toEqual([]);
    expect(findRoute(meta, [-3, 0], [3, 2, 0])).toEqual([]);
  });

  it('sticks every vertex to sloped terrain, including the slope height limits', () => {
    const meta = world({ terrain: { kind: 'slope', northOffset: -5, slope: -0.4, maxHeight: 4 } });
    const route = findRoute(meta, [0, 1, -8], [0, 20, 8]);
    expect(groundHeight(meta, -8)).toBe(0.2);
    expect(groundHeight(meta, 0)).toBe(2.2);
    expect(groundHeight(meta, 8)).toBe(4.2);
    expectWalkableRoute(meta, route);
  });

  it('can invalidate cached occupancy after an obstacle change', () => {
    const meta = world();
    expect(findRoute(meta, [-3, 0, 0], [3, 0, 0]).length).toBeGreaterThan(0);
    meta.colliders.push({ x: 0, z: 0, width: 2, depth: 20 });
    invalidateNavigation(meta);
    expect(findRoute(meta, [-3, 0, 0], [3, 0, 0])).toEqual([]);
  });

  it('uses stage IDs to select compact destinations without relying on translated text', () => {
    const state = { ...newTrip('summer'), stage: 'plaza_outbound' as const };
    expect(getDestination(state, 'cityhall')?.position).toEqual([-2.02, 0.22, 21]);
    expect(getDestination(state, 'library')).toBeNull();
    expect(getDestination({ ...state, stage: 'shop_approach' }, 'cityhall')?.id).toBe('convenience-entry');
    expect(getDestination({ ...state, stage: 'library_select' }, 'library')?.id).toBe('library-books');
    const park = { ...newTrip('autumn'), stage: 'namsan_walk' as const };
    expect(getDestination(park, 'namsan')?.id).toBe('tower-entry');
    expect(getReturnDestination(park, 'namsan')?.position).toEqual([16, 37.98, 118]);
    expect(getReturnDestination(park, 'observatory')).toBeNull();
  });

  it('finds the park approach and return on the shipped tree and tower collision data', () => {
    const meta = JSON.parse(readFileSync(new URL('../public/assets/life/namsan.json', import.meta.url), 'utf8')) as NavWorld;
    expectWalkableRoute(meta, findRoute(meta, [16, 39.43, 118], [0, 46.72, 210]));
    expectWalkableRoute(meta, findRoute(meta, [0, 46.72, 210], [16, 37.98, 118]));
  });

  it('reaches the library, shop and return point around the shipped compact plaza lawn', () => {
    const meta = JSON.parse(readFileSync(new URL('../public/assets/life/cityhall.json', import.meta.url), 'utf8')) as NavWorld & { spawn: number[] };
    const trip = newTrip('summer');
    const library = getDestination({ ...trip, stage: 'plaza_outbound' }, 'cityhall')!;
    const shop = getDestination({ ...trip, stage: 'shop_approach' }, 'cityhall')!;
    const home = getDestination({ ...trip, stage: 'return_point' }, 'cityhall')!;
    expectWalkableRoute(meta, findRoute(meta, meta.spawn, library.position));
    expectWalkableRoute(meta, findRoute(meta, library.position, shop.position));
    expectWalkableRoute(meta, findRoute(meta, shop.position, home.position));
    expectWalkableRoute(meta, findRoute(meta, library.position, home.position));
  });
});
