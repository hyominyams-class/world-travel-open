import {expect,it} from 'vitest';
import {summarizeUrlTextureMemory,texturePayloadBytes} from '../src/life/textureFootprint';

const texture={width:2048,height:2048,type:0,format:5,generateMipMaps:true};

it('accounts for complete RGBA8 and compressed mip chains, including minimum blocks',()=>{
 expect(texturePayloadBytes(texture)).toBe(22_369_620);
 expect(texturePayloadBytes({...texture,format:37808})).toBe(5_592_432);
 expect(texturePayloadBytes({...texture,format:36493})).toBe(5_592_432);
 expect(texturePayloadBytes({...texture,format:37492})).toBe(2_796_216);
 expect(texturePayloadBytes({...texture,format:37497})).toBe(5_592_432);
 expect(texturePayloadBytes({...texture,width:1,height:1,format:37497})).toBe(16);
});

it('uses the actual ASTC block dimensions and non-square mip extents',()=>{
 expect(texturePayloadBytes({...texture,width:10,height:7,format:37843,generateMipMaps:false})).toBe(64);
 expect(texturePayloadBytes({...texture,width:9,height:3,format:37493})).toBe(48);
 expect(texturePayloadBytes({...texture,width:32,height:16,format:5,type:2,generateMipMaps:false})).toBe(4096);
 expect(texturePayloadBytes({...texture,width:0})).toBeNull();
 expect(texturePayloadBytes({...texture,type:-1})).toBeNull();
 expect(texturePayloadBytes({...texture,format:9999})).toBeNull();
});

it('counts distinct ready 2D URL allocations once and leaves unknown allocations explicit',()=>{
 const url={...texture,source:1,isReady:true,isCube:false,isRenderTarget:false};
 expect(summarizeUrlTextureMemory([
  url,url,{...url},{...url,format:37808},{...url,type:-1},{...url,isReady:false},
  {...url,source:3},{...url,isRenderTarget:true},{...url,isCube:true},{...url,is2DArray:true},
 ])).toEqual({
  bytes:50_331_672,known:3,unknown:1,notReady:1,
  byFormat:{5:{count:3,bytes:44_739_240,unknown:1},37808:{count:1,bytes:5_592_432,unknown:0}},
 });
});
