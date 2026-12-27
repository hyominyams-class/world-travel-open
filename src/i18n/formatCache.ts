/** 3-12 (`hudLean`): number and date formatters reused per locale and options. A HUD render
 * built several `Intl` formatters (ICU objects) every time the scene reported a step; the
 * formatted text is the same. */
const numbers=new Map<string,Intl.NumberFormat>();
const dates=new Map<string,Intl.DateTimeFormat>();

/** `new Intl.NumberFormat(locale)` or with `maximumFractionDigits`, made once per pair. */
export function numberFormat(locale:string,maximumFractionDigits?:number):Intl.NumberFormat{
 const key=maximumFractionDigits===undefined?locale:locale+'|'+maximumFractionDigits;
 let format=numbers.get(key);
 if(!format){format=new Intl.NumberFormat(locale,maximumFractionDigits===undefined?undefined:{maximumFractionDigits});numbers.set(key,format);}
 return format;
}

/** Medium date and short time in a place's time zone, made once per locale and zone. */
export function placeDateTimeFormat(locale:string,timeZone:string):Intl.DateTimeFormat{
 const key=locale+'|'+timeZone;
 let format=dates.get(key);
 if(!format){format=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone});dates.set(key,format);}
 return format;
}
