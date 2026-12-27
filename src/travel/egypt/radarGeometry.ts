/** North is -Z; readout yaw is clockwise from north for both rider and pedestrian. */
export function radarPoint(point:readonly number[],origin:readonly number[],range:number,clamp=false){
 const dx=(point[0]-origin[0])*80/range,dy=(point[2]-origin[2])*80/range,length=Math.hypot(dx,dy);
 const factor=clamp&&length>73?73/length:1;
 return{x:90+dx*factor,y:90+dy*factor,outside:length>73};
}
export function radarPath(points:readonly number[][],origin:readonly number[],range:number){
 return points.map((p,i)=>{const q=radarPoint(p,origin,range);return `${i?'L':'M'}${q.x.toFixed(2)},${q.y.toFixed(2)}`;}).join(' ');
}
// Recorded OSM footprint centres, in the same coordinate system as the scenery.
export const gizaRadarLandmarks=[
 {id:'khufu',at:[-90.0125,0,-308.4615]}, {id:'khafre',at:[-431.449,0,38.478]}, {id:'menkaure',at:[-676.634,0,420.2945]},
] as const;
export const gizaSphinxAt=[229.1065,0,127.425] as const;
