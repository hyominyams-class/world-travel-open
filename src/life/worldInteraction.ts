import type { LifeState } from './state';
import type { MessageKey } from '../i18n';

export type WorldInteraction =
  | { type: 'book'; book: number }
  | { type: 'pack'; item: 'water' | 'umbrella' | 'cap' }
  | { type: 'borrow' }
  | { type: 'meter' };

export function interactionForMesh(name: string, stage: LifeState['stage']): WorldInteraction | null {
  if (name === 'Outdoor weather display' && ['home_forecast','home_pack','home_end'].includes(stage)) return { type: 'meter' };
  const book = name.match(/^(?:library_)?Display_book([0-7])(?:\b|_)/);
  if (stage === 'library_select' && book) return { type: 'book', book: Number(book[1]) };
  if (stage === 'library_checkout' && /^(?:library_)?Checkout_book(?:\b|_)/.test(name)) return { type: 'borrow' };
  const pack = name.match(/^(?:apartment_)?Pack_(water|umbrella|cap)(?:\b|_)/);
  if (stage === 'home_pack' && pack) return { type: 'pack', item: pack[1] as 'water'|'umbrella'|'cap' };
  return null;
}

export function interactionLabel(action: WorldInteraction): MessageKey {
  return action.type === 'book' ? `life.book.${action.book}` as MessageKey
    : action.type === 'pack' ? `life.equipment.${action.item}`
    : action.type === 'borrow' ? 'life.action.borrow' : 'life.meter.open';
}

export function canWorldInteract(state: LifeState, action: WorldInteraction): boolean {
  return action.type === 'book' ? state.stage === 'library_select' && Number.isInteger(action.book) && action.book >= 0 && action.book < 8
    : action.type === 'pack' ? state.stage === 'home_pack'
    : action.type === 'borrow' ? state.stage === 'library_checkout'
    : ['home_forecast','home_pack','home_end'].includes(state.stage);
}
