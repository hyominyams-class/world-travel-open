import {describe,it,expect} from 'vitest';
import {resolveHudPresentation,resolveInteractions,hudActionLabel,type HudAction} from '../src/travel/hudPresentation';
import {messages} from '../src/i18n/catalog';

const action=(id:HudAction['id'],enabled=true):HudAction=>({id,label:'travel.acting',enabled});
describe('main-game interaction ownership',()=>{
 it('gives a reachable required activity priority over nearby optional equipment',()=>{
  expect(resolveInteractions({activity:action('activity'),quest:action('quest'),water:action('water'),umbrella:action('umbrella')}).primary?.id).toBe('activity');
  expect(resolveInteractions({activity:action('activity',false),quest:action('quest'),umbrella:action('umbrella')}).primary?.id).toBe('quest');
 });
 it('offers an umbrella on walking stages but never substitutes it for an unfinished held item or home visit',()=>{
  expect(resolveInteractions({quest:action('quest',false),umbrella:action('umbrella')}).primary?.id).toBe('umbrella');
  expect(resolveInteractions({held:action('water',false),umbrella:action('umbrella')}).primary).toBeUndefined();
  expect(resolveInteractions({home:action('homeRest',false),activity:action('activity'),umbrella:action('umbrella')}).primary).toBeUndefined();
 });
 it('lists a primary interaction only once and retains disabled secondary choices',()=>{
  const result=resolveInteractions({water:action('water'),secondary:[action('water'),action('umbrella'),action('waterReturn',false)]});
  expect(result.primary?.id).toBe('water');expect(result.secondary.map(a=>a.id)).toEqual(['umbrella','waterReturn']);
  expect(result.secondary[1].enabled).toBe(false);
 });
});
describe('main-game HUD visibility',()=>{
 const input={ready:true,covered:false,cinematic:false,panel:false,photo:false,dialogue:false,acting:false};
 it('uses the topmost surface while keeping settings distinct from action playback',()=>{
  expect(resolveHudPresentation({...input,acting:true}).mode).toBe('action');
  expect(resolveHudPresentation({...input,acting:true}).settings).toBe(true);
  expect(resolveHudPresentation({...input,acting:true,panel:true}).mode).toBe('panel');
  expect(resolveHudPresentation({...input,acting:true,dialogue:true}).mode).toBe('dialogue');
  expect(resolveHudPresentation({...input,acting:true,dialogue:true,photo:true}).mode).toBe('photo');
  expect(resolveHudPresentation({...input,photo:true,panel:true}).mode).toBe('panel');
  expect(resolveHudPresentation({...input,covered:true,panel:true}).mode).toBe('loading');
  expect(resolveHudPresentation({...input,cinematic:true,panel:true}).settings).toBe(false);
 });
 it('does not expose exploration controls during actions or loading',()=>{
  expect(resolveHudPresentation(input).world).toBe(true);
  expect(resolveHudPresentation({...input,acting:true}).world).toBe(false);
  expect(resolveHudPresentation({...input,ready:false}).world).toBe(false);
 });
 it('uses stable IDs for short labels with translations in every locale',()=>{
  for(const id of ['book','coffee_sit','coffee_drink','dusk','water_pick','water_return','hotDrinkReturn','sg_squall']){
   const key=hudActionLabel(id,'travel.acting');expect(messages[key]).toHaveLength(3);expect(messages[key].every(text=>text.length>0)).toBe(true);
  }
  expect(hudActionLabel('future_action','travel.acting')).toBe('travel.acting');
 });
});
