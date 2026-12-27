export const wearSeconds=.65;
export const garments=['coat','ru_coat','rw_layer','eg_prepare','gloves','ru_gloves'] as const;
export type Garment=typeof garments[number];
export const isGarment=(id:string):id is Garment=>garments.some(g=>g===id);
export const garmentLabels={
 coat:'dress.coat',ru_coat:'dress.parka',rw_layer:'dress.shell',eg_prepare:'dress.linen',
 gloves:'travel.worn.gloves',ru_gloves:'dress.thermal'
} as const;
export const wardrobeKey='travel.wardrobe.v1';
export interface Outfit {layer?:Garment; gloves?:Garment}
export const slotFor=(id:Garment)=>id.endsWith('gloves')?'gloves':'layer';
export function readWardrobe():Outfit {
 const outfit:Outfit={};
 try{
  const data=JSON.parse(localStorage.getItem(wardrobeKey)??'{}');
  for(const slot of ['layer','gloves'] as const){
   const id=data?.[slot];
   if(isGarment(id)&&slotFor(id)===slot)outfit[slot]=id;
  }
 }catch{/* Session only. */}
 return outfit;
}
export function saveOutfit(outfit:Outfit){
 try{localStorage.setItem(wardrobeKey,JSON.stringify(outfit));}catch{/* Session only. */}
}
export function dressingFrame(id:string,progress:number) {
 if(!isGarment(id))return;
 const t=Number.isFinite(progress)?Math.max(0,Math.min(1,progress)):0;
 const egypt=id==='eg_prepare',gloves=id==='gloves'||id==='ru_gloves';
 return {id,t,egypt,gloves} as const;
}
export type DressingFrame=NonNullable<ReturnType<typeof dressingFrame>>;
