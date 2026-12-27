import type { TravelState } from './state';

/** Keep progress, but never restart an arrival film after the destination fails. */
export function recoverFailedTransition(origin: TravelState): TravelState {
  return origin.mode === 'hub' && origin.hubIndex === 2
    ? {...origin, hubIndex: 3}
    : origin;
}
