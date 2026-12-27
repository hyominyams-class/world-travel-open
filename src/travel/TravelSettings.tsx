import { useEffect, useId, useState } from 'react';
import { BookOpen, Compass, Home, Maximize, Minimize, Volume2 } from 'lucide-react';
import { LanguageSwitcher, useLocale } from '../i18n';
import type { GraphicsQuality } from '../life/graphicsQuality';
import { GraphicsQualityHint, GraphicsQualityOptions } from '../life/GraphicsQualityControl';
import type { PlayerAvatarId } from '../life/playerAvatar';
import type { SensoryLevel } from './comfort';
import { audioMixChannels, type AudioMix } from '../life/audioMix';
import { enterGameFullscreen, exitGameFullscreen, isGameFullscreen, supportsGameFullscreen } from '../game/fullscreen';

export function TravelSettings({quality,onQuality,sensory,onSensory,avatar,onAvatar,muted,onMute,mix,onMix,onPanel,showHome,homeAllowed,onHome,onTitle,leavingDisabled}:{
 quality:GraphicsQuality;onQuality(value:GraphicsQuality):void;sensory:SensoryLevel;onSensory(value:SensoryLevel):void;
 avatar:PlayerAvatarId;onAvatar(value:PlayerAvatarId):void;muted:boolean;onMute(value:boolean):void;mix:AudioMix;onMix(value:AudioMix):void;
 onPanel(value:'fieldGuide'|'records'|'tutorialHelp'|'credits'):void;showHome:boolean;homeAllowed:boolean;onHome():void;onTitle():void;leavingDisabled:boolean;
}) {
 const {t}=useLocale(),qualityHint=useId();const [fullscreen,setFullscreen]=useState(isGameFullscreen());
 useEffect(()=>{const update=()=>setFullscreen(isGameFullscreen());document.addEventListener('fullscreenchange',update);document.addEventListener('webkitfullscreenchange',update);return()=>{document.removeEventListener('fullscreenchange',update);document.removeEventListener('webkitfullscreenchange',update);};},[]);
 return <div className="travel-settings-content">
  <div className="travel-setting-row"><span>{t('travel.hud.language')}</span><LanguageSwitcher/></div>
  <label className="travel-setting-row"><span>{t('graphics.quality')}</span><select value={quality} aria-describedby={qualityHint} onChange={event=>onQuality(event.target.value as GraphicsQuality)}><GraphicsQualityOptions/></select></label>
  <GraphicsQualityHint value={quality} id={qualityHint} className="travel-setting-hint"/>
  <label className="travel-setting-row"><span>{t('travel.sensory')}</span><select value={sensory} onChange={event=>onSensory(event.target.value as SensoryLevel)}>{(['full','reduced','off'] as const).map(value=><option key={value} value={value}>{t(`travel.sensory.${value}`)}</option>)}</select></label>
  <div className="travel-setting-row"><span><Volume2 size={17}/>{t('travel.hud.sound')}</span><button className="travel-switch" role="switch" aria-checked={!muted} aria-label={t(muted?'life.sound.on':'life.sound.off')} onClick={()=>onMute(!muted)}><span aria-hidden="true"/></button></div>
  {audioMixChannels.map(channel=>{const label=t(`travel.audio.${channel}`),value=Math.round(mix[channel]*100);return <label key={channel} className="travel-setting-row travel-volume-row"><span>{label}</span><input type="range" min={0} max={100} step={5} value={value} disabled={muted} aria-valuetext={t('travel.audio.volume',{label,value})} onChange={event=>onMix({...mix,[channel]:Number(event.target.value)/100})}/><output aria-hidden="true">{value}%</output></label>;})}
  {supportsGameFullscreen()&&<div className="travel-setting-row"><span>{t('travel.hud.fullscreen')}</span><button className="travel-fullscreen" onClick={()=>void (fullscreen?exitGameFullscreen():enterGameFullscreen())}>{fullscreen?<Minimize size={17}/>:<Maximize size={17}/>}<span>{t(fullscreen?'travel.hud.fullscreen.exit':'travel.hud.fullscreen.enter')}</span></button></div>}
  <nav className="travel-settings-shortcuts"><button onClick={()=>onPanel('fieldGuide')}><Compass size={19}/>{t('travel.field.title')}</button><button onClick={()=>onPanel('records')}><BookOpen size={19}/>{t('travel.records')}</button><button onClick={()=>onPanel('tutorialHelp')}>{t('travel.tutorial.replay')}</button>{showHome&&<button disabled={!homeAllowed||leavingDisabled} onClick={onHome}><Home size={19}/>{t('travel.home.visit')}</button>}</nav>
  {showHome&&!homeAllowed&&<small>{t('travel.home.unavailable')}</small>}
  <div className="travel-settings-links"><button onClick={()=>onPanel('credits')}>{t('travel.credits')}</button><button disabled={leavingDisabled} onClick={onTitle}>{t('travel.home')}</button></div>
 </div>;
}
