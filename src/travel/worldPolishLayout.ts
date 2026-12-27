import type {Place} from '../life/state';
import type {Rectangle} from '../world/cityhallGeometry';
import potteryDisplays from './egypt/potteryDisplays.generated.json';

/** Authored scene revision; the same anchors drive geometry, action and collision. */
export const WORLD_LAYOUT_VERSION=1;
export const namsanRest={seat:[21,156] as const,standing:[21,155.15] as const,seatHeight:.48,width:1.9,depth:.55};
export const polishedPlaces=['namsan','sg_marina','sg_kampong','sg_rainforest','eg_giza','eg_siwa','eg_cairo'] as const;
export const hasWorldPolish=(place:Place):boolean=>(polishedPlaces as readonly string[]).includes(place);
/** Only substantial structures inside walkable areas need obstacles; bedding
 * stays traversable. Keep the original clear mission corridors. */
export function polishColliders(place:Place):Rectangle[]{
 if(place==='namsan')return [{x:21,z:156,width:1.9,depth:.55}];
 if(place==='sg_marina')return [-36,-16,5,33].map(x=>({x,z:6.1,width:8,depth:1.4}));
 // The left frontage display shelves occupy the covered walking area. Their
 // physical footprint matches build_world_polish.py, with the food stall gap.
 if(place==='sg_kampong')return [-44,-33,-22,-11,33,44,55].map(z=>({x:-9.3,z,width:.6,depth:5.5}));
 if(place==='eg_cairo')return potteryDisplays.map(({x,z})=>({x,z,width:.65,depth:1.85}));
 return [];
}
