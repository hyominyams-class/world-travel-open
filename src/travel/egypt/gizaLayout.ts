/** Giza touch-table layout. Kept free of imports so camera and scenery modules can share it. */
/** Touch tables on the north edge of the visitor track. The player stands on the track side
 * and faces north, so the pyramids stay behind the replicas. */
export const gizaTouch={
 sphinx:{table:[-13,80.2],model:[-13,.86,80.2],stand:[-13.3,80.85],touch:[-13.15,1.055,80.22],look:[-13,.98,80.2]},
 stone:{table:[-9.5,80.2],stone:[-9.5,.99,80.2],stand:[-9.7,80.9],touch:[-9.65,1.15,80.32],look:[-9.5,1.05,80.2]},
} as const;
/** The monument stays where the recorded footprint puts it; the touch view looks at it from the table. */
export const gizaSphinxLook=[[246,14,127],[254,3,127],[226,8,127]] as const;
export const gizaRestSeat={position:[22,0,71],height:.54,look:[22,0,60]} as const;

/** Siwa's low craft stool, used only during the palm-weaving action. */
export const siwaWeaveSeat={position:[25.70,0,-36.30],look:[25.70,0,-37.30],height:.45} as const;
