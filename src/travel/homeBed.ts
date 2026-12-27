/** Authored apartment bed interaction points in the shared Babylon world axes. */
export const HOME_BED_APPROACH = { x: 1.30, z: 0.02, radius: 1.15 } as const;
// Left pillow center is x=2.20, z=-2.05. Allow for the avatar's back thickness.
export const HOME_BED_POSE = { x: 2.20, y: 0.88, z: -0.52 } as const;

export function isNearHomeBed(position: readonly number[]): boolean {
  return Math.hypot(position[0] - HOME_BED_APPROACH.x, position[2] - HOME_BED_APPROACH.z) <= HOME_BED_APPROACH.radius;
}
