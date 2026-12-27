import {describe,it,expect,vi} from 'vitest';
import type {PointerEvent,MouseEvent} from 'react';
vi.mock('react',()=>({useRef:(current:unknown)=>({current})}));
import {useSecondaryTouchActivation} from '../src/travel/secondaryTouch';

function fixture(){
 const activate=vi.fn(),handlers=useSecondaryTouchActivation(activate);
 const button={disabled:false,getBoundingClientRect:()=>({left:0,right:44,top:0,bottom:44})};
 const pointer=(overrides:Record<string,unknown>={})=>({pointerType:'touch',isPrimary:false,pointerId:2,clientX:22,clientY:22,currentTarget:button,timeStamp:100,preventDefault:vi.fn(),...overrides})as unknown as PointerEvent<HTMLButtonElement>;
 const click=(overrides:Record<string,unknown>={})=>({detail:1,timeStamp:110,nativeEvent:{pointerId:2},preventDefault:vi.fn(),...overrides})as unknown as MouseEvent<HTMLButtonElement>;
 return {activate,handlers,button,pointer,click};
}
describe('secondary touch activation',()=>{
 it('activates at a secondary finger release and consumes its compatibility click',()=>{
  const f=fixture();f.handlers.onPointerDown(f.pointer());f.handlers.onPointerUp(f.pointer());expect(f.activate).toHaveBeenCalledTimes(1);
  f.handlers.onClick(f.click());expect(f.activate).toHaveBeenCalledTimes(1);
 });
 it('does not activate a cancelled gesture, a drag or a release outside the button',()=>{
  for(const kind of ['cancel','drag','outside']){
   const f=fixture();f.handlers.onPointerDown(f.pointer());
   if(kind==='cancel')f.handlers.onPointerCancel(f.pointer());
   if(kind==='drag')f.handlers.onPointerMove(f.pointer({clientX:36}));
   f.handlers.onPointerUp(f.pointer(kind==='outside'?{clientY:50}:{}));expect(f.activate).not.toHaveBeenCalled();
  }
 });
 it('retains primary touch, mouse and keyboard activation through normal clicks',()=>{
  for(const pointerType of ['touch','mouse']){
   const f=fixture();f.handlers.onPointerDown(f.pointer({pointerType,isPrimary:true}));f.handlers.onPointerUp(f.pointer({pointerType,isPrimary:true}));expect(f.activate).not.toHaveBeenCalled();f.handlers.onClick(f.click());expect(f.activate).toHaveBeenCalledTimes(1);
  }
  const f=fixture();f.handlers.onClick(f.click({detail:0}));expect(f.activate).toHaveBeenCalledTimes(1);
 });
 it('retains keyboard and a different pointer immediately after a secondary activation',()=>{
  const f=fixture();f.handlers.onPointerDown(f.pointer());f.handlers.onPointerUp(f.pointer());f.handlers.onClick(f.click({detail:0}));expect(f.activate).toHaveBeenCalledTimes(2);
  f.handlers.onPointerDown(f.pointer());f.handlers.onPointerUp(f.pointer());f.handlers.onClick(f.click({nativeEvent:{pointerId:3}}));expect(f.activate).toHaveBeenCalledTimes(4);
 });
 it('ignores disabled buttons and unrelated pointer releases',()=>{
  const f=fixture();f.button.disabled=true;f.handlers.onPointerDown(f.pointer());f.handlers.onPointerUp(f.pointer());expect(f.activate).not.toHaveBeenCalled();
  f.button.disabled=false;f.handlers.onPointerDown(f.pointer());f.handlers.onPointerUp(f.pointer({pointerId:3}));expect(f.activate).not.toHaveBeenCalled();
 });
});
