import {namsanRest} from './worldPolishLayout';
/** Foot positions are outside the bar/stool collision volumes; the seat is entered only by the sit gesture. */
export const cafeStanding=[-2.84,-1.05] as const;
export const cafeSeat=[-3.1,-1.7] as const;

export const namsanSeat=namsanRest.seat;
export const namsanStanding=namsanRest.standing;
