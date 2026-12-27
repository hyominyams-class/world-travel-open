export interface SurfaceLevel {id:string;minX:number;maxX:number;minZ:number;maxZ:number;height:number;relativeToTerrain?:boolean}
/** Measured from deployed GEN_20_LibrarySteps_stoneTrim (metres, glTF Y-up).
 * Stair geometry and the landing stay unchanged; only the walking surface follows them.
 */
export const libraryStairSurfaces:readonly SurfaceLevel[]=[
  {id:'library-step-1',minX:-10.6,maxX:6.56,minZ:14.50,maxZ:19.50,height:.21},
  {id:'library-step-2',minX:-10.6,maxX:6.56,minZ:14.22,maxZ:18.66,height:.45},
  {id:'library-step-3',minX:-10.6,maxX:6.56,minZ:13.94,maxZ:17.82,height:.69},
  {id:'library-step-4',minX:-10.6,maxX:6.56,minZ:13.66,maxZ:16.98,height:.93},
  {id:'library-step-5',minX:-10.6,maxX:6.56,minZ:13.38,maxZ:16.14,height:1.17},
];
export function raisedSurfaceHeight(levels:readonly SurfaceLevel[],x:number,z:number,base:number):number {
  let height=base;
  for(const level of levels)if(x>=level.minX&&x<=level.maxX&&z>=level.minZ&&z<=level.maxZ)height=Math.max(height,level.height+(level.relativeToTerrain?base:0));
  return height;
}
