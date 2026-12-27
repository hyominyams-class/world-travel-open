import type { Place } from './state';
import type { Rectangle } from '../world/cityhallGeometry';
import namsanTrees from './namsanTrees.generated.json';
import namsanMidTrees from './namsanMidTrees.generated.json';

export const sceneryIds = ['park-bench','backless-bench','fan-leaf-tree','multi-stem-tree','evergreen-shrub','ornamental-grass','turf-patch','granite-rocks','planted-trough','round-planter','park-light','bollard','litter-bin','heritage-window','wall-clock'] as const;
export type SceneryId = typeof sceneryIds[number];
export interface SceneryPlacement { asset: SceneryId; x: number; z: number; y?: number; yaw?: number; scale?: number; radius?: number; distantOnly?:boolean;castShadow?:boolean; collider?: {width:number;depth:number}; }
export const plantedBedRadius=1.4;
export const plantedBedCenters=[[-22,44],[-23,52],[34,57],[33,38]] as const;
const item = (asset: SceneryId,x:number,z:number,extra:Partial<SceneryPlacement>={}):SceneryPlacement => ({asset,x,z,...extra});
const centerNamsan=(z:number)=>16-(Math.min(z,142)-118)*.16;
export function sceneryLayout(place: Place): SceneryPlacement[] {
  if(place.startsWith('eg_'))return [];
  if(place==='gangnam')return [];
  if(place==='cityhall') {
    const result:SceneryPlacement[]=[];
    // Replace the twelve existing seats at their authored, compacted positions.
    for(const x of [-28.54,42.44])for(const z of [24.8,34.4,44,53.6,63.2,72.8])result.push(item(z===72.8?'backless-bench':'park-bench',x,z,{yaw:x>0?-Math.PI/2:Math.PI/2,collider:{width:.68,depth:1.9}}));
    for(const [x,z] of [[-36.34,75.68],[48.68,74.72],[-35.56,47.84],[45.56,34.88]])result.push(item('park-light',x,z,{collider:{width:.35,depth:.35},scale:1.25}));
    for(const x of [-42,57])for(const z of [25,37,49,61,77])result.push(item('bollard',x,z,{collider:{width:.30,depth:.30}}));
    for(const [x,z] of [[-26.2,22.4],[46.34,24.32],[-29.32,73.76],[40.88,73.76]])result.push(item('planted-trough',x,z,{scale:1.55,collider:{width:2.35,depth:1.20}}));
    for(const [x,z] of [[-26,39],[-29,59],[37,48],[35,68],[54,76]])result.push(item('fan-leaf-tree',x,z,{scale:.9,collider:{width:.55,depth:.55},radius:170}));
    for(const [x,z] of [[-32,68],[52,29],[32,74]])result.push(item('multi-stem-tree',x,z,{scale:.88,collider:{width:.6,depth:.6},radius:170}));
    for(const [x,z] of plantedBedCenters)result.push(item('evergreen-shrub',x,z,{radius:45}),item('ornamental-grass',x+1.1,z+.65,{radius:40}),item('granite-rocks',x+1,z-.72,{scale:.64,radius:50}));
    for(const [x,z] of [[40.8,60],[-28.5,46]])result.push(item('litter-bin',x,z,{collider:{width:.62,depth:.62}}));
    result.push(item('round-planter',-34,32,{scale:1.2,collider:{width:.9,depth:.9}}));
    // Keep the rebuilt library entrances clear. These two modules frame the
    // fictional shop's glazing on either side of its central doorway.
    for(const z of [34.1,36.8])result.push(item('heritage-window',-36.85,z,{y:.44,yaw:Math.PI/2,scale:.56,radius:100,collider:{width:.4,depth:1.3}}));
    return result;
  }
  if(place==='myeongdong') {
    const result:SceneryPlacement[]=[];
    for(const [x,z] of [[-3.45,40],[3.5,23],[-3.55,5],[3.45,-18]])result.push(item('round-planter',x,z,{collider:{width:.7,depth:.7},scale:.85}));
    // Trees belong in the street margin, not inside the 4.8m shop-front plane.
    result.push(item('fan-leaf-tree',-3.6,32,{scale:.66,radius:110,collider:{width:.38,depth:.38}}),item('multi-stem-tree',3.6,-4,{scale:.65,radius:110,collider:{width:.38,depth:.38}}));
    result.push(item('backless-bench',-2.9,18,{yaw:Math.PI/2,collider:{width:.6,depth:1.55}}),item('litter-bin',-2.9,16,{collider:{width:.6,depth:.6}}),item('planted-trough',3.2,8,{yaw:Math.PI/2,collider:{width:.7,depth:1.5}}));
    for(const z of [1,28])result.push(item('park-light',-3.4,z,{collider:{width:.3,depth:.3}}));
    return result;
  }
  if(place==='namsan') {
    // Two shared authored trees, varied by scale/heading; Blender owns planting.
    return [
      ...namsanTrees.map(tree=>({...tree,asset:tree.asset as SceneryId})),
      ...namsanMidTrees.map(tree=>({...tree,asset:tree.asset as SceneryId})),
      ...Array.from({length:18},(_,i)=>118+i*5).flatMap((z,i)=>[-1,1].flatMap(side=>{
        if(side===1&&z>148&&z<163)return [];
        const center=z<156?16:16*(210-z)/54,x=center+side*(5.2+1.3*Math.sin(z*.11));
        return [item('evergreen-shrub',x,z,{scale:1.3+(i%4)*.20,yaw:i*1.7,radius:65,castShadow:false}),item('ornamental-grass',x+side*1.3,z+1.2,{scale:.65,radius:40,castShadow:false})];
      })),
      ...[[18,159],[20,159],[22,159],[24,158],[25,155],[25,152]].map(([x,z],i)=>item('evergreen-shrub',x,z,{scale:1.65+(i%3)*.25,yaw:i*2.1,radius:65,castShadow:false})),
      item('backless-bench',-8,199,{collider:{width:1.55,depth:.65}}),
      item('litter-bin',24.8,158.5,{collider:{width:.6,depth:.6}}),
      ...[119,145,173,199].map(z=>item('park-light',centerNamsan(z)+5.0,z,{scale:.72,collider:{width:.25,depth:.25},radius:100})),
    ];
  }
  if(place==='apartment')return [item('round-planter',-2.7,-3.25,{scale:.72,collider:{width:.55,depth:.55}}),item('wall-clock',3.59,.5,{y:1.85,yaw:-Math.PI/2,scale:.55})];
  if(place==='library')return [
    item('wall-clock',0,-4.42,{y:2.94,scale:.33}),
    // Neutral courtyard planting frames the side windows and glass door.
    item('park-bench',-10.65,2.9,{yaw:Math.PI/2,scale:.92,radius:45}),
    item('multi-stem-tree',-14.2,-6.1,{scale:.86,radius:55}),
    item('multi-stem-tree',-14.6,7.7,{yaw:1.1,scale:.78,radius:55}),
    item('evergreen-shrub',-9.55,-5.2,{scale:1.15,radius:45}),
    item('evergreen-shrub',-12.7,1.0,{scale:1.0,radius:45}),
    item('evergreen-shrub',-9.65,7.15,{scale:1.2,radius:45}),
    item('evergreen-shrub',-1.9,10.15,{scale:1.1,radius:45}),
    item('ornamental-grass',-9.25,-4.2,{scale:.72,radius:40}),
    item('ornamental-grass',-13.25,2.0,{scale:.78,radius:40}),
    item('ornamental-grass',1.0,9.75,{scale:.70,radius:40}),
    item('granite-rocks',-9.6,-6.4,{scale:.56,radius:45}),
    item('granite-rocks',-13.35,7.6,{scale:.62,radius:45}),
  ];
  if(place==='convenience')return [item('round-planter',-4.03,2.9,{scale:.40})];
  if(place==='cafe')return [item('round-planter',-3.54,3.642,{scale:.59}),item('wall-clock',.2,-4.93,{y:1.9,scale:.50})];
  return [item('round-planter',-3.8,-8.7,{scale:.8}),item('round-planter',3.8,-8.7,{scale:.8})];
}

/** Travel library hub only: authored kit planting that fills the window and door views.
 * Shrubs line the low garden walls, two staggered rows of street trees close the horizon,
 * and park lights mark the garden gate. Far rows skip the cached shadow map. */
export function libraryGardenBackdrop():SceneryPlacement[]{
  const result:SceneryPlacement[]=[];
  let seed=1206;const rnd=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
  // West wall: shrubs inside the wall, then a near and a far tree row.
  // Only where the two west windows actually look; each shrub is ~26k triangles.
  for(const z of [-7.6,-2.6,2.4,7.4])result.push(item('evergreen-shrub',-17.55,z+(rnd()-.5)*.6,{scale:1.45+rnd()*.3,yaw:rnd()*6.28,radius:60}));
  for(let i=0;i<7;i++)result.push(item('fan-leaf-tree',-21.4-rnd()*1.2,-14+i*4.6+(rnd()-.5)*1.2,{scale:.95+rnd()*.3,yaw:rnd()*6.28,radius:90}));
  for(let i=0;i<4;i++)result.push(item('fan-leaf-tree',-27.5-rnd()*2,-11+i*7.4+(rnd()-.5)*1.6,{scale:1.35+rnd()*.3,yaw:rnd()*6.28,radius:90,castShadow:false}));
  // South garden: shrubs either side of the gate, planting beds by the path, trees beyond.
  for(const x of [-5.6,-3,3,5.6])result.push(item('evergreen-shrub',x,12.55,{scale:1.25+rnd()*.25,yaw:rnd()*6.28,radius:60}));
  for(const x of [-2.75,2.75])result.push(item('evergreen-shrub',x,10.9,{scale:.95,yaw:rnd()*6.28,radius:45}),item('evergreen-shrub',x+(x<0?1.05:-1.05),10.25,{scale:.7,yaw:rnd()*6.28,radius:45}),item('granite-rocks',x+(x<0?-.95:.95),11.3,{scale:.42,yaw:rnd()*6.28,radius:45}));
  for(const x of [-1.85,1.85])result.push(item('park-light',x,13.05,{yaw:x<0?Math.PI/2:-Math.PI/2,scale:.9,radius:60}));
  for(let i=0;i<6;i++)result.push(item('fan-leaf-tree',-12.5+i*5+(rnd()-.5)*1.2,16.8+rnd()*1.2,{scale:.95+rnd()*.3,yaw:rnd()*6.28,radius:90}));
  for(let i=0;i<4;i++)result.push(item('fan-leaf-tree',-10+i*7+(rnd()-.5)*1.6,23.5+rnd()*2,{scale:1.35+rnd()*.3,yaw:rnd()*6.28,radius:90,castShadow:false}));
  // The courtyard lamp beside the bench and cross path.
  result.push(item('park-light',-9.3,5.0,{yaw:Math.PI,radius:45}));
  return result;
}

export function sceneryColliders(placements: readonly SceneryPlacement[]): Rectangle[] {
  return placements.flatMap(p=>p.collider?[{x:p.x,z:p.z,...p.collider}]:[]);
}

export const indoorColliders:Partial<Record<Place,Rectangle[]>>={
  apartment:[{x:-1.4,z:-.35,width:.58,depth:1.98},{x:.70,z:-1.61,width:1.25,depth:.60}],
  library:[{x:1.86,z:-.6,width:1.72,depth:.91},{x:-2.45,z:-.2,width:1.1,depth:1.9},{x:0,z:-2.54,width:2.46,depth:.48}],
  convenience:[{x:.85,z:-.4,width:.73,depth:1.77},{x:-.48,z:-1.15,width:1.14,depth:.52}],
};
