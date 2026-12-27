import {useEffect,useRef,useState} from 'react';
import {useLocale} from '../i18n';
import type {Scene} from '@babylonjs/core/scene';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {interiorSurface} from './interiorSurface';
import {FramePacer} from '../life/framePacing';
import {clinicSource} from './clinicAsset';
import {TravelGuideDialogue} from './TravelGuideDialogue';
import {yuna,yunaLooks} from './YunaPortrait';
import './clinic.css';

const recovery={intro:['travel.hill.wake','travel.hill.air','travel.hill.rest']} as const;
const expressions=[yuna.warm,yuna.explain,yuna.warm] as const;

export function ClinicRoom({onReturn,reduced,createScene}:{onReturn:()=>void;reduced:boolean;createScene?:()=>Scene}){
 const {t}=useLocale();
 const dialog=useRef<HTMLDialogElement>(null),shade=useRef<HTMLDivElement>(null);
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false);
 const [awake,setAwake]=useState(false);
 const move=useRef((x:number,y:number)=>{});
 const drag=useRef<{x:number;y:number;id:number}|null>(null);
 useEffect(()=>{
   const node=dialog.current!;
   node.showModal();
   const timer=setTimeout(()=>setAwake(true),reduced?250:600);
   return ()=>{clearTimeout(timer);node.close();};
 },[reduced]);
 useEffect(()=>{
   const element=shade.current!;
   let dead=false,timedOut=false,queued=0,scene:Scene|undefined,resize:ResizeObserver|undefined;
   const load=async()=>{
     if(!createScene)throw Error('The room cannot attach to the current view');
     const world=createScene();scene=world;
     const device=world.getEngine();
     const camera=new FreeCamera('Recovery bed',new Vector3(-.48,1.355,1.27),world);
     camera.minZ=.04;camera.maxZ=75;
     let yaw=.03,pitch=-.043;
     const draw=()=>{
       if(dead||timedOut)return;
       camera.setTarget(camera.position.add(new Vector3(Math.sin(yaw),Math.tan(pitch),-Math.cos(yaw))));
       world.render();
     };
     const source=await clinicSource();
     if(dead||timedOut)return;
     const model=await LoadAssetContainerAsync(source,world,{pluginExtension:'.glb'});
     if(dead||timedOut){model.dispose();return;}
     const mat=interiorSurface(world);
     for(const m of model.meshes)if(m.getTotalVertices()){m.hasVertexAlpha=false;m.material=mat;}
     model.addAllToScene();
     // A readiness poll in Babylon can sleep for 100 ms. Check only while
     // the first program is compiling, before the blackout fades away.
     const pace=new FramePacer();
     const paint=(time:number)=>{
       queued=0;
       if(dead||timedOut)return;
       if(!pace.accept(time,30)){queued=requestAnimationFrame(paint);return;}
       draw();
     };
     const invalidate=()=>{
       if(!queued&&!dead)queued=requestAnimationFrame(paint);
     };
     move.current=(dx,dy)=>{
       yaw=Math.max(-.56,Math.min(.68,yaw+dx));
       pitch=Math.max(-.52,Math.min(.36,pitch+dy));invalidate();
     };
     const fit=()=>{
       camera.fov=Math.max(.82,Math.min(1.34,2*Math.atan(.91/device.getAspectRatio(camera))));
     };
     fit();
     const prepare=()=>{
       queued=0;
       if(dead||timedOut)return;
       world.incrementRenderId();
       if(!world.isReady()){queued=requestAnimationFrame(prepare);return;}
       draw();setReady(true);setFailed(false);clearTimeout(timeout);
       resize=new ResizeObserver(()=>{fit();invalidate();});
       resize.observe(element);
     };
     prepare();
   };
   // Even a stalled request must not trap a touch player in a black frame.
   const timeout=setTimeout(()=>{
     if(!dead){timedOut=true;cancelAnimationFrame(queued);queued=0;move.current=()=>{};setFailed(true);}
   },9000);
   load().catch(()=>{clearTimeout(timeout);if(!dead)setFailed(true);});
   return ()=>{dead=true;cancelAnimationFrame(queued);clearTimeout(timeout);resize?.disconnect();scene?.dispose();};
 },[createScene]);
 const visible=awake&&(ready||failed);
 const [speaking,setSpeaking]=useState(false);
 useEffect(()=>{
  if(!visible)return;
  const timer=setTimeout(()=>setSpeaking(true),reduced?0:700);
  return ()=>clearTimeout(timer);
 },[visible,reduced]);
 return <dialog className="kinigi-clinic" data-reduced={reduced} ref={dialog} aria-label={t('travel.hill.room')} onCancel={e=>{e.preventDefault();onReturn();}}
   onKeyDown={e=>{
    const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),dy=Number(e.key==='ArrowUp')-Number(e.key==='ArrowDown');
    if(dx||dy){e.preventDefault();move.current(dx*.075,dy*.06);}
    e.stopPropagation();
   }}>
   <div role="img" ref={shade} aria-label={t('travel.hill.look')} className={ready&&awake?'clinic-shade awake':'clinic-shade'}
     onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};}}
     onPointerMove={e=>{const d=drag.current;if(!d||d.id!==e.pointerId)return;
       move.current((d.x-e.clientX)*.004,(e.clientY-d.y)*.004);d.x=e.clientX;d.y=e.clientY;}}
     onLostPointerCapture={()=>{drag.current=null;}}/>
   {visible&&<header><strong>{t('travel.hill.room')}</strong><span>{t(failed?'travel.hill.unavailable':'travel.hill.look')}</span></header>}
   {speaking&&<div className="clinic-story">
     <TravelGuideDialogue look={yunaLooks.rw_kinigi} conversation={recovery} embedded height={2200} pose={yuna.warm} poses={expressions}
       finishLabel="travel.hill.back" onClose={onReturn}/>
   </div>}
 </dialog>;
}
