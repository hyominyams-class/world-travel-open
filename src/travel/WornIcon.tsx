import { Glasses, Hand, Shirt } from 'lucide-react';

/** Icon for a piece of clothing listed by wornItems(). Decorative: the label is given beside it or in the meter's name. */
export function WornIcon({ id, size }: { id: string; size: number }) {
  const Icon = id === 'gloves' ? Hand : id === 'sunOutfit' ? Glasses : Shirt;
  return <Icon className="travel-worn-icon" size={size} aria-hidden="true" />;
}
