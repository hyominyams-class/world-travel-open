import type { LifeWeatherFrame } from '../../life/weather';
import type { Place } from '../../life/state';
import type { CountryProgress } from '../state';

export const SQUALL_TIMING={warning:12,heavy:20,storm:36,easing:60} as const;
export const SQUALL_VISIT_SECONDS=68;
type SquallProgress=Pick<CountryProgress,'rainStarted'|'rainSeconds'|'wetness'|'localSqualls'>;

/** Country progress owns independent bay and forest visits. Free exploration
 * supplies a transient visit clock and never advances the saved story. */
export function singaporeWeather(r:SquallProgress,place:Place='sg_kampong',visitSeconds?:number):LifeWeatherFrame {
 const {warning,heavy,storm,easing}=SQUALL_TIMING;
 const coast=place==='sg_marina',forest=place==='sg_rainforest';
 const local=visitSeconds??(coast||forest?r.localSqualls?.[place]:undefined);
 const inherited=forest&&r.rainStarted;
 const started=local!==undefined?local>=8:!coast&&r.rainStarted;
 const t=local!==undefined?Math.max(0,local-8):started?Math.max(forest?easing:0,r.rainSeconds):0;
 const phase=!started?(inherited?'after_shower':'heat'):t<warning?'clouding':t<storm?'squall':t<easing?'easing':'after_shower';
 const grow=Math.min(1,Math.max(0,(t-warning)/(heavy-warning))),fade=Math.min(1,Math.max(0,(t-storm)/(easing-storm)));
 const rain=grow*(1-fade);
 const cloud=!started?(inherited?.35:.12):t<warning?.12+.85*t/warning:t<storm?.97:.97-.62*fade;
 const initialWind=coast?4.2:forest?1.1:1.8,peakWind=coast?12:forest?7:11;
 const buildup=Math.min(1,t/9);
 const gust=!started?0:t<warning?buildup:t<storm?.82+.15*Math.cos((t-warning)*.72):.42*(1-fade);
 const wetness=local===undefined?(coast?0:r.wetness):Math.max(inherited?r.wetness:0,Math.min(1,Math.max(0,(t-warning)/13)));
 const initialC=coast?32.2:forest?(inherited?28.4:29.5):32.8;
 const initialRh=coast?72:forest?(inherited?92:84):68;
 const low=forest?26.4:27.7,highRh=forest?98:94;
 const interpolate=(start:number,peak:number,end:number)=>start+(peak-start)*grow+(end-peak)*fade;
 return {season:'summer',climateCode:'Af',timezone:'Asia/Singapore',phase,
  minute:660+(forest?Math.max(easing,r.rainSeconds):0)*.65+(forest&&local===undefined?0:t*.65),
  temperatureC:interpolate(initialC,low,forest?28.4:29.3),
  humidityPct:interpolate(initialRh,highRh,forest?92:89),
  cloudCover:cloud,rainIntensity:rain,snowIntensity:0,wetness,
  windSpeedMps:initialWind+(peakWind-initialWind)*buildup+((forest?1.1:coast?4.2:2)-peakWind)*fade,
  windDirectionDeg:265,gustStrength:gust,
  sourceKind:'curated',sourceId:'singapore-authored-squall-v1'};
}
