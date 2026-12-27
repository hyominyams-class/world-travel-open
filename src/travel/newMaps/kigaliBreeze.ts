/** Authored exposure around the open viewpoint; never changes measured weather. */
export function kigaliBreeze(x:number,z:number){
 const proximity=Math.max(0,1-Math.hypot(x-16,z-8)/42);
 return .12+.16*proximity*proximity*(3-2*proximity);
}
