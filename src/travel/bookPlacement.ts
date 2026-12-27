/** Closed book on the flat part of the library counter, clear of its bevel. */
export const bookTablePosition=[2.54,.975,1.5] as const;
export const bookStanding=[1.95,1.5] as const;
// Book yaw is -PI/2: its .315 m depth spans world X, binding spans world Z.
// Sample beyond every edge to retain a small placement margin.
export const bookSupportOffsets=[-.17,0,.17].flatMap(x=>[-.135,0,.135].map(z=>[x,z] as const));
export const BOOK_BOTTOM_OFFSET=.029;
/** Reject edge overhangs and bevels; a centre ray alone can hide penetration. */
export function bookRestHeight(heights:readonly (number|undefined)[]):number|undefined {
 if(heights.length!==9||heights.some(h=>h===undefined||!Number.isFinite(h)||h<.45||h>1.2))return;
 const values=heights as number[],low=Math.min(...values),high=Math.max(...values);
 if(high-low>.003)return;
 return high+BOOK_BOTTOM_OFFSET+.001;
}
