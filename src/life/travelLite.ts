import roomFiles from './travelRooms.generated.json';
import assets from './travelLite.generated.json';

const replacements:Readonly<Record<string,string>>=assets.images;
export const gardenAssets=assets.garden;
export const lawnTexture=assets.turf;

/** Match prefetch and Babylon after regional and landmark substitutions. */
export function travelImage(url:string):string{
 return replacements[url]??url;
}

/** The loader delegates URI checks to preprocessUrlAsync when it is set. */
export async function travelResource(url:string):Promise<string>{
 const asset=new URL(url,location.origin);
 if(asset.origin!==location.origin||!asset.pathname.startsWith('/assets/')||
    /%2f|%5c|%2e/i.test(url)||url.includes('..')||url.includes('\\'))throw Error('Invalid travel asset path');
 return travelImage(asset.pathname+asset.search);
}

const rooms:Readonly<Record<string,string>>=roomFiles;
export function travelModel(url:string):string{
 return rooms[url]??url;
}
