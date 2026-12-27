import type {Serving} from './catalog';

export interface ServingView {
 token:number;
 item:Serving;
 angle:number;
 focus?:import('./inspection').Ingredient;
 eating:boolean;
 clearing?:boolean;
 reduced:boolean;
 report:(token:number,phase:'ready'|'failed'|'consumed'|'finished'|'cleared')=>void;
}
