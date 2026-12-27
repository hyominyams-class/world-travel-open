import { expect,it } from 'vitest';
import { loadGraphicsQuality,saveGraphicsQuality,GRAPHICS_QUALITY_KEY,GRAPHICS_QUALITIES,graphicsBudget,renderPixelRatio } from '../src/life/graphicsQuality';
import { backgroundCaps,selectBackgroundResidents } from '../src/life/climateWardrobe';

it('restores quality by stable ID and falls back when storage is unavailable',()=>{
  const data=new Map<string,string>(),storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);}};
  expect(loadGraphicsQuality(storage)).toBe('standard');
  expect(saveGraphicsQuality(storage,'high')).toBe(true);expect(loadGraphicsQuality(storage)).toBe('high');
  expect(saveGraphicsQuality(storage,'standard')).toBe(true);expect(loadGraphicsQuality(storage)).toBe('standard');
  data.set(GRAPHICS_QUALITY_KEY,'unknown');expect(loadGraphicsQuality(storage)).toBe('standard');
  expect(loadGraphicsQuality(null)).toBe('standard');expect(saveGraphicsQuality(null,'high')).toBe(false);
  expect(loadGraphicsQuality({getItem(){throw Error('blocked');}})).toBe('standard');
});

it('starts every device on Performance and honors every explicit saved choice',()=>{
  expect(GRAPHICS_QUALITIES).toEqual(['standard','high']);
  for(const quality of GRAPHICS_QUALITIES)expect(loadGraphicsQuality({getItem:()=>quality})).toBe(quality);
});

it('reads the retired low tier as Performance',()=>{
  expect(loadGraphicsQuality({getItem:()=> 'low'})).toBe('standard');
});

it('holds both tiers at 30fps; Performance renders fewer pixels and less detail',()=>{
  const {standard,high}=graphicsBudget;
  expect(standard.maxFps).toBe(30);expect(high.maxFps).toBe(30);
  expect(standard.maxDpr).toBe(1);expect(high.maxDpr).toBe(1);
  expect(renderPixelRatio('high',2)).toBe(1);expect(renderPixelRatio('standard',2)).toBe(.85);expect(renderPixelRatio('standard',.5)).toBeCloseTo(.425);
  expect(standard.shadowSize).toBeLessThan(high.shadowSize);
  for(const density of ['rainDensity','snowDensity'] as const){expect(standard[density]).toBeGreaterThan(0);expect(standard[density]).toBeLessThanOrEqual(high[density]);}
  const specs=Array.from({length:64},(_,i)=>({id:`resident-${i}`,distance:i+1,visible:false}));
  for(const [place,cap] of Object.entries(backgroundCaps)){
    expect(cap.standard).toBeGreaterThan(0);expect(cap.standard).toBeLessThanOrEqual(cap.high);
    expect(selectBackgroundResidents(specs,place as keyof typeof backgroundCaps,'standard')).toHaveLength(cap.standard);
  }
});
