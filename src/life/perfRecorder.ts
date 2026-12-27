import type {Scene} from '@babylonjs/core/scene';
import type {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import {translate,type Locale} from '../i18n/catalog';
import {perfFlags} from './perfFlags';
import {summarizeFrames,summarizeReveal,type DrawPhase,type FrameSample,type LongFrame} from './perfStats';

/**
 * QA-only frame recorder for the 30fps plan. It never loads in production
 * play: LifeScene attaches it only when perfFlags().recorder is set, which
 * requires a local QA host. It measures what the player sees: intervals
 * between presented 3D frames, logic and render CPU, GPU time, and draw calls
 * split by shadow/probe/offscreen/main pass.
 */
const FRAME_LIMIT=5400,LONG_FRAME_LIMIT=3000,SESSION_LIMIT=40;
type Segment={place:string;quality:string;startedAt:number;endedAt:number;summary:ReturnType<typeof summarizeFrames>;commits:number};
const session:{segments:Segment[];commits:number}={segments:[],commits:0};
let current:PerfRecorder|undefined;

/** Called after each commit of the travel page (wired in Phase 1). */
export function markPerfCommit(){session.commits++;current?.markCommit();}

type GpuEngine={captureGPUFrameTime?(value:boolean):void;getGPUFrameTimeCounter?():{current:number;count:number}};
type DrawFn=(...args:never[])=>void;

export type PerfRecorderContext={place:string;quality():string;active():boolean};
export type PerfRecorder=ReturnType<typeof attachPerfRecorder>;

export function attachPerfRecorder(scene:Scene,context:PerfRecorderContext){
 const engine=scene.getEngine(),gl=(engine as unknown as {_gl?:WebGL2RenderingContext})._gl;
 const startedAt=performance.now(),frames:FrameSample[]=[],longFrames:LongFrame[]=[],commits:number[]=[];
 let phase:DrawPhase='main',draws:Record<DrawPhase,number>={main:0,shadow:0,probe:0,target:0};
 let frameStart=0,renderStart=0,previous:number|undefined,lastGpuCount=-1,shadowMs=0,shadowStart=0;
 const compiled=engine as unknown as {_compiledEffects?:object};
 const effectCount=()=>compiled._compiledEffects?Object.keys(compiled._compiledEffects).length:0;
 let effectsSeen=effectCount(),texturesSeen=engine.getLoadedTexturesCache().length;
 // Count WebGL draw submissions by the pass that issued them.
 const restoreDraws:(()=>void)[]=[];
 if(gl)for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'] as const){
  const original=gl[name] as unknown as DrawFn;if(typeof original!=='function')continue;
  (gl as unknown as Record<string,DrawFn>)[name]=function(this:unknown,...args:never[]){draws[phase]++;return original.apply(gl,args);};
  restoreDraws.push(()=>{(gl as unknown as Record<string,DrawFn>)[name]=original;});
 }
 const watched=new WeakSet<RenderTargetTexture>(),detachTargets:(()=>void)[]=[];
 const watch=(target:RenderTargetTexture|null|undefined,kind:DrawPhase)=>{
  if(!target||watched.has(target))return;watched.add(target);
  // Cascades notify once per layer; time from the first layer to the last.
  const before=target.onBeforeRenderObservable.add(()=>{phase=kind;if(kind==='shadow'&&!shadowStart)shadowStart=performance.now();}),
   after=target.onAfterRenderObservable.add(()=>{phase='main';if(kind==='shadow'&&shadowStart){shadowMs+=performance.now()-shadowStart;shadowStart=0;}});
  detachTargets.push(()=>{target.onBeforeRenderObservable.remove(before);target.onAfterRenderObservable.remove(after);});
 };
 const scanTargets=()=>{
  for(const light of scene.lights)watch(light.getShadowGenerator?.()?.getShadowMap?.() as RenderTargetTexture|null|undefined,'shadow');
  for(const probe of scene.reflectionProbes??[])watch(probe.cubeTexture,'probe');
  for(const target of scene.customRenderTargets)watch(target,'target');
 };
 const gpu=engine as unknown as GpuEngine;gpu.captureGPUFrameTime?.(true);
 let scans=0;
 const begin=engine.onBeginFrameObservable.add(()=>{frameStart=performance.now();});
 let animationEnd=0,evaluationStart=0;
 const beforeRender=scene.onBeforeAnimationsObservable.add(()=>{
  renderStart=performance.now();animationEnd=evaluationStart=0;phase='main';draws={main:0,shadow:0,probe:0,target:0};shadowMs=0;shadowStart=0;
  if(scans++%30===0)scanTargets();
 });
 // First onBeforeRender observer: animations are done. Active-mesh evaluation
 // starts after every other onBeforeRender observer (crowds, weather, LOD).
 const afterAnimations=scene.onBeforeRenderObservable.add(()=>{animationEnd=performance.now();},undefined,true);
 const beforeEvaluation=scene.onBeforeActiveMeshesEvaluationObservable.add(()=>{if(!evaluationStart)evaluationStart=performance.now();});
 const afterRender=scene.onAfterRenderObservable.add(()=>{
  const now=performance.now();
  if(!context.active()){previous=undefined;return;}
  let gpuMs:number|null=null;const counter=gpu.getGPUFrameTimeCounter?.();
  if(counter&&counter.count!==lastGpuCount){lastGpuCount=counter.count;gpuMs=counter.current/1e6;}
  const effectsNow=effectCount(),texturesNow=engine.getLoadedTexturesCache().length;
  const effects=Math.max(0,effectsNow-effectsSeen),textures=Math.max(0,texturesNow-texturesSeen);effectsSeen=effectsNow;texturesSeen=texturesNow;
  if(previous!==undefined){
   const split=animationEnd&&evaluationStart?{animation:animationEnd-renderStart,updates:evaluationStart-animationEnd,submit:now-evaluationStart,shadow:shadowMs}:{};
   frames.push({t:now,interval:now-previous,logic:Math.max(0,renderStart-frameStart),render:now-renderStart,...split,gpu:gpuMs,draws:{...draws},effects,textures});
   if(frames.length>FRAME_LIMIT)frames.shift();
  }
  previous=now;
 });
 let observer:PerformanceObserver|undefined;
 try{
  observer=new PerformanceObserver(list=>{for(const entry of list.getEntries()){
   const e=entry as PerformanceEntry&{blockingDuration?:number;styleAndLayoutStart?:number;scripts?:{invoker?:string;invokerType?:string;sourceURL?:string;duration:number}[]};
   longFrames.push({start:e.startTime,duration:e.duration,blocking:e.blockingDuration??0,styleAndLayout:e.styleAndLayoutStart?e.startTime+e.duration-e.styleAndLayoutStart:0,
    scripts:(e.scripts??[]).map(s=>({invoker:s.invoker??'',type:s.invokerType??'',source:(s.sourceURL??'').replace(location.origin,'').replace(/\?.*$/,''),duration:s.duration}))});
   if(longFrames.length>LONG_FRAME_LIMIT)longFrames.shift();
  }});
  observer.observe({type:'long-animation-frame',buffered:false});
 }catch{observer=undefined;}

 const between=(from:number,to=Infinity)=>({frames:frames.filter(f=>f.t>=from&&f.t<=to),longFrames:longFrames.filter(f=>f.start>=from&&f.start<=to)});
 /** Frames over 100ms with what was new in the four frames up to them. */
 const stallFrames=(from:number,to:number)=>{
  const rows=[];
  for(let i=0;i<frames.length;i++){
   const f=frames[i];if(f.t<from||f.t>to||f.interval<=100)continue;
   const recent=frames.slice(Math.max(0,i-3),i+1);
   const overlapping=longFrames.filter(l=>l.start<f.t&&l.start+l.duration>f.t-f.interval);
   const scripts=overlapping.flatMap(l=>l.scripts).sort((a,b)=>b.duration-a.duration).slice(0,3).map(s=>`${s.invoker||s.type}${s.source?' '+s.source.split('/').pop():''}:${Math.round(s.duration)}`);
   rows.push({at:Math.round(f.t-from),interval:Math.round(f.interval),logic:Math.round(f.logic*10)/10,render:Math.round(f.render*10)/10,gpu:f.gpu===null?null:Math.round(f.gpu*10)/10,
    longFrame:overlapping.length>0,styleAndLayout:Math.round(overlapping.reduce((n,l)=>n+l.styleAndLayout,0)),scripts,
    newEffects:recent.reduce((n,r)=>n+(r.effects??0),0),newTextures:recent.reduce((n,r)=>n+(r.textures??0),0)});
  }
  return rows.slice(0,12);
 };
 const summary=(from=startedAt,to=Infinity)=>{const part=between(from,to);return {...summarizeFrames(part.frames,part.longFrames),commits:commits.filter(t=>t>=from&&t<=to).length,
  newEffects:part.frames.reduce((n,f)=>n+(f.effects??0),0),newTextures:part.frames.reduce((n,f)=>n+(f.textures??0),0),stallFrames:stallFrames(from,to)};};
 const textureEstimate=()=>{
  let bytes=0,count=0;
  for(const texture of engine.getLoadedTexturesCache()){
   const compressed=!!(texture as {_compression?:string|null})._compression||/\.ktx2($|\?)/.test(texture.url);
   bytes+=(texture.width||0)*(texture.height||0)*(texture.isCube?6:1)*(compressed?1:4)*(texture.generateMipMaps?4/3:1);count++;
  }
  return {count,mb:Math.round(bytes/1048576)};
 };
 const device=()=>({userAgent:navigator.userAgent,cores:navigator.hardwareConcurrency,memoryGb:(navigator as {deviceMemory?:number}).deviceMemory??null,
  dpr:devicePixelRatio,screen:[screen.width,screen.height],viewport:[innerWidth,innerHeight],render:[engine.getRenderWidth(),engine.getRenderHeight()],
  gl:(engine as unknown as {getGlInfo?():{renderer:string}}).getGlInfo?.().renderer??null});
 const memory=()=>({heapMb:(performance as {memory?:{usedJSHeapSize:number}}).memory?Math.round((performance as unknown as {memory:{usedJSHeapSize:number}}).memory.usedJSHeapSize/1048576):null,textures:textureEstimate()});
 const recorder={
  place:context.place,startedAt,
  // A fully covered paused canvas submits no frames. Do not count the time
  // spent in another view as one giant gameplay frame on return.
  suspend(){previous=undefined;},
  markCommit(){commits.push(performance.now());if(commits.length>FRAME_LIMIT)commits.shift();},
  /** Raw intervals since a time, for the reveal window. */
  intervalsSince(from:number,to=Infinity){return frames.filter(f=>f.t>=from&&f.t<=to).map(f=>Math.round(f.interval*10)/10);},
  /** Reveal-window judgement for the presented frames between from and from+ms. */
  reveal(from:number,ms:number){return summarizeReveal(frames.filter(f=>f.t>=from&&f.t<=from+ms).map(f=>f.interval));},
  summary,
  /** Wait and summarize the frames presented during that window. */
  async window(ms:number){const from=performance.now();await new Promise(resolve=>setTimeout(resolve,ms));return summary(from,performance.now());},
  scene(){
   const active=scene.getActiveMeshes();
   return {activeMeshes:active.length,meshes:scene.meshes.length,skeletons:scene.skeletons.length,animatables:scene.animatables.length,
    materials:scene.materials.length,effects:Object.keys((engine as unknown as {_compiledEffects?:object})._compiledEffects??{}).length,lights:scene.lights.length,
    shadows:scene.lights.map(light=>{const g=light.getShadowGenerator?.() as {mapSize?:number;numCascades?:number;getShadowMap():RenderTargetTexture|null}|null;const map=g?.getShadowMap();
     return map?{light:light.name,size:g?.mapSize??0,cascades:g?.numCascades??1,casters:map.renderList?.length??0,refreshRate:map.refreshRate}:null;}).filter(Boolean)};
  },
  export(){return {version:1,place:context.place,quality:context.quality(),flags:perfFlags(),device:device(),memory:memory(),scene:recorder.scene(),
   current:summary(),sessionCommits:session.commits,segments:session.segments,frames:frames.slice(-1800)};},
  dispose(){
   if(current===recorder)current=undefined;
   session.segments.push({place:context.place,quality:context.quality(),startedAt,endedAt:performance.now(),summary:summarizeFrames(frames,longFrames),commits:commits.length});
   if(session.segments.length>SESSION_LIMIT)session.segments.shift();
   observer?.disconnect();engine.onBeginFrameObservable.remove(begin);scene.onBeforeAnimationsObservable.remove(beforeRender);scene.onBeforeRenderObservable.remove(afterAnimations);scene.onBeforeActiveMeshesEvaluationObservable.remove(beforeEvaluation);scene.onAfterRenderObservable.remove(afterRender);
   for(const detach of detachTargets)detach();for(const restore of restoreDraws)restore();
   overlay?.remove();clearInterval(overlayTimer);
  },
 };
 current=recorder;

 // Optional on-screen readout for device sessions: ?perf=1&perfHud
 let overlay:HTMLElement|undefined,overlayTimer:ReturnType<typeof setInterval>|undefined;
 if(new URLSearchParams(location.search).has('perfHud')){
  overlay=document.createElement('div');
  overlay.setAttribute('style','position:fixed;left:8px;bottom:8px;z-index:2147483000;font:11px/1.35 ui-monospace,monospace;color:#fff;background:rgba(0,0,0,.72);padding:6px 8px;border-radius:6px;pointer-events:none;white-space:pre');
  const text=document.createElement('div'),button=document.createElement('button');
  let locale:Locale='en';try{const saved=localStorage.getItem('seoul.locale');if(saved==='ko'||saved==='en'||saved==='es')locale=saved;}catch{/* default */}
  button.textContent=translate(locale,'qa.perf.send');
  button.setAttribute('style','pointer-events:auto;margin-top:4px;font:inherit;padding:4px 8px');
  button.addEventListener('click',()=>{void sendPerfReport(recorder.export()).then(ok=>{button.textContent=translate(locale,ok?'qa.perf.sent':'qa.perf.failed');});});
  overlay.append(text,button);
  // The game runs inside a modal <dialog> (top layer); anything outside it is covered and inert.
  (engine.getRenderingCanvas()?.closest('dialog')??document.body).append(overlay);
  overlayTimer=setInterval(()=>{
   const s=summary(performance.now()-5000);
   text.textContent=`${context.place} ${context.quality()}  ${s.frames}f/5s\np50 ${s.intervalP50??'-'}  p95 ${s.intervalP95??'-'}  >40 ${Math.round(s.slowShare*100)}%  >100 ${s.stalls}\nCPU ${s.logicP50??'-'}+${s.renderP50??'-'} (anim ${s.animationP50??'-'} upd ${s.updatesP50??'-'} draw ${s.submitP50??'-'})  GPU ${s.gpuP50??'-'}\ndraw ${s.draws.main}/${s.draws.shadow}  ui ${s.commits}`;
  },500);
 }
 return recorder;
}

/** Dev server only: tools/qa/perfReportPlugin.ts writes the body under output/perf-device/. */
export async function sendPerfReport(report:unknown):Promise<boolean>{
 try{const response=await fetch('/__perf-report',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(report)});return response.ok;}
 catch{return false;}
}
