/** Gameplay movement and validation share one speed budget. */
export function playerSpeed(indoor:boolean,running:boolean){
 return indoor?(running?2.8:1.5):(running?4.8:1.9);
}

/** An input release can happen inside a sample, so bound it by the fastest
 * outdoor gait, then apply the tutorial's separate gait and direction checks. */
export function validOutdoorSample(metres:number,seconds:number){
 return Number.isFinite(seconds)&&seconds>0&&seconds<=.25&&Number.isFinite(metres)&&
  metres>=0&&metres<=playerSpeed(false,true)*seconds+.025;
}
