import {beforeEach,expect,it,vi} from 'vitest';
import type {Scene} from '@babylonjs/core/scene';

const mocks=vi.hoisted(()=>({
 canUseKtx2Image:vi.fn(),configureKtx2:vi.fn(),loadCheckedTexture:vi.fn(),sourceTexture:vi.fn(),
}));
vi.mock('../src/life/ktx2',()=>({canUseKtx2Image:mocks.canUseKtx2Image,configureKtx2:mocks.configureKtx2}));
vi.mock('../src/life/checkedTexture',()=>({loadCheckedTexture:mocks.loadCheckedTexture}));
vi.mock('@babylonjs/core/Materials/Textures/texture',()=>({Texture:class{
 constructor(...args:unknown[]){mocks.sourceTexture(...args);}
}}));

import {loadIrradianceBake} from '../src/life/irradianceBakes';

const source='/assets/frontage.png';
const variant={width:2048,height:2048,ktx2:'/assets/frontage.ktx2',webp:'/assets/frontage.webp',
 sourceSha256:'source',ktx2Sha256:'ktx2',webpSha256:'webp'};
const scene=(maxTextureSize=4096)=>({isDisposed:false,getEngine:()=>({getCaps:()=>({maxTextureSize})})}) as unknown as Scene;
beforeEach(()=>{vi.resetAllMocks();mocks.canUseKtx2Image.mockReturnValue(true);});

it('loads the full linear KTX2 and skips the two alternatives on success',async()=>{
 const target=scene(),compressed={url:variant.ktx2};
 mocks.loadCheckedTexture.mockResolvedValueOnce(compressed);
 expect(await loadIrradianceBake(target,source,variant)).toBe(compressed);
 expect(mocks.loadCheckedTexture.mock.calls).toEqual([[target,variant.ktx2,{
  gammaSpace:false,invertY:false,compressed:true,size:variant,
 }]]);
 expect(mocks.sourceTexture).not.toHaveBeenCalled();
});

it('falls back from KTX2 to linear lossless WebP, then only requests PNG after both fail',async()=>{
 const target=scene();
 await loadIrradianceBake(target,source,variant);
 expect(mocks.loadCheckedTexture.mock.calls.map(call=>call[1])).toEqual([variant.ktx2,variant.webp]);
 expect(mocks.sourceTexture.mock.calls).toEqual([[source,target,false,false]]);
});

it('skips KTX2 initialization on unsupported or oversized surfaces',async()=>{
 mocks.canUseKtx2Image.mockReturnValue(false);
 const target=scene(),lossless={url:variant.webp};
 mocks.loadCheckedTexture.mockResolvedValueOnce(lossless);
 expect(await loadIrradianceBake(target,source,variant)).toBe(lossless);
 expect(mocks.loadCheckedTexture.mock.calls).toEqual([[target,variant.webp,{
  gammaSpace:false,invertY:false,size:variant,
 }]]);
 expect(mocks.configureKtx2).not.toHaveBeenCalled();
 mocks.loadCheckedTexture.mockClear();
 mocks.canUseKtx2Image.mockReturnValue(true);
 const small=scene(1024);
 await loadIrradianceBake(small,source,variant);
 expect(mocks.loadCheckedTexture).not.toHaveBeenCalled();
 expect(mocks.configureKtx2).not.toHaveBeenCalled();
 expect(mocks.sourceTexture.mock.calls).toEqual([[source,small,false,false]]);
});
