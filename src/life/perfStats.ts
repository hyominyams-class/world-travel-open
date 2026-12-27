/** Pure statistics for the 30fps budget. Shared by the in-game recorder and QA tools. */
export type DrawPhase='main'|'shadow'|'probe'|'target';
export type FrameSample={
 /** performance.now() after the frame was submitted. */
 t:number;
 /** Time since the previous presented 3D frame. */
 interval:number;
 /** Game logic before scene.render (input, travel, crowd, weather). */
 logic:number;
 /** scene.render: animations, active meshes, shadow and main passes. */
 render:number;
 /** Parts of render: Babylon animations, onBeforeRender updates (crowds, weather,
  * LOD), and active-mesh evaluation plus draw submission for every pass. */
 animation?:number;updates?:number;submit?:number;
 /** CPU time spent rendering shadow maps this frame (part of submit). */
 shadow?:number;
 /** GPU time from the timer query, when the browser exposes it. */
 gpu:number|null;
 draws:Record<DrawPhase,number>;
 /** Shader programs and textures created since the previous presented frame (1-5:
  * attributes stalls that show no main-thread long frame to GPU-side first use). */
 effects?:number;textures?:number;
};
export type LongFrameScript={invoker:string;type:string;source:string;duration:number};
export type LongFrame={start:number;duration:number;blocking:number;styleAndLayout:number;scripts:LongFrameScript[]};

/** Plan section 1: 30fps with p95 ≤ 36ms, ≤ 2% over 40ms and no frame over 100ms. */
export const frameBudget={targetMs:1000/30,p95Ms:36,slowMs:40,slowShare:.02,stallMs:100} as const;

export function percentile(values:readonly number[],fraction:number):number|null{
 if(!values.length)return null;
 const sorted=[...values].sort((a,b)=>a-b);
 return sorted[Math.min(sorted.length-1,Math.max(0,Math.ceil(sorted.length*fraction)-1))];
}
const round=(value:number|null)=>value===null?null:Math.round(value*10)/10;

export type LongFrameSource='react'|'render'|'input'|'timer'|'worker'|'other';
/** Attribute a long-animation-frame script to the part of the game that ran it.
 * Production bundles hide file names, so the invoker decides there: React's
 * scheduler runs from MessagePort messages and the render loop from rAF. */
export function longFrameSource(script:Pick<LongFrameScript,'invoker'|'type'|'source'>):LongFrameSource{
 const {invoker,type,source}=script;
 if(/react-dom|scheduler/.test(source)||/MessagePort\.onmessage/.test(invoker))return 'react';
 if(type==='user-callback'&&/FrameRequestCallback/.test(invoker))return 'render';
 if(/Worker\.onmessage|decoder/.test(invoker+source))return 'worker';
 if(/key|pointer|touch|mouse/i.test(invoker))return 'input';
 if(/setTimeout|setInterval/.test(invoker))return 'timer';
 return 'other';
}

const part=(frames:readonly FrameSample[],key:'animation'|'updates'|'submit'|'shadow',q=.5)=>round(percentile(frames.map(f=>f[key]).filter((v):v is number=>v!==undefined),q));

export type FrameSummary={
 frames:number;durationMs:number;
 intervalP50:number|null;intervalP95:number|null;intervalP99:number|null;intervalMax:number|null;
 slowShare:number;stalls:number;
 logicP50:number|null;logicP95:number|null;renderP50:number|null;renderP95:number|null;gpuP50:number|null;gpuP95:number|null;
 animationP50:number|null;updatesP50:number|null;submitP50:number|null;shadowP50?:number|null;shadowP95?:number|null;
 draws:Record<DrawPhase,number>;
 longFrames:{count:number;totalMs:number;styleAndLayoutMs:number;bySource:Record<LongFrameSource,number>};
 pass:{p95:boolean;slow:boolean;stalls:boolean;all:boolean};
};

export function summarizeFrames(frames:readonly FrameSample[],longFrames:readonly LongFrame[]=[]):FrameSummary{
 const intervals=frames.map(f=>f.interval),gpu=frames.map(f=>f.gpu).filter((v):v is number=>v!==null&&Number.isFinite(v));
 const medianDraw=(phase:DrawPhase)=>percentile(frames.map(f=>f.draws[phase]),.5)??0;
 const bySource:Record<LongFrameSource,number>={react:0,render:0,input:0,timer:0,worker:0,other:0};
 for(const frame of longFrames)for(const script of frame.scripts)bySource[longFrameSource(script)]+=script.duration;
 const slowShare=intervals.length?intervals.filter(v=>v>frameBudget.slowMs).length/intervals.length:0;
 const stalls=intervals.filter(v=>v>frameBudget.stallMs).length,p95=percentile(intervals,.95);
 const pass={p95:p95!==null&&p95<=frameBudget.p95Ms,slow:slowShare<=frameBudget.slowShare,stalls:stalls===0,all:false};
 pass.all=pass.p95&&pass.slow&&pass.stalls&&frames.length>0;
 return {
  frames:frames.length,durationMs:frames.length?Math.round(frames[frames.length-1].t-frames[0].t+frames[0].interval):0,
  intervalP50:round(percentile(intervals,.5)),intervalP95:round(p95),intervalP99:round(percentile(intervals,.99)),intervalMax:round(intervals.length?Math.max(...intervals):null),
  slowShare:Math.round(slowShare*1000)/1000,stalls,
  logicP50:round(percentile(frames.map(f=>f.logic),.5)),logicP95:round(percentile(frames.map(f=>f.logic),.95)),
  renderP50:round(percentile(frames.map(f=>f.render),.5)),renderP95:round(percentile(frames.map(f=>f.render),.95)),
  gpuP50:round(percentile(gpu,.5)),gpuP95:round(percentile(gpu,.95)),
  animationP50:part(frames,'animation'),updatesP50:part(frames,'updates'),submitP50:part(frames,'submit'),shadowP50:part(frames,'shadow'),shadowP95:part(frames,'shadow',.95),
  draws:{main:medianDraw('main'),shadow:medianDraw('shadow'),probe:medianDraw('probe'),target:medianDraw('target')},
  longFrames:{count:longFrames.length,totalMs:Math.round(longFrames.reduce((sum,f)=>sum+f.duration,0)),
   styleAndLayoutMs:Math.round(longFrames.reduce((sum,f)=>sum+f.styleAndLayout,0)),
   bySource:Object.fromEntries(Object.entries(bySource).map(([k,v])=>[k,Math.round(v)])) as Record<LongFrameSource,number>},
  pass,
 };
}

/** Plan section 1: no presented interval over 100ms in the first seconds after reveal. */
export function summarizeReveal(intervals:readonly number[]){
 return {frames:intervals.length,max:round(intervals.length?Math.max(...intervals):null),over50:intervals.filter(v=>v>50).length,
  stalls:intervals.filter(v=>v>frameBudget.stallMs).length,pass:intervals.every(v=>v<=frameBudget.stallMs)};
}
