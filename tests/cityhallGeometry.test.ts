import { describe, it, expect } from "vitest";
import {
  insidePolygon,
  moveWithSliding,
  validWalkPoint,
} from "../src/world/cityhallGeometry";
const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
describe("cityhall walking boundary", () => {
  it("keeps the open part of the concave library courtyard accessible", () => {
    const ring = [
      [0, 0],
      [5, 0],
      [5, 5],
      [3, 5],
      [3, 2],
      [2, 2],
      [2, 5],
      [0, 5],
    ];
    expect(insidePolygon({ x: 2.5, z: 4 }, ring)).toBe(false);
    expect(validWalkPoint({ x: 2.5, z: 4 }, bounds, [], [ring])).toBe(true);
    expect(insidePolygon({ x: 1, z: 3 }, ring)).toBe(true);
  });
  it("does not tunnel through a wall on a long frame and can slide along it", () => {
    const wall = { x: 0, z: 0, width: 0.2, depth: 10 };
    const p = moveWithSliding(
      { x: -2, z: 0 },
      { x: 6, z: 3 },
      bounds,
      [wall],
      [],
    );
    expect(p.x).toBeLessThan(-0.47);
    expect(p.z).toBeCloseTo(3);
  });
  it("keeps the viewer within the finite plaza boundary", () => {
    const p = moveWithSliding({ x: 9, z: 0 }, { x: 5, z: 0 }, bounds, [], []);
    expect(p.x).toBeLessThanOrEqual(9.62);
  });
  it("accepts positions exposed through prototype getters, as the 3D engine provides", () => {
    class CameraPoint {
      get x() {
        return 1;
      }
      get z() {
        return 2;
      }
    }
    const p = moveWithSliding(
      new CameraPoint(),
      { x: 0.5, z: -0.5 },
      bounds,
      [],
      [],
    );
    expect(p.x).toBeCloseTo(1.5);
    expect(p.z).toBeCloseTo(1.5);
  });
});
