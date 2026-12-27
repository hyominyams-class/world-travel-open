import {graphicsBudget,type GraphicsQuality} from './graphicsQuality';
import type {Place} from './state';

/** The actual pass settings, including scene-specific exceptions. */
export function renderProfile(place:Place,quality:GraphicsQuality,context:{travel:boolean;fixed:boolean;width:number;cascaded?:boolean}){
 const {travel,fixed,width,cascaded=false}=context,clarity=travel&&quality!=='high';
 const shadowSize=cascaded?
  quality==='standard'||width<700||place==='sg_rainforest'?1024:1536:
  place==='cityhall'?quality==='high'?2048:1536:fixed?quality==='standard'?1024:2048:1536;
 return {...graphicsBudget[quality],shadowSize,
  samples:quality==='standard'||travel&&['gangnam','observatory','eg_giza'].includes(place)?1:2,
  contrast:clarity?1.02:1.06,fillMultiplier:clarity?1.12:1,
  environmentMultiplier:clarity?1.08:1,wetAlbedo:clarity?.82:.66,
 };
}
export const fatigueVisionProfile={blurScale:.35,heatScale:.5,clearRadius:.3,edgeRadius:.5,radiusCssPx:2} as const;
