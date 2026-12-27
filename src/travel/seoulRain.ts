/** The authored shower waits for the umbrella walk; shopping/reading speed must not end it. */
export function seoulRainLimit(progress:{completed:readonly string[]}):number {
 return progress.completed.includes('rain_rest')?240:120;
}
/** Also repairs the presentation of old saves that already exhausted the wall-clock timer. */
export function seoulRainSeconds(progress:{rainSeconds:number;completed:readonly string[]}):number {
 return Math.min(progress.rainSeconds,seoulRainLimit(progress));
}
