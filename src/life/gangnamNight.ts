/** One final lighting contract, applied after shared weather settings. */
export function gangnamLightingMinute(minute:number){return minute<6*60?minute+1440:minute;}
export function gangnamNightLighting(night:number){
  const t=Math.max(0,Math.min(1,night));
  return {sun:2*(1-t),fill:.18*(1-t)+.20*t,environment:.3*(1-t)+.31*t,exposure:1.02*(1-t)+1.08*t,fogDensity:.0012+.0008*t,bakedWeight:t,directWeight:1-t};
}
