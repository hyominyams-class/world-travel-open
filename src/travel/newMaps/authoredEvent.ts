/** Active simulation time only. No wall-clock timestamps or separately persisted phase. */
export interface AuthoredEvent {
  started:boolean;
  elapsedActiveSeconds:number;
  seenPeak:boolean;
  completed:boolean;
}
export interface EventTiming {warning:number;peakReady:number;easing:number;end:number;presentationSeconds:number}
export const rainTiming:EventTiming={warning:12,peakReady:16,easing:32,end:48,presentationSeconds:16};
export const driftTiming:EventTiming={warning:10,peakReady:14,easing:30,end:44,presentationSeconds:16};
export const freshEvent=():AuthoredEvent=>({started:false,elapsedActiveSeconds:0,seenPeak:false,completed:false});
export const startEvent=(event:AuthoredEvent):AuthoredEvent=>event.started?event:{...event,started:true};
export function eventPhase(event:AuthoredEvent,timing:EventTiming):'idle'|'warning'|'peak'|'easing'|'complete' {
  if(!event.started)return 'idle';
  const seconds=event.elapsedActiveSeconds;
  return seconds>=timing.end?'complete':seconds>=timing.easing?'easing':seconds>=timing.warning?'peak':'warning';
}
export const presentationReady=(event:AuthoredEvent,timing:EventTiming)=>event.started&&event.elapsedActiveSeconds>=timing.peakReady;
export function advanceEvent(event:AuthoredEvent,timing:EventTiming,input:{seconds:number;paused:boolean;sheltered:boolean;presenting:boolean;peakVisible:boolean}):AuthoredEvent {
  if(!event.started||event.completed||input.paused||!Number.isFinite(input.seconds)||input.seconds<=0)return event;
  // Discard frame stalls rather than catching up after a hidden tab or a loading screen.
  const dt=Math.min(input.seconds,.25);
  const rate=input.presenting?(timing.end-timing.peakReady)/timing.presentationSeconds:1;
  const limit=input.sheltered?timing.end:timing.warning-.001;
  const elapsedActiveSeconds=Math.max(event.elapsedActiveSeconds,Math.min(limit,event.elapsedActiveSeconds+dt*rate));
  const visiblePeak=input.peakVisible&&input.presenting&&event.elapsedActiveSeconds>=timing.warning&&event.elapsedActiveSeconds<timing.easing;
  return {...event,elapsedActiveSeconds,seenPeak:event.seenPeak||visiblePeak,completed:elapsedActiveSeconds>=timing.end};
}
/** An explicit skip releases the exit but never claims that the peak was seen. */
export function skipEvent(event:AuthoredEvent,timing:EventTiming):AuthoredEvent {
  return {...event,started:true,elapsedActiveSeconds:timing.end,completed:true};
}
export function validEvent(value:unknown,timing:EventTiming):value is AuthoredEvent {
  if(!value||typeof value!=='object')return false;
  const e=value as AuthoredEvent;
  if(![e.started,e.seenPeak,e.completed].every(v=>typeof v==='boolean')||!Number.isFinite(e.elapsedActiveSeconds)||e.elapsedActiveSeconds<0||e.elapsedActiveSeconds>timing.end)return false;
  return e.completed===(e.elapsedActiveSeconds===timing.end)&&(!e.seenPeak||e.elapsedActiveSeconds>=timing.warning)&&(e.started||e.elapsedActiveSeconds===0&&!e.seenPeak&&!e.completed);
}
