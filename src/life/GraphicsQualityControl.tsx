import { useId } from 'react';
import { useLocale } from '../i18n';
import { GRAPHICS_QUALITIES, type GraphicsQuality } from './graphicsQuality';

/** The two tiers (Performance / Quality) shared by every graphics setting. */
export function GraphicsQualityOptions(){
  const {t}=useLocale();
  return <>{GRAPHICS_QUALITIES.map(value=><option key={value} value={value}>{t(`graphics.${value}`)}</option>)}</>;
}

/** What the selected tier keeps; linked to the select with aria-describedby. */
export function GraphicsQualityHint({value,id,className}:{value:GraphicsQuality;id:string;className?:string}){
  const {t}=useLocale();
  return <small id={id} className={className}>{t(`graphics.${value}.hint`)}</small>;
}

export function GraphicsQualityControl({value,onChange}:{value:GraphicsQuality;onChange(value:GraphicsQuality):void}){
  const {t}=useLocale(),hint=useId();
  return <label className="life-field graphics-quality"><span>{t('graphics.quality')}</span>
    <select value={value} aria-describedby={hint} onChange={e=>onChange(e.target.value as GraphicsQuality)}><GraphicsQualityOptions/></select>
    <GraphicsQualityHint value={value} id={hint}/>
  </label>;
}
