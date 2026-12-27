import type {IGLTF} from '@babylonjs/loaders/glTF/2.0/glTFLoaderInterfaces';

export const originalGravelTexture='/assets/new-map-nature-v1/gravel-road.png';
export const gravelTextureSha256='a6d06f02264201dc3f3029e4ea9f3c93bcd01275179f92d3d54aebec4bbc7618';
export const sharedGravelTexture=`/assets/map-render-v1/${gravelTextureSha256}.png`;

interface GravelWebpSource {
 sourceUrl:string;
 sourceSha256:string;
 textureUrl:string;
 textureSha256:string;
}
export type GravelWebpSpec=GravelWebpSource&(
 {strategy?:'variant';url:string;sha256:string}|{strategy:'image-alias';url?:never;sha256?:never}
);
export interface RegionalBaseColorWebpSpec {
 sourceUrl:string;
 sourceSha256:string;
 slots:readonly {materialName:string;sourceSha256:string;textureUrl:string}[];
}

export function regionalGravelWebpUri(textureUrl:string):string|undefined {
 const file=textureUrl.match(/^\/assets\/map-render-v1\/([a-f0-9]{64}\.webp)$/);
 return file?.[1];
}

type RegionalAlbedoGltf=Pick<IGLTF,'materials'|'textures'|'extensionsUsed'>&{
 images?:{uri?:string;mimeType?:string}[];
};

/** Keep the original image and sampler while adding a lossless WebP source. */
export function bindRegionalBaseColorWebp(gltf:RegionalAlbedoGltf,materialName:string,originalSha256:string,textureUrl:string):boolean {
 const uri=regionalGravelWebpUri(textureUrl),material=gltf.materials?.find(item=>item.name===materialName);
 const slot=material?.pbrMetallicRoughness?.baseColorTexture?.index;
 const texture=slot===undefined?undefined:gltf.textures?.[slot];
 const images=gltf.images;
 if(!uri||!images||texture?.source===undefined||images[texture.source]?.uri!==`${originalSha256}.png`||
  texture.extensions?.KHR_texture_basisu||texture.extensions?.EXT_texture_webp)return false;
 const source=images.push({uri,mimeType:'image/webp'})-1;
 texture.extensions={...texture.extensions,EXT_texture_webp:{source}};
 if(!gltf.extensionsUsed?.includes('EXT_texture_webp'))gltf.extensionsUsed=[...(gltf.extensionsUsed??[]),'EXT_texture_webp'];
 return true;
}

/** Reproduce the already-authored WebP binding in the original GLB's parsed JSON. */
export function bindRegionalGravelWebp(gltf:RegionalAlbedoGltf,materialName:string,textureUrl:string):boolean {
 return bindRegionalBaseColorWebp(gltf,materialName,gravelTextureSha256,textureUrl);
}

export function usesGravelTexture(loadedUrl:string|null|undefined,expectedUrl:string):boolean {
 return loadedUrl===expectedUrl||loadedUrl===`data:${expectedUrl}`;
}

/** Use the same HTTP cache key as the map's verified, byte-identical image. */
export function gravelTextureFor(pathTextureUrl?:string,webpUrl?:string):string {
 if(webpUrl&&usesGravelTexture(pathTextureUrl,webpUrl))return webpUrl;
 return usesGravelTexture(pathTextureUrl,sharedGravelTexture)?sharedGravelTexture:originalGravelTexture;
}
