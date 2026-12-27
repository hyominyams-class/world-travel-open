/** One authored profile; weather attenuation is applied here only once. */
export function libraryLighting(night:number,overcast:number,storm:number){return {
 sun:1.04*(1-night*.98)*(1-overcast*.82)*(1-storm*.55),
 fill:.21*(1-night*.5)*(1-storm*.48),
 environment:.27*(1-night*.72)*(1-storm*.64),
 exposure:1.02*(1-storm*.12),
 irradiance:.68*(1-night*.84)*(1-overcast*.28),
 lamp:.30+.4*night,
};}
