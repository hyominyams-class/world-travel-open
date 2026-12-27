import type { Exposure } from '../shared/contracts';
import type {
  JourneySnapshot,
  JourneyWorldMeta,
  JourneyZone,
  WorldInteraction,
} from './contracts';

export interface WorldPosition {
  x: number;
  z: number;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function insideAabb(
  position: WorldPosition,
  centerX: number,
  centerZ: number,
  width: number,
  depth: number,
): boolean {
  return Math.abs(position.x - centerX) <= width / 2
    && Math.abs(position.z - centerZ) <= depth / 2;
}

export function groundHeight(meta: JourneyWorldMeta, z: number): number {
  if (!meta.terrain) return meta.floorY;
  const rise = clamp(
    (meta.terrain.northOffset - z) * meta.terrain.slope,
    0,
    meta.terrain.maxHeight,
  );
  return meta.floorY + rise;
}

export function exposureAt(
  meta: JourneyWorldMeta,
  position: WorldPosition,
  moving: boolean,
  distance: number,
  resting: boolean,
): Exposure {
  let rainBlock = 0;
  let windBlock = 0;
  let shade = 0;
  let indoors = false;

  for (const shelter of meta.shelters) {
    if (!insideAabb(position, shelter.center[0], shelter.center[2], shelter.width, shelter.depth)) continue;
    rainBlock = Math.max(rainBlock, clamp(shelter.rainBlock, 0, 1));
    windBlock = Math.max(windBlock, clamp(shelter.windBlock, 0, 1));
    shade = Math.max(shade, clamp(shelter.shade, 0, 1));
    indoors ||= shelter.indoors;
  }

  if (meta.shadeAreas?.some((area) => insideAabb(position, area.x, area.z, area.width, area.depth))) {
    shade = 1;
  }

  return {
    rainBlock,
    windBlock,
    shade,
    indoors,
    resting: Boolean(resting),
    moving: Boolean(moving),
    distanceMetres: Number.isFinite(distance) ? Math.max(0, distance) : 0,
    surface: meta.id === 'cafe' ? 'wood' : meta.id === 'namsan' ? 'soil' : 'stone',
  };
}

export function nearbyInteractions(
  meta: JourneyWorldMeta,
  position: WorldPosition,
): WorldInteraction[] {
  return meta.interactions.filter((interaction) => {
    const deltaX = interaction.position[0] - position.x;
    const deltaZ = interaction.position[2] - position.z;
    return deltaX * deltaX + deltaZ * deltaZ <= interaction.radius * interaction.radius;
  });
}

function nextHop(current: JourneyZone, target: JourneyZone): JourneyZone | undefined {
  if (current === target) return target;
  if (current === 'cityhall') return 'myeongdong';
  if (current === 'cafe' || current === 'namsan') return 'myeongdong';
  return target;
}

export function nextDestination(
  meta: JourneyWorldMeta,
  snapshot: JourneySnapshot,
): WorldInteraction | undefined {
  const nextStep = snapshot.steps.find((step) => !step.complete);
  if (!nextStep) return undefined;

  if (nextStep.zone === meta.id) {
    return meta.interactions.find((interaction) => interaction.action === nextStep.id);
  }

  const targetZone = nextHop(meta.id, nextStep.zone);
  return targetZone
    ? meta.interactions.find((interaction) => interaction.targetZone === targetZone)
    : undefined;
}
