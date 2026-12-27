import {useLayoutEffect,useState,useSyncExternalStore} from 'react';
import type {createWaypointFeed} from './readoutGate';
import { ArrowDown, Navigation, MapPin } from 'lucide-react';
import { useLocale } from '../i18n';
import type { MessageKey } from '../i18n';
import type { LifeReadout } from '../life/LifeScene';
import { perfFlag } from '../life/perfFlags';
import { numberFormat } from '../i18n/formatCache';

/** 3-13 (`hudLean`): the waypoint re-renders with every scene report while walking. Its formatter
 * is reused per locale and its icons are fixed elements, so React keeps them as they are. */
const icons={pin:<MapPin size={17}/>,down:<ArrowDown className="travel-waypoint-arrow" size={26}/>,
 left:<Navigation className="travel-waypoint-arrow" size={22} style={{transform:'rotate(-135deg)'}}/>,
 right:<Navigation className="travel-waypoint-arrow" size={22} style={{transform:'rotate(45deg)'}}/>};

/** Short place labels; progress and interaction IDs remain unchanged. */
export function waypointKey(id: string, fallback: MessageKey): MessageKey {
 const groups: [string[], string][] = [
  [['book'], 'book'], [['book_table','depart'], 'table'],
  [['order','coffee_pay','umbrella_counter','umbrella_pay'], 'counter'],
  [['coffee_pick'], 'pickup'], [['coffee_table','coffee_sit','coffee_drink','coffee_down','coffee_stand','coffee_collect'], 'seat'],
  [['coffee_return'], 'return'], [['cafe_door'], 'cafe'],
  [['cafe_exit','shop_exit'], 'exit'], [['shop_door'], 'shop'],
  [['umbrella_pick','umbrella_collect'], 'umbrella'],
  [['tower_door'], 'tower'], [['view','dusk'], 'view'],
  [['snack_order','snack_pay','snack_pick','hotDrink'], 'truck'],
  [['crossing_wait','crossing'], 'crossing'], [['heat_walk','tutorial'], 'walk'],
 ];
 const group=groups.find(([ids])=>ids.includes(id));
 return group ? ('travel.marker.'+group[1]) as MessageKey : fallback;
}
/** Desktop: the marker hangs above its point, so near the left edge it would cover the objective
 * panel and its stamina meter. Returns the lowest top fraction that keeps it below the panel. */
function useObjectiveBounds(){
 const [bounds,setBounds]=useState({right:0,bottom:0});
 useLayoutEffect(()=>{
  const panel=document.querySelector('.travel-game .travel-objective');
  if(!panel)return;
  const measure=()=>{
   const {right,bottom}=panel.getBoundingClientRect();
   setBounds(old=>old.right===right&&old.bottom===bottom?old:{right,bottom});
  };
  measure();
  const observer=new ResizeObserver(measure);
  observer.observe(panel);
  window.addEventListener('resize',measure);
  return ()=>{observer.disconnect();window.removeEventListener('resize',measure);};
 },[]);
 return bounds;
}
const noSubscription=()=>()=>{};
const emptySnapshot=()=>undefined;
/** Marker height (label, arrow, gaps) plus a gap under the panel, as a fraction of the viewport. */
export const waypointTopBelow=(panelBottom:number,viewportHeight:number)=>Math.min(.72,(panelBottom+12+84)/viewportHeight);
export function TravelWaypoint({id,label,readout:initial,onFocus,feed}:{feed?:ReturnType<typeof createWaypointFeed>;id:string;label:MessageKey;readout:LifeReadout;onFocus():void}) {
 const live=useSyncExternalStore(feed?.subscribe??noSubscription,feed?.snapshot??emptySnapshot,emptySnapshot);
 const readout=live??initial;
 const panel=useObjectiveBounds();
 const {t,locale}=useLocale();const anchor=readout.destinationAnchor;
 if(!anchor||anchor.id!==id||readout.near)return null;
 const narrow=window.innerWidth<=500,short=window.innerHeight<=550,mobile=window.innerWidth<=650||short;
 const outside=!anchor.front||anchor.x<.17||anchor.x>.83||anchor.y<.25||anchor.y>.64;
 const x=mobile?(short?.6:.68):Math.max(narrow?.34:.2,Math.min(narrow?.66:.8,outside?(anchor.front?anchor.x:anchor.x<.5?.2:.8):anchor.x));
 const minY=short?.56:narrow?Math.max(.31,280/window.innerHeight):.3;
 const free=mobile||!panel.right||x*window.innerWidth-50>panel.right+8?0:waypointTopBelow(panel.bottom,window.innerHeight);
 const y=mobile?(short?.64:.58):Math.max(minY,free,Math.min(short?.64:.6,outside?(anchor.front?anchor.y:.46):anchor.y));
 const lean=perfFlag('hudLean');
 const distance=(lean?numberFormat(locale,0):new Intl.NumberFormat(locale,{maximumFractionDigits:0})).format(readout.distance);
 return <button className={'travel-waypoint'+(mobile?' is-near-player':'')+(outside?' is-offscreen':'')+(readout.near?' is-near':'')} style={{left:x*100+'%',top:y*100+'%'}} onClick={onFocus} aria-label={t(mobile?'travel.marker.distance':'travel.marker.focus',{place:t(waypointKey(id,label)),distance})}>
  <span className="travel-waypoint-label">{lean?icons.pin:<MapPin size={17}/>}<small>{distance} m</small></span>
  {lean?(outside?(anchor.x<.5?icons.left:icons.right):icons.down):outside?<Navigation className="travel-waypoint-arrow" size={22} style={{transform:`rotate(${anchor.x<.5?-135:45}deg)`}}/>:<ArrowDown className="travel-waypoint-arrow" size={26}/>}
 </button>;
}
