import {describe,it,expect} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {findRoute,type NavWorld} from '../src/life/navigation';
import {bindRegionalGravelWebp,gravelTextureFor,gravelTextureSha256,originalGravelTexture,sharedGravelTexture} from '../src/travel/newMaps/gravelTexture';

describe('authored road guidance without restricting free walking',()=>{
 const world:NavWorld={floorY:0,walkBounds:{minX:-5,maxX:25,minZ:-5,maxZ:15},colliders:[],collisionPolygons:[],preferredPaths:[{width:2,points:[[0,0],[0,8],[20,8],[20,0]]}]};
 it('follows a continuous road instead of drawing a shortcut through the planted interior',()=>{const route=findRoute(world,[0,0,0],[20,0,0]);expect(route.length).toBeGreaterThan(2);expect(route.some(p=>p[2]>5)).toBe(true);expect(route[0]).toEqual([0,.06,0]);expect(route.at(-1)).toEqual([20,.06,0]);});
 it('keeps short interaction approaches direct and does not change maps without preferred paths',()=>{const short=findRoute(world,[0,0,0],[0,0,2]);expect(short.every(p=>p[0]===0)).toBe(true);const plain={...world,preferredPaths:undefined};expect(findRoute(plain,[0,0,0],[20,0,0]).every(p=>p[2]===0)).toBe(true);});
});

it('shares only the exact shipped gravel image and preserves the authored fallback',()=>{
 for(const url of [originalGravelTexture,sharedGravelTexture]){
  const sha256=createHash('sha256').update(readFileSync('public'+url)).digest('hex');
  expect(sha256).toBe(gravelTextureSha256);
 }
 expect(gravelTextureFor(`data:${sharedGravelTexture}`)).toBe(sharedGravelTexture);
 expect(gravelTextureFor(sharedGravelTexture)).toBe(sharedGravelTexture);
 expect(gravelTextureFor('/assets/revised-path.png')).toBe(originalGravelTexture);
 expect(gravelTextureFor(undefined)).toBe(originalGravelTexture);
 const verifiedWebp='/assets/shared-gravel.webp';
 expect(gravelTextureFor(`data:${verifiedWebp}`,verifiedWebp)).toBe(verifiedWebp);
 expect(gravelTextureFor('data:/assets/different.webp',verifiedWebp)).toBe(originalGravelTexture);
 expect(gravelTextureFor(`data:${sharedGravelTexture}`,verifiedWebp)).toBe(sharedGravelTexture);
});

it('only aliases the authored gravel slot and retains its original PNG binding',()=>{
 const gltf={materials:[{name:'RW path',pbrMetallicRoughness:{baseColorTexture:{index:0}}}],
  textures:[{source:0,sampler:2},{source:1}],images:[{uri:`${gravelTextureSha256}.png`},{uri:'wall.webp'}],
  extensionsUsed:['KHR_texture_basisu']};
 const url=`/assets/map-render-v1/${'b'.repeat(64)}.webp`;
 const original=structuredClone(gltf);
 expect(bindRegionalGravelWebp(gltf,'RU path',url)).toBe(false);
 expect(bindRegionalGravelWebp(gltf,'RW path','/assets/other.webp')).toBe(false);
 expect(gltf).toEqual(original);
 expect(bindRegionalGravelWebp(gltf,'RW path',url)).toBe(true);
 expect(gltf.textures).toEqual([{source:0,sampler:2,extensions:{EXT_texture_webp:{source:2}}},{source:1}]);
 expect(gltf.images).toEqual([...original.images,{uri:url.split('/').at(-1),mimeType:'image/webp'}]);
 expect(gltf.extensionsUsed).toEqual(['KHR_texture_basisu','EXT_texture_webp']);
 expect(bindRegionalGravelWebp(gltf,'RW path',url)).toBe(false);
});
