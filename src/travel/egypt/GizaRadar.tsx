import {useId,useState} from 'react';
import {useLocale} from '../../i18n';
import type {LifeReadout} from '../../life/LifeScene';
import {gizaRadarLandmarks,gizaSphinxAt,radarPath,radarPoint} from './radarGeometry';
import './radar.css';

export function GizaRadar({readout,target}:{readout:LifeReadout;target?:number[]}){
 const {t,locale}=useLocale(),clip=useId(),[wide,setWide]=useState(false),range=wide?450:140;
 const origin=readout.position,bounds=readout.map?.walkBounds;
 const goal=target?radarPoint(target,origin,range,true):undefined;
 const sphinx=radarPoint(gizaSphinxAt,origin,range,true);
 const outline=bounds?[[bounds.minX,0,bounds.minZ],[bounds.maxX,0,bounds.minZ],[bounds.maxX,0,bounds.maxZ],[bounds.minX,0,bounds.maxZ],[bounds.minX,0,bounds.minZ]]:[];
 const distance=target&&Number.isFinite(readout.distance)?readout.distance:undefined;
 return <aside className="giza-radar" aria-label={t('travel.radar.title')}>
  <svg viewBox="0 0 180 180" role="img" aria-label={t('travel.radar.description')}>
   <defs><clipPath id={clip}><circle cx="90" cy="90" r="79"/></clipPath></defs>
   <circle className="radar-disc" cx="90" cy="90" r="82"/>
   <g clipPath={`url(#${clip})`}>
    <path className="radar-area" d={radarPath(outline,origin,range)}/>
    <path className="radar-grid" d="M10 90H170M90 10V170"/>
    {[26,53,79].map(r=><circle className="radar-grid" key={r} cx="90" cy="90" r={r}/>)}
    {readout.map?.colliders.map((c,i)=>{const p=radarPoint([c.x-c.width/2,0,c.z-c.depth/2],origin,range);return <rect className="radar-building" key={i} x={p.x} y={p.y} width={Math.max(1,c.width*80/range)} height={Math.max(1,c.depth*80/range)}/>;})}
    <path className="radar-route" d={radarPath(readout.route,origin,range)}/>
   </g>
   {gizaRadarLandmarks.map(l=>{const p=radarPoint(l.at,origin,range,true);return <path key={l.id} className={'radar-pyramid'+(p.outside?' is-distant':'')} d={`M${p.x},${p.y-5}l5,9h-10Z`}/>;})}
   <g className="radar-sphinx" transform={`translate(${sphinx.x} ${sphinx.y})`}><title>{t('travel.radar.sphinx')}</title><path d="M-6 3V0Q-3-4 1 0V-4H5V3H7V5H-7V3Z"/></g>
   {goal&&<g className="radar-goal" transform={`translate(${goal.x} ${goal.y})`}><circle r="6"/>{goal.outside?<path d="M0 -4L3 3H-3Z" transform={`rotate(${Math.atan2(target![0]-origin[0],-(target![2]-origin[2]))*180/Math.PI})`}/>:<circle className="radar-goal-core" r="2"/>}</g>}
   <path className="radar-player" d="M90 82L96 97L90 94L84 97Z" transform={`rotate(${readout.yaw*180/Math.PI} 90 90)`}/>
   <text className="radar-north" x="90" y="8" textAnchor="middle">{t('travel.radar.north')}</text>
  </svg>
  <div className="radar-controls"><span>{distance===undefined?t('travel.radar.explore'):t('travel.radar.goal',{distance:new Intl.NumberFormat(locale,{maximumFractionDigits:0}).format(distance)})}</span><button onClick={()=>setWide(v=>!v)} aria-label={t(wide?'travel.radar.zoomIn':'travel.radar.zoomOut')} title={t(wide?'travel.radar.zoomIn':'travel.radar.zoomOut')}>{wide?'+':'−'}</button></div>
 </aside>;
}
