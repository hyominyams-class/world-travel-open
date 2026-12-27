/** Authored game stamina, not a clinical temperature or health simulation. */
export type RecoveryKind='snack'|'hotDrink'|null;
export interface Vitality {
 stamina:number;
 heatExposure:number;
 coldExposure:number;
 recoveryKind:RecoveryKind;
 recoveryRemaining:number;
 runLocked:boolean;
 low:boolean;
}
export interface VitalityEnvironment {
 summer:boolean;
 winter:boolean;
 indoors:boolean;
 shade:boolean;
 fire:boolean;
 resting?:boolean;
 stationary:boolean;
 running:boolean;
 coat:boolean;
  gloves:boolean;
  sunProtection?:number;
  shadeRecoveryProfile?:'arid';
  climateDrainPerSecond?:number;
  climateCause?:'cold'|'heat';
}
export const vitalityConfig={
 sunDrain:.32,coldDrain:.8,runDrain:.96,
 shadeRecovery:.5,shadeWalkRecovery:.25,fireRecovery:1,indoorRecovery:1.25,
 aridShadeRecovery:2.5,aridShadeWalkRecovery:.75,
 snackRecovery:25,snackSeconds:8,hotDrinkRecovery:40,hotDrinkSeconds:6,
 lowEnter:30,lowExit:35,runEnter:10,runUnlock:15,minSpeed:.72,
 // Share of climate drain that clothing removes; the action notice quotes the same figures.
 coatColdCut:.30,glovesColdCut:.15,sunOutfitCut:.42,egyptWaterGain:15,
} as const;
export const clamp=(n:number,lo=0,hi=100)=>Math.max(lo,Math.min(hi,n));
export const freshVitality=():Vitality=>({stamina:100,heatExposure:0,coldExposure:0,recoveryKind:null,recoveryRemaining:0,runLocked:false,low:false});
export function vitalitySpeed(v:Vitality){return v.stamina>=vitalityConfig.lowEnter?1:vitalityConfig.minSpeed+(1-vitalityConfig.minSpeed)*v.stamina/vitalityConfig.lowEnter;}
export function vitalityEffectStrength(v:Vitality){return v.low?clamp((vitalityConfig.lowEnter-v.stamina)/vitalityConfig.lowEnter):0;}
export function vitalityRunLocked(v:Vitality){return v.stamina<vitalityConfig.runEnter||v.runLocked&&v.stamina<vitalityConfig.runUnlock;}
export function staminaNotice(v:Vitality,seoulSun:boolean):'heat'|'locked'|null{return vitalityRunLocked(v)?'locked':seoulSun&&v.heatExposure>=8?'heat':null;}
export function vitalityCause(v:Vitality):'heat'|'cold'|'tired'{return v.coldExposure>v.heatExposure+.5?'cold':v.heatExposure>v.coldExposure+.5?'heat':'tired';}
export function winterRest(position:readonly number[]){return Math.hypot(position[0]+48,position[2]+14.5)<2.1;}
export function startRecovery(v:Vitality,kind:Exclude<RecoveryKind,null>):Vitality{
 const amount=kind==='snack'?vitalityConfig.snackRecovery:vitalityConfig.hotDrinkRecovery;
 return {...v,recoveryKind:kind,recoveryRemaining:Math.max(v.recoveryRemaining,amount)};
}
export function completeHomeRest(v:Vitality):Vitality{return {...v,stamina:100,heatExposure:0,coldExposure:0,recoveryKind:null,recoveryRemaining:0,runLocked:false,low:false};}
export function updateVitality(v:Vitality,seconds:number,env:VitalityEnvironment):Vitality{
 if(!Number.isFinite(seconds)||seconds<=0)return v;
 const dt=Math.min(1,seconds),boostRate=v.recoveryKind==='snack'?vitalityConfig.snackRecovery/vitalityConfig.snackSeconds:v.recoveryKind==='hotDrink'?vitalityConfig.hotDrinkRecovery/vitalityConfig.hotDrinkSeconds:0;
 const boost=Math.min(v.recoveryRemaining,boostRate*dt);
 let drain=env.running?vitalityConfig.runDrain:0,recovery=0;
 if(env.climateDrainPerSecond!==undefined)drain+=Number.isFinite(env.climateDrainPerSecond)?clamp(env.climateDrainPerSecond,0,1):0;
 else if(env.winter&&!env.indoors&&!env.fire)drain+=vitalityConfig.coldDrain*(env.coat?1-vitalityConfig.coatColdCut:1)*(env.gloves?1-vitalityConfig.glovesColdCut:1);
  else if(env.summer&&!env.shade&&!env.indoors)drain+=vitalityConfig.sunDrain*(1-clamp(env.sunProtection??0,0,.85));
 if(env.stationary){if(env.indoors)recovery=vitalityConfig.indoorRecovery;else if(env.fire)recovery=vitalityConfig.fireRecovery;else if(env.shade)recovery=vitalityConfig.shadeRecovery;}
 else if(env.shade&&!env.running)recovery=vitalityConfig.shadeWalkRecovery;
 // The Egypt lesson makes shade relief perceptible; these are authored game rates.
 if(env.shadeRecoveryProfile==='arid'&&env.shade&&!env.running&&!env.winter)
  recovery=Math.max(recovery,env.stationary?vitalityConfig.aridShadeRecovery:vitalityConfig.aridShadeWalkRecovery);
 if(boost>0)recovery=Math.max(recovery,boost/dt);
 if(env.resting&&!env.running)recovery=Math.max(recovery,1.5);
 const stamina=clamp(v.stamina+(recovery-drain)*dt),heatTarget=env.climateDrainPerSecond!==undefined?(env.climateCause==='heat'&&env.climateDrainPerSecond>0?100:0):env.summer&&!env.shade&&!env.indoors?100:0,coldTarget=env.climateDrainPerSecond!==undefined?(env.climateCause==='cold'&&env.climateDrainPerSecond>0?100:0):env.winter&&!env.indoors&&!env.fire?100:0;
 const approach=(current:number,target:number,rate:number)=>clamp(current+Math.sign(target-current)*Math.min(Math.abs(target-current),rate*dt));
 const heatExposure=approach(v.heatExposure,heatTarget,heatTarget?1.4:2.2),coldExposure=approach(v.coldExposure,coldTarget,coldTarget?1.5:2.4);
 const low=v.low?stamina<vitalityConfig.lowExit:stamina<=vitalityConfig.lowEnter;
 const runLocked=vitalityRunLocked({...v,stamina});
 const recoveryRemaining=Math.max(0,v.recoveryRemaining-boost);
 return {stamina,heatExposure,coldExposure,recoveryKind:recoveryRemaining>0?v.recoveryKind:null,recoveryRemaining,runLocked,low};
}
export type SensoryLevel='full'|'reduced'|'off';
/** Keep the heat cause visible even when low stamina prevents running. */
export function vitalitySensoryPlan(v:Vitality,level:SensoryLevel){
 const strength=vitalityEffectStrength(v),scale=level==='off'?0:level==='reduced'?.25:1;
 const cause=vitalityCause(v),heat=cause==='heat'?strength*clamp(v.heatExposure/45,0,1)*scale:0;
 return {blur:strength*scale*(cause==='heat'?.28:1),heat,cause,intensity:v.low?Math.max(.35,strength):0,exhausted:vitalityRunLocked(v)};
}
export function loadSensory(storage:Pick<Storage,'getItem'>|null):SensoryLevel{try{const v=storage?.getItem('travel.sensory.v1');if(v==='full'||v==='reduced'||v==='off')return v;}catch{/* optional preference */}return typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches?'reduced':'full';}

/** Body pose remains faintly tired until low-state recovery (35), without threshold flicker. */
export function vitalityPoseStrength(v:Vitality,sensory:SensoryLevel='full'){
 return !v.low||sensory==='off'?0:Math.max(.12,vitalityEffectStrength(v))*(sensory==='reduced'?.25:1);
}
