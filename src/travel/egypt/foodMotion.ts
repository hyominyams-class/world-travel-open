import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {liftPath,smoothStep} from '../objectMotion';

/** A surface owns the food until the palm arrives. Each utensil completes its
 * return before the next one starts; there is no modulo-path discontinuity. */
export function foodMotion(phase:number,source:Vector3,carry:Vector3,mouth:Vector3,consumed=false){
 const t=Math.max(0,Math.min(1,phase));
 let point=source.clone();
 if(t>=.18&&t<.34)point=liftPath(source,carry,(t-.18)/.16,.025);
 else if(t>=.34&&t<.54)point=liftPath(carry,mouth,(t-.34)/.20,.015);
 else if(t>=.54&&t<.64)point=mouth.clone();
 else if(t>=.64&&t<.80)point=liftPath(mouth,carry,(t-.64)/.16,.015);
 else if(t>=.80)point=consumed?carry.clone():liftPath(carry,source,(t-.80)/.14,.025);
 return {point,reach:smoothStep(t/.18)*(1-smoothStep((t-.94)/.06)),held:t>=.18&&(consumed?t<.64:t<.94),visible:!consumed||t<.64,
  lean:.24*smoothStep(t/.18)*(1-smoothStep((t-.26)/.14))};
}
