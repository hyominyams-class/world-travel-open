export type Point2 = { x: number; z: number };
export type Rectangle = Point2 & { width: number; depth: number };
export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };
export function insidePolygon(p: Point2, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j];
    if (
      a[1] > p.z !== b[1] > p.z &&
      p.x < ((b[0] - a[0]) * (p.z - a[1])) / (b[1] - a[1]) + a[0]
    )
      inside = !inside;
  }
  return inside;
}
export function validWalkPoint(
  p: Point2,
  bounds: Bounds,
  rects: Rectangle[],
  rings: number[][][],
  radius = 0.38,
): boolean {
  if (
    p.x < bounds.minX + radius ||
    p.x > bounds.maxX - radius ||
    p.z < bounds.minZ + radius ||
    p.z > bounds.maxZ - radius
  )
    return false;
  if (
    rects.some(
      (r) =>
        Math.abs(p.x - r.x) < r.width / 2 + radius &&
        Math.abs(p.z - r.z) < r.depth / 2 + radius,
    )
  )
    return false;
  for (const ring of rings) {
    if (insidePolygon(p, ring)) return false;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length];
      const dx = b[0] - a[0],
        dz = b[1] - a[1],
        length = dx * dx + dz * dz;
      const t = length
        ? Math.max(
            0,
            Math.min(1, ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / length),
          )
        : 0;
      if (Math.hypot(p.x - a[0] - t * dx, p.z - a[1] - t * dz) < radius)
        return false;
    }
  }
  return true;
}
/** Substeps prevent wall tunnelling; splitting axes permits sliding along facades. */
export function moveWithSliding(
  position: Point2,
  delta: Point2,
  bounds: Bounds,
  rects: Rectangle[],
  rings: number[][][],
): Point2 {
  const steps = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.z) / 0.2));
  const result = { x: position.x, z: position.z };
  for (let i = 0; i < steps; i++) {
    const x = { x: result.x + delta.x / steps, z: result.z };
    if (validWalkPoint(x, bounds, rects, rings)) result.x = x.x;
    const z = { x: result.x, z: result.z + delta.z / steps };
    if (validWalkPoint(z, bounds, rects, rings)) result.z = z.z;
  }
  return result;
}
