import {useRef,type MouseEvent,type PointerEvent} from 'react';

/** Browsers do not synthesize a click for a non-primary touch pointer. */
export function useSecondaryTouchActivation(activate:()=>void){
 const gesture=useRef<{id:number;x:number;y:number}|null>(null);
 const consumed=useRef<{id:number;time:number}|null>(null);
 return {
  onPointerDown(event:PointerEvent<HTMLButtonElement>){
   if(event.pointerType==='touch'&&!event.isPrimary&&!event.currentTarget.disabled)gesture.current={id:event.pointerId,x:event.clientX,y:event.clientY};
  },
  onPointerMove(event:PointerEvent<HTMLButtonElement>){
   const start=gesture.current;if(start?.id===event.pointerId&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>12)gesture.current=null;
  },
  onPointerCancel(event:PointerEvent<HTMLButtonElement>){if(gesture.current?.id===event.pointerId)gesture.current=null;},
  onPointerUp(event:PointerEvent<HTMLButtonElement>){
   const start=gesture.current;if(start?.id!==event.pointerId)return;gesture.current=null;
   const button=event.currentTarget,box=button.getBoundingClientRect();
   if(button.disabled||event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)return;
   event.preventDefault();consumed.current={id:event.pointerId,time:event.timeStamp};activate();
  },
  onClick(event:MouseEvent<HTMLButtonElement>){
   const prior=consumed.current,native=event.nativeEvent as globalThis.PointerEvent;
   // Preserve keyboard clicks and a different primary pointer. Some browsers
   // still deliver a compatibility MouseEvent after the handled pointer-up.
   if(prior&&event.detail>0&&event.timeStamp-prior.time<800&&(native.pointerId===prior.id||native.pointerId===undefined)){
    consumed.current=null;event.preventDefault();return;
   }
   consumed.current=null;activate();
  },
 };
}
