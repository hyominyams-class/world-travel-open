import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {readableSignGeometry} from '../src/life/readableSign';
import {SIGN_ATLAS,atlasUvs,layoutSignAtlas,planSignAtlas,signStyle,signStyleKey,signTextureSize,type AtlasRect,type PlacedSign} from '../src/life/signAtlas';

const overlaps=(a:AtlasRect,b:AtlasRect,pad:number)=>a.x-pad<b.x+b.width+pad&&b.x-pad<a.x+a.width+pad&&a.y-pad<b.y+b.height+pad&&b.y-pad<a.y+a.height+pad;

describe('Sign atlas (3-2)',()=>{
 it('keeps the single-texture sizes of the former per-sign path',()=>{
  expect(signTextureSize(2.9,.42)).toEqual({width:1024,height:148});
  expect(signTextureSize(.54,2.09)).toEqual({width:265,height:1024});
  expect(signTextureSize(.2,2.4)).toEqual({width:192,height:1024});
  expect(signTextureSize(6,.2)).toEqual({width:1024,height:96});
 });
 it('packs rectangles with padding, inside the atlas and without overlap',()=>{
  const sizes=[{width:900,height:120},{width:150,height:700},{width:4000,height:90},{width:1200,height:140},{width:170,height:560},{width:170,height:560}];
  const layout=layoutSignAtlas(sizes,2048,2);
  expect(layout.height%4).toBe(0);
  layout.rects.forEach((r,i)=>{
   expect(r.x).toBeGreaterThanOrEqual(2);expect(r.y).toBeGreaterThanOrEqual(2);
   expect(r.x+r.width+2).toBeLessThanOrEqual(2048);expect(r.y+r.height+2).toBeLessThanOrEqual(layout.height);
   expect(r.height).toBe(sizes[i].height);expect(r.width).toBe(Math.min(sizes[i].width,2044));
   for(let j=i+1;j<layout.rects.length;j++)expect(overlaps(r,layout.rects[j],2)).toBe(false);
  });
 });
 it('fits every Myeongdong and cafe sign style in one texture at the planned density',()=>{
  for(const place of ['myeongdong','cafe']){
   const meta=JSON.parse(readFileSync(`public/assets/life/${place}.json`,'utf8')) as {signs:PlacedSign[]};
   const styles=[...new Map(meta.signs.map(s=>{const style=signStyle(s);return [signStyleKey(style),style];})).values()];
   const plan=planSignAtlas(styles);
   expect(plan.width).toBeLessThanOrEqual(SIGN_ATLAS.width);expect(plan.height).toBeLessThanOrEqual(SIGN_ATLAS.maxHeight);
   expect(plan.rects.every(r=>r.x+r.width<=plan.width)).toBe(true);
   expect(plan.scale).toBe(1);
   // At least the former per-sign texel count would cost in separate textures is saved.
   const former=styles.reduce((sum,s)=>{const t=signTextureSize(s.width,s.height);return sum+t.width*t.height;},0);
   expect(plan.width*plan.height).toBeLessThan(former);
  }
 });
 it('maps both faces of a sign into its rectangle with text upright and left-to-right',()=>{
  const rect={x:100,y:40,width:300,height:50},data=readableSignGeometry(new Vector3(0,0,1),3,.5),uvs=atlasUvs(data.uvs,rect,1000,200);
  for(let face=0;face<2;face++){
   const u=(k:number)=>uvs[face*8+k*2],v=(k:number)=>uvs[face*8+k*2+1];
   // Corners: bottom-left, bottom-right, top-right, top-left.
   expect([u(0),u(1),u(2),u(3)]).toEqual([.1,.4,.4,.1]);
   // Canvas rows 40–90 of 200, uploaded with Y inverted.
   expect(v(0)).toBeCloseTo(1-90/200);expect(v(3)).toBeCloseTo(1-40/200);
  }
 });
});
