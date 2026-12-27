import atlases from './foliageAtlases.generated.json';

export const foliageAtlasVariants:Record<string,{width:number;height:number;webp?:string;ktx2?:string}|undefined>=atlases;
export function regionalFoliageAtlas(place:string):string{
 return `/assets/new-map-nature-v1/${place.startsWith('rw_')?'rwanda':'tundra'}-foliage.png`;
}
