import { useEffect, useId, useState, type ComponentPropsWithoutRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { useLocale, type MessageKey } from '../i18n';
import type { HudAction, HudActionId } from './hudPresentation';
import { useSecondaryTouchActivation } from './secondaryTouch';

function ActionButton({activate,...props}:Omit<ComponentPropsWithoutRef<'button'>,'onClick'>&{activate():void}) {
 const touch=useSecondaryTouchActivation(activate);
 return <button type="button" {...props} {...touch}/>;
}

export function TravelInteractionHud({primary,quickChoices=[],secondary,keyboard,onAction,action,progress,onCancel,onSkip,cancelLabel='travel.cancel',hint,children}:{
 primary?:HudAction; quickChoices?:HudAction[]; secondary:HudAction[]; keyboard:boolean; onAction(id:HudActionId):void;
 action?:MessageKey; progress:number; onCancel():void; onSkip?:()=>void; cancelLabel?:MessageKey;
 hint?:MessageKey; children?:React.ReactNode;
}) {
 const {t}=useLocale(),menuId=useId();const [open,setOpen]=useState(false);
 useEffect(()=>setOpen(false),[primary?.id,action]);
 if(action)return <div className="travel-action-dock travel-action-strip" data-testid="action-hud">
  <div className="travel-action-status"><span role="status">{t(action)}</span>
   <div className="travel-action-progress" role="progressbar" aria-label={t(action)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress*100)}><span style={{width:Math.max(0,Math.min(1,progress))*100+'%'}}/></div>
  </div><div className="travel-action-strip-buttons">{onSkip&&<ActionButton className="travel-primary travel-finish-view" activate={onSkip}>{t('travel.skipView')}</ActionButton>}<ActionButton activate={onCancel}>{t(cancelLabel)}</ActionButton></div>
 </div>;
 const visibleChoices=quickChoices.filter((item,index)=>item.enabled&&item.id!==primary?.id&&quickChoices.findIndex(other=>other.id===item.id)===index);
 const otherActions=secondary.filter((item,index)=>item.id!==primary?.id&&!visibleChoices.some(choice=>choice.id===item.id)&&secondary.findIndex(other=>other.id===item.id)===index);
 if(!primary&&!visibleChoices.length&&!otherActions.length&&!hint&&!children)return null;
 return <div className="travel-action-dock" data-testid="interaction-hud">
  {primary&&<ActionButton className="travel-primary travel-interact" data-hud-action={primary.id} activate={()=>onAction(primary.id)}>{keyboard&&<kbd aria-hidden="true">E</kbd>}<span>{t(primary.label)}</span></ActionButton>}
  {visibleChoices.length>0&&<div className="travel-quick-actions" role="group" aria-label={t('travel.hud.secondary')}>{visibleChoices.map((item,index)=>{
   const shortcut=['F','G','H'][index];
   return <ActionButton className="travel-quick-choice" data-hud-action={item.id} data-shortcut={keyboard?shortcut?.toLowerCase():undefined} key={item.id} activate={()=>onAction(item.id)}>{keyboard&&shortcut&&<kbd aria-hidden="true">{shortcut}</kbd>}{t(item.label)}</ActionButton>;
  })}</div>}
  {otherActions.length>0&&<div className="travel-secondary"><ActionButton aria-expanded={open} aria-controls={open?menuId:undefined} activate={()=>setOpen(value=>!value)}>{t('travel.hud.secondary')}<ChevronDown size={16} aria-hidden="true"/></ActionButton>
   {open&&<div className="travel-secondary-actions" id={menuId}>{otherActions.map(item=><ActionButton key={item.id} disabled={!item.enabled} activate={()=>{setOpen(false);onAction(item.id);}}>{t(item.label)}</ActionButton>)}</div>}
  </div>}
  {hint&&<small role="status">{t(hint)}</small>}{children}
 </div>;
}

/** 1-3 (`hudWarm`): rendered only while the loading screen covers play. Laying out the
 * dock's text styles once makes the browser prepare those font weights during loading;
 * otherwise the first action prompt costs a long layout in the middle of a walk. */
export function HudTextWarm() {
 const {t}=useLocale();const label=t('travel.hud.secondary');
 return <div className="travel-action-dock travel-text-warm" aria-hidden="true" inert>
  <button type="button" tabIndex={-1} className="travel-primary travel-interact"><kbd>E</kbd><span>{label}</span></button>
  <div className="travel-quick-actions"><button type="button" tabIndex={-1} className="travel-quick-choice"><kbd>F</kbd>{label}</button></div>
  <button type="button" tabIndex={-1}>{label}</button><small>{label}</small>
 </div>;
}
