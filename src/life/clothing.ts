export const clothingItems = ['raincoat', 'hood', 'coat', 'gloves'] as const;
export type ClothingItem = typeof clothingItems[number];
export interface ClothingState { raincoat: boolean; hood: boolean; coat: boolean; gloves: boolean }
export const bareClothing = (): ClothingState => ({ raincoat: false, hood: false, coat: false, gloves: false });
export function changeClothing(clothing: ClothingState, item: ClothingItem): ClothingState {
  if (item === 'hood' && !clothing.raincoat) return clothing;
  const next = { ...clothing, [item]: !clothing[item] };
  if (item === 'raincoat') { next.hood = false; if (next.raincoat) next.coat = false; }
  if (item === 'coat' && next.coat) { next.raincoat = false; next.hood = false; }
  return next;
}
export function validClothing(value: unknown): value is ClothingState {
  const v = value as ClothingState;
  return !!v && clothingItems.every(item => typeof v[item] === 'boolean') && (!v.hood || v.raincoat) && !(v.raincoat && v.coat);
}
