import {useEffect,useRef,type RefObject} from 'react';

/** Keep the dialog modal until the short exit has finished. Never delay reduced motion. */
export function useWindowExit(ref:RefObject<HTMLElement|null>,onExit:()=>void){
 const pending=useRef<Animation|null>(null);
 useEffect(()=>()=>{pending.current?.cancel();pending.current=null;},[]);
 return ()=>{
  const node=ref.current;
  if(pending.current)return;
  if(!node?.animate||!node.closest('.travel-game')||matchMedia('(prefers-reduced-motion: reduce)').matches){
   onExit();return;
  }
  const animation=node.animate([{opacity:1,translate:'0 0'},{opacity:0,translate:'0 7px'}],
   {duration:120,easing:'ease-in'});
  pending.current=animation;
  node.inert=true;
  const finish=()=>{
   if(pending.current!==animation)return;
   pending.current=null;
   node.inert=false;
   onExit();
  };
  animation.onfinish=finish;
  animation.oncancel=finish;
 };
}
