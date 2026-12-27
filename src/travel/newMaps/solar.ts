/** NOAA fractional-year approximation, geometric Sun (no atmospheric refraction).
 * https://gml.noaa.gov/grad/solcalc/solareqns.PDF
 * UTC input avoids the execution host's timezone and DST.
 */
export function solarPosition(dateTime:string,latitude:number,longitude:number){
 const date=new Date(dateTime),year=date.getUTCFullYear(),day=(date.getTime()-Date.UTC(year,0,1))/86400000;
 if(!Number.isFinite(day)||!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)throw new Error('Invalid solar coordinates or date');
 const days=(Date.UTC(year+1,0,1)-Date.UTC(year,0,1))/86400000;
 const gamma=2*Math.PI/days*(day-.5),rad=Math.PI/180;
 const equation=229.18*(.000075+.001868*Math.cos(gamma)-.032077*Math.sin(gamma)-.014615*Math.cos(2*gamma)-.040849*Math.sin(2*gamma));
 const declination=.006918-.399912*Math.cos(gamma)+.070257*Math.sin(gamma)-.006758*Math.cos(2*gamma)+.000907*Math.sin(2*gamma)-.002697*Math.cos(3*gamma)+.00148*Math.sin(3*gamma);
 const minutes=date.getUTCHours()*60+date.getUTCMinutes()+date.getUTCSeconds()/60;
 const solarMinutes=((minutes+equation+4*longitude)%1440+1440)%1440,angle=(solarMinutes/4-180)*rad,lat=latitude*rad;
 const up=Math.sin(lat)*Math.sin(declination)+Math.cos(lat)*Math.cos(declination)*Math.cos(angle);
 const east=-Math.cos(declination)*Math.sin(angle),north=Math.cos(lat)*Math.sin(declination)-Math.sin(lat)*Math.cos(declination)*Math.cos(angle);
 return {elevationDeg:Math.asin(Math.max(-1,Math.min(1,up)))/rad,azimuthDeg:(Math.atan2(east,north)/rad+360)%360,
  /** DirectionalLight rays point away from the Sun; world Z is south. */
  lightDirection:[-east,-up,north] as [number,number,number]};
}
