import type { MessageKey } from '../i18n/catalog';
import type { JourneyWorldMeta } from '../journey/contracts';
import { validWalkPoint, type Bounds, type Point2, type Rectangle } from '../world/cityhallGeometry';
import { objectiveKey, stagePlace, type LifeState, type Place } from './state';
import { raisedSurfaceHeight, type SurfaceLevel } from './terrainSurfaces';
import {heightAt,type HeightField} from './heightField';

export interface NavWorld {
  natureTrees?: readonly number[][];
  routeLift?:number;
  preferredPaths?: readonly {width:number;points:number[][]}[];
  walkBounds: Bounds;
  colliders: Rectangle[];
  collisionPolygons: { id: string; ring: number[][] }[];
  floorY: number;
  terrain?: JourneyWorldMeta['terrain'];
  surfaceLevels?:readonly SurfaceLevel[];
  heightField?:HeightField;
  /** Surfaces such as the plaza lawn that are visible but are not walking routes. */
  navObstacles?: (Rectangle | { ring: number[][] })[];
}

export interface Destination {
  contains?:(position:readonly number[])=>boolean;
  id: string;
  position: number[];
  radius: number;
  key: MessageKey;
}

/** All route and marker heights use the same terrain equation as the walking camera. */
export function groundHeight(world: Pick<NavWorld, 'floorY' | 'terrain' | 'surfaceLevels' | 'heightField'>, z: number,x?:number): number {
  const terrain = world.terrain;
  const base=world.floorY + (world.heightField?heightAt(world.heightField,x??0,z):terrain
    ? Math.max(0, Math.min(terrain.maxHeight, (terrain.northOffset - z) * terrain.slope))
    : 0);
  return x===undefined?base:raisedSurfaceHeight(world.surfaceLevels??[],x,z,base);
}

export function getDestination(state: LifeState, place: Place): Destination | null {
  if (stagePlace[state.stage] !== place || state.scenario==='korea_journey'&&state.journey?.complete&&['observatory','winter_walk'].includes(state.stage)) return null;
  const point = (id: string, position: number[], radius = 3): Destination => ({
    id, position, radius, key: objectiveKey(state.stage),
  });
  if(state.scenario==='korea_journey'&&state.stage==='observatory'&&state.journey?.nightReady)return null;
  switch (state.stage) {
    case 'summer_walk':return point('summer-shade',[-25,.22,68],2.5);
    case 'winter_walk':return point('winter-crossing',[-40,.14,-30],3);
    case 'plaza_outbound': return point('library-entry', [-2.02, 0.22, 21], 1.15);
    case 'shop_approach': return point('convenience-entry', [-34.78, 0.22, 35.36]);
    case 'return_point': if(state.scenario==='korea_journey')return point('street-link',[36.2,.22,82.4],4);return point('home-return', [36.2, 0.22, 82.4], 4);
    case 'myeongdong_walk': return point('cafe-entry', [2.7, 0.08, 12], 2.2);
    case 'city_return': return point('home-return', [0, 0.08, 39], 3);
    case 'namsan_walk': return point('tower-entry', [0, 46.72, 210], 4);
    case 'library_lobby':return point('library-window',[-3.0,.015,0],1.1);
    case 'library_select':return point('library-books',[0,.015,-2.8],1.1);
    case 'library_checkout':return point('library-counter',[1.85,.015,1.5],1.1);
    case 'library_exit_rain':return point('library-exit',[0,.015,3.65],.85);
    case 'cafe_entry':case 'cafe_window':return point('cafe-window',[-2.1,.015,-1.9],1.5);
    case 'observatory':return point('observatory-view',[.68,0,-10.6],1);
    default: return null;
  }
}

/** The optional park exit does not replace the tower as the active walking objective. */
export function getReturnDestination(state: LifeState, place: Place): Destination | null {
  if (state.stage !== 'namsan_walk' || place !== 'namsan') return null;
  return { id: 'park-return', position: [16, 37.98, 118], radius: 3, key: objectiveKey('return_point') };
}

const CELL_SIZE = 0.5;
const SAMPLE_STEP = 0.25;
const ROUTE_LIFT = 0.06;
const BODY_RADIUS = 0.38;
const cache = new WeakMap<NavWorld, Grid>();

interface Grid {
  world: NavWorld;
  width: number;
  height: number;
  occupied: Uint8Array;
  road?:Uint8Array;
  rects: Rectangle[];
  rings: number[][][];
  buckets: Map<string,{rects:Rectangle[];rings:number[][][]}>;
  point(index: number): Point2;
}

function getGrid(world: NavWorld): Grid {
  const cached = cache.get(world);
  if (cached) return cached;
  const { walkBounds: bounds } = world;
  const width = Math.max(1, Math.floor((bounds.maxX - bounds.minX) / CELL_SIZE) + 1);
  const height = Math.max(1, Math.floor((bounds.maxZ - bounds.minZ) / CELL_SIZE) + 1);
  const rects = [...world.colliders];
  const rings = world.collisionPolygons.map(p => p.ring);
  for (const obstacle of world.navObstacles ?? []) {
    if ('ring' in obstacle) rings.push(obstacle.ring);
    else rects.push(obstacle);
  }
  const grid: Grid = {
    world, width, height, rects, rings, buckets:new Map(),
    occupied: new Uint8Array(width * height),
    point: index => ({ x: bounds.minX + (index % width) * CELL_SIZE, z: bounds.minZ + Math.floor(index / width) * CELL_SIZE }),
  };
  // OSM scenes have hundreds of footprints. Only nearby solids can occupy a cell.
  const bucket=(x:number,z:number)=>{const key=`${x},${z}`;let b=grid.buckets.get(key);if(!b){b={rects:[],rings:[]};grid.buckets.set(key,b);}return b;};
  for(const rect of rects)for(let x=Math.floor((rect.x-rect.width/2-BODY_RADIUS)/20);x<=Math.floor((rect.x+rect.width/2+BODY_RADIUS)/20);x++)for(let z=Math.floor((rect.z-rect.depth/2-BODY_RADIUS)/20);z<=Math.floor((rect.z+rect.depth/2+BODY_RADIUS)/20);z++)bucket(x,z).rects.push(rect);
  for(const ring of rings){const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);for(let x=Math.floor((Math.min(...xs)-BODY_RADIUS)/20);x<=Math.floor((Math.max(...xs)+BODY_RADIUS)/20);x++)for(let z=Math.floor((Math.min(...zs)-BODY_RADIUS)/20);z<=Math.floor((Math.max(...zs)+BODY_RADIUS)/20);z++)bucket(x,z).rings.push(ring);}
  for (let i = 0; i < grid.occupied.length; i++) grid.occupied[i] = Number(!isWalkable(grid, grid.point(i)));
  if(world.preferredPaths?.length){
    grid.road=new Uint8Array(width*height);
    for(const path of world.preferredPaths)for(let j=1;j<path.points.length;j++){
      const a=path.points[j-1],b=path.points[j],r=path.width/2+.55,dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz||1;
      const x0=Math.max(0,Math.floor((Math.min(a[0],b[0])-r-bounds.minX)/CELL_SIZE)),x1=Math.min(width-1,Math.ceil((Math.max(a[0],b[0])+r-bounds.minX)/CELL_SIZE));
      const z0=Math.max(0,Math.floor((Math.min(a[1],b[1])-r-bounds.minZ)/CELL_SIZE)),z1=Math.min(height-1,Math.ceil((Math.max(a[1],b[1])+r-bounds.minZ)/CELL_SIZE));
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const p=grid.point(z*width+x),t=Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.z-a[1])*dz)/l));if((p.x-a[0]-t*dx)**2+(p.z-a[1]-t*dz)**2<=r*r)grid.road[z*width+x]=1;}
    }
  }
  cache.set(world, grid);
  return grid;
}

/** Call after editing a live metadata object's obstacles or bounds in place. */
export function invalidateNavigation(world: NavWorld): void {
  cache.delete(world);
}

function isWalkable(grid: Grid, point: Point2): boolean {
  const nearby=grid.buckets.get(`${Math.floor(point.x/20)},${Math.floor(point.z/20)}`);
  return validWalkPoint(point, grid.world.walkBounds, nearby?.rects??[], nearby?.rings??[], BODY_RADIUS);
}

function clearSegment(grid: Grid, from: Point2, to: Point2): boolean {
  // Sampling alone can miss a very short corner crossing between two valid samples.
  // Expanded rectangles and edge distances provide a continuous clearance check first.
  for (const rect of grid.rects) {
    const minX = rect.x - rect.width / 2 - BODY_RADIUS, maxX = rect.x + rect.width / 2 + BODY_RADIUS;
    const minZ = rect.z - rect.depth / 2 - BODY_RADIUS, maxZ = rect.z + rect.depth / 2 + BODY_RADIUS;
    let low = 0, high = 1;
    for (const [a, delta, min, max] of [[from.x, to.x - from.x, minX, maxX], [from.z, to.z - from.z, minZ, maxZ]]) {
      if (Math.abs(delta) < 1e-10) {
        if (a < min || a > max) { high = -1; break; }
      } else {
        const first = (min - a) / delta, second = (max - a) / delta;
        low = Math.max(low, Math.min(first, second)); high = Math.min(high, Math.max(first, second));
      }
    }
    if (low <= high) return false;
  }
  const distanceSquared = (p: Point2, a: Point2, b: Point2) => {
    const dx = b.x - a.x, dz = b.z - a.z, length = dx * dx + dz * dz;
    const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length)) : 0;
    return (p.x - a.x - t * dx) ** 2 + (p.z - a.z - t * dz) ** 2;
  };
  const cross = (a: Point2, b: Point2, c: Point2) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  for (const ring of grid.rings) for (let i = 0; i < ring.length; i++) {
    const first = ring[i], second = ring[(i + 1) % ring.length];
    const a = { x: first[0], z: first[1] }, b = { x: second[0], z: second[1] };
    if (cross(from, to, a) * cross(from, to, b) < 0 && cross(a, b, from) * cross(a, b, to) < 0) return false;
    if (Math.min(distanceSquared(from, a, b), distanceSquared(to, a, b), distanceSquared(a, from, to), distanceSquared(b, from, to)) < BODY_RADIUS ** 2) return false;
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / SAMPLE_STEP));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkable(grid, { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t })) return false;
  }
  return true;
}

function nearestCell(grid: Grid, p: Point2): number {
  const { minX, minZ } = grid.world.walkBounds;
  const x = Math.round((p.x - minX) / CELL_SIZE), z = Math.round((p.z - minZ) / CELL_SIZE);
  let nearest = -1, best = Infinity;
  // Connecting only nearby, visible cells cannot jump a wall to find a reachable island.
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const nx = x + dx, nz = z + dz;
    if (nx < 0 || nx >= grid.width || nz < 0 || nz >= grid.height) continue;
    const index = nz * grid.width + nx;
    if (grid.occupied[index]) continue;
    const q = grid.point(index), distance = Math.hypot(q.x - p.x, q.z - p.z);
    if (distance < best && clearSegment(grid, p, q)) { nearest = index; best = distance; }
  }
  return nearest;
}

class MinHeap {
  private values: { index: number; priority: number }[] = [];
  get length(): number { return this.values.length; }
  push(index: number, priority: number): void {
    const item = { index, priority };
    let i = this.values.length;
    this.values.push(item);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.values[parent].priority <= priority) break;
      this.values[i] = this.values[parent]; i = parent;
    }
    this.values[i] = item;
  }
  pop(): number {
    const result = this.values[0].index, last = this.values.pop()!;
    if (!this.values.length) return result;
    let i = 0;
    while (i * 2 + 1 < this.values.length) {
      let child = i * 2 + 1;
      if (child + 1 < this.values.length && this.values[child + 1].priority < this.values[child].priority) child++;
      if (this.values[child].priority >= last.priority) break;
      this.values[i] = this.values[child]; i = child;
    }
    this.values[i] = last;
    return result;
  }
}

function onRoad(grid:Grid,p:Point2):boolean {const x=Math.round((p.x-grid.world.walkBounds.minX)/CELL_SIZE),z=Math.round((p.z-grid.world.walkBounds.minZ)/CELL_SIZE);return !!grid.road?.[z*grid.width+x];}
function roadLength(grid:Grid,a:Point2,b:Point2):number {const length=Math.hypot(b.x-a.x,b.z-a.z),n=Math.max(1,Math.ceil(length/.5));let cost=0;for(let i=0;i<n;i++){const t=(i+.5)/n;cost+=length/n*(onRoad(grid,{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t})?1:3);}return cost;}
function smooth(grid: Grid, points: Point2[], preferRoad=false): Point2[] {
  const result = [points[0]];
  const costs=[0];for(let i=1;i<points.length;i++)costs.push(costs[i-1]+(preferRoad?roadLength(grid,points[i-1],points[i]):0));
  let anchor = 0;
  while (anchor < points.length - 1) {
    let furthest = points.length - 1;
    while (furthest > anchor + 1 && (!clearSegment(grid, points[anchor], points[furthest])||(preferRoad&&roadLength(grid,points[anchor],points[furthest])>(costs[furthest]-costs[anchor])*1.04))) furthest--;
    result.push(points[furthest]); anchor = furthest;
  }
  return result;
}

function groundRoute(world: NavWorld, points: Point2[]): number[][] {
  const result: number[][] = [];
  const add = (p: Point2) => result.push([p.x, groundHeight(world, p.z,p.x) + (world.routeLift??ROUTE_LIFT), p.z]);
  add(points[0]);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / SAMPLE_STEP));
    for (let n = 1; n <= steps; n++) {
      const t = n / steps;
      add({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  return result;
}

/** A single world-space route drives both the minimap and the ground guidance. */
export function findRoute(world: NavWorld, from: number[], to: number[]): number[][] {
  if (![from, to].every(p => p.length === 3 && p.every(Number.isFinite))) return [];
  const bounds = world.walkBounds;
  if (![bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ].every(Number.isFinite)
    || bounds.maxX <= bounds.minX || bounds.maxZ <= bounds.minZ) return [];
  const grid = getGrid(world), startPoint = { x: from[0], z: from[2] }, endPoint = { x: to[0], z: to[2] };
  if (!isWalkable(grid, startPoint) || !isWalkable(grid, endPoint)) return [];
  const preferRoad=!!grid.road&&Math.hypot(to[0]-from[0],to[2]-from[2])>10&&(onRoad(grid,startPoint)||onRoad(grid,endPoint));
  if (!preferRoad&&clearSegment(grid, startPoint, endPoint)) return groundRoute(world, [startPoint, endPoint]);
  const start = nearestCell(grid, startPoint), end = nearestCell(grid, endPoint);
  if (start < 0 || end < 0) return [];
  const count = grid.occupied.length, costs = new Float64Array(count).fill(Infinity);
  const parent = new Int32Array(count).fill(-1), closed = new Uint8Array(count), queue = new MinHeap();
  const endX = end % grid.width, endZ = Math.floor(end / grid.width);
  const heuristic = (x: number, z: number) => {
    const dx = Math.abs(endX - x), dz = Math.abs(endZ - z);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  costs[start] = 0; queue.push(start, heuristic(start % grid.width, Math.floor(start / grid.width)));
  while (queue.length) {
    const current = queue.pop();
    if (closed[current]) continue;
    if (current === end) {
      const cells: Point2[] = [];
      for (let step = end; step !== -1; step = parent[step]) cells.push(grid.point(step));
      return groundRoute(world, smooth(grid, [startPoint, ...cells.reverse(), endPoint],preferRoad));
    }
    closed[current] = 1;
    const x = current % grid.width, z = Math.floor(current / grid.width);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nx >= grid.width || nz < 0 || nz >= grid.height) continue;
      const next = nz * grid.width + nx;
      if (closed[next] || grid.occupied[next]) continue;
      if (dx && dz && (grid.occupied[z * grid.width + nx] || grid.occupied[nz * grid.width + x])) continue;
      const cost = costs[current] + (dx && dz ? Math.SQRT2 : 1)*(preferRoad&&!grid.road?.[next]?3:1);
      if (cost >= costs[next] || !clearSegment(grid, grid.point(current), grid.point(next))) continue;
      costs[next] = cost; parent[next] = current;
      queue.push(next, cost + heuristic(nx, nz));
    }
  }
  return [];
}

/** A prop's center can lie inside its collider. Only accept a fallback inside the action region. */
export function findApproachRoute(world:NavWorld,from:number[],dest:Destination):number[][]{
 const path=findRoute(world,from,dest.position);
 if(path.length||!Number.isFinite(dest.radius)||dest.radius<=0||from.length!==3||!from.every(Number.isFinite))return path;
 const [x,y,z]=dest.position;
 if(![x,y,z].every(Number.isFinite))return [];
 const grid=getGrid(world);
 if(!isWalkable(grid,{x:from[0],z:from[2]}))return [];
 const angle=Math.atan2(from[2]-z,from[0]-x);
 // Limit path searches for unreachable objectives on large outdoor maps.
 let attempts=0;
 for(const fraction of [.45,.85])for(const offset of [0,1,-1,2,-2,3,-3,4]){
  const a=angle+offset*Math.PI/4,r=dest.radius*fraction;
  const candidate=[x+r*Math.cos(a),y,z+r*Math.sin(a)];
  if(!isWalkable(grid,{x:candidate[0],z:candidate[2]})||dest.contains&&!dest.contains(candidate))continue;
  const route=findRoute(world,from,candidate);
  if(route.length)return route;
  if(++attempts===3)return [];
 }
 return [];
}
