import type { JourneyAction, JourneyZone, WorldInteraction } from '../journey/contracts';
import { translate, type Locale, type MessageKey } from './catalog';
export const questKeys = {
  'weather-board': 'quest.weather-board',
  'myeongdong-sign': 'quest.myeongdong-sign',
  'cafe-weather': 'quest.cafe-weather',
  'namsan-shade': 'quest.namsan-shade',
  'tower-visit': 'quest.tower-visit',
  'tower-photo': 'quest.tower-photo',
  'cafe-rest': 'action.cafe-rest',
  'pavilion-rest': 'action.pavilion-rest',
} as const satisfies Record<JourneyAction, MessageKey>;
export const zoneKeys = {
  cityhall: 'zone.cityhall', myeongdong: 'zone.myeongdong', namsan: 'zone.namsan', cafe: 'zone.cafe',
} as const satisfies Record<JourneyZone, MessageKey>;
export function interactionLabel(locale: Locale, item: WorldInteraction): string {
  if (item.labelMessage) return translate(locale, item.labelMessage.key, item.labelMessage.params);
  if (item.targetZone) return translate(locale, 'travel.to', { place: translate(locale, zoneKeys[item.targetZone]) });
  if (item.action) return translate(locale, questKeys[item.action]);
  return item.label; // Legacy asset labels are migrated incrementally; new assets must supply labelMessage.
}
