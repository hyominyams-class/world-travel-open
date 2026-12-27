/** Two tiers with the same 30fps target (MAP_OPTIMIZATION_PLAN_2026_12_02, 2단계 축소안).
 * Performance gives up resolution and detail so frames stay even; the IDs stay compatible with saves. */
export type GraphicsQuality='standard'|'high';
export const GRAPHICS_QUALITIES:readonly GraphicsQuality[]=['standard','high'];
export const GRAPHICS_QUALITY_KEY='seoul.graphics.quality';
/** Essential weather remains in both tiers; cost comes from detail and, on Performance, pixels. */
export const graphicsBudget={
 standard:{maxDpr:1,renderScale:.85,maxFps:30,rainDensity:.75,snowDensity:.75,shadowSize:1024},
 high:{maxDpr:1,renderScale:1,maxFps:30,rainDensity:1,snowDensity:1,shadowSize:1536},
} as const;
/** Rendered pixels per CSS pixel along one axis. */
export const renderPixelRatio=(quality:GraphicsQuality,devicePixelRatio:number):number=>Math.min(devicePixelRatio,graphicsBudget[quality].maxDpr)*graphicsBudget[quality].renderScale;
/** Every device starts on Performance: smooth play comes before detail (2026-12-09).
 * A saved choice wins; the retired `low` tier reads as Performance and is replaced at the next save. */
export function loadGraphicsQuality(storage:Pick<Storage,'getItem'>|null):GraphicsQuality {
  const fallback:GraphicsQuality='standard';
  try{
    const saved=storage?.getItem(GRAPHICS_QUALITY_KEY);
    return saved==='low'?'standard':saved==='standard'||saved==='high'?saved:fallback;
  }catch{return fallback;}
}
export function saveGraphicsQuality(storage:Pick<Storage,'setItem'>|null,quality:GraphicsQuality):boolean {
  try{if(!storage)return false;storage.setItem(GRAPHICS_QUALITY_KEY,quality);return true;}catch{return false;}
}
