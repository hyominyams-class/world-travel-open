/** A small, single nod as the garment comes closer. */
export type DressingKind='coat'|'gloves'|'outfit';
export interface ViewGesture {yaw:number;pitch:number;roll:number}
export function dressingView(_kind:DressingKind,phase:number):ViewGesture {
 const t=Number.isFinite(phase)?Math.max(0,Math.min(1,phase)):0;
 return {yaw:0,pitch:2*Math.PI/180*16*t*t*(1-t)*(1-t),roll:0};
}
