/** 3-13 (`saveLean`): run `work` in the page's next idle time between frames, or after
 * `timeoutMs` at the latest. Without requestIdleCallback (Safari) it runs in a task right after
 * the next frame. Returns a cancel function. */
export function whenIdle(work:()=>void,timeoutMs=1000):()=>void{
 if(typeof requestIdleCallback==='function'){
  const id=requestIdleCallback(()=>work(),{timeout:timeoutMs});
  return()=>cancelIdleCallback(id);
 }
 let timer:ReturnType<typeof setTimeout>|undefined;
 const frame=requestAnimationFrame(()=>{timer=setTimeout(work,0);});
 return()=>{cancelAnimationFrame(frame);clearTimeout(timer);};
}
