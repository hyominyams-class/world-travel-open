import { describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { SurfaceWeather, surfaceRainAmount } from '../src/life/surfaceWeather';
import { canWorldInteract, interactionForMesh, interactionLabel } from '../src/life/worldInteraction';
import { newTrip } from '../src/life/state';
import { translate } from '../src/i18n/catalog';

describe('rain on authored surfaces', () => {
  it('keeps facades, indoor-height geometry and shelter paving dry', () => {
    expect(surfaceRainAmount('myeongdong', 5, 3, 12, 0, 1)).toBe(0);
    expect(surfaceRainAmount('myeongdong', 5, 3, 12, 1, 1)).toBe(0);
    expect(surfaceRainAmount('cityhall', -35.5, .22, 35, 1, 1)).toBe(0);
    expect(surfaceRainAmount('cityhall', 38, .22, 82, 1, 1)).toBe(0);
    expect(surfaceRainAmount('cityhall', 30, .22, 60, 1, .35)).toBe(.35);
  });
  it('supports sloping paths and restores dry inputs when rain clears', () => {
    expect(surfaceRainAmount('namsan', 16, 26.77 + 118*.095, 118, .99, .7)).toBe(.7);
    expect(surfaceRainAmount('myeongdong', 0, 0, 12, 1, 0)).toBe(0);
  });
  it('registers shader hooks before constructor fields exist and preserves dry material values', () => {
    const engine=new NullEngine();const scene=new Scene(engine);const mat=new PBRMaterial('ground',scene);
    mat.roughness=.8;
    const plugin=new SurfaceWeather(mat,'cityhall',.32);
    plugin.amount=1;
    expect(plugin.getCustomCode('fragment')?.CUSTOM_FRAGMENT_DEFINITIONS).toContain('-36.90');
    expect(mat.roughness).toBe(.8);
    scene.dispose();engine.dispose();
  });
});

describe('physical interaction eligibility', () => {
  it('ignores background books and rejects stale actions after changing stage', () => {
    const state={...newTrip('summer_shower'),stage:'library_select' as const};
    const action=interactionForMesh('library_Display_book7_book7',state.stage)!;
    expect(action).toEqual({type:'book',book:7});
    expect(canWorldInteract(state,action)).toBe(true);
    expect(canWorldInteract({...state,stage:'library_checkout'},action)).toBe(false);
    expect(interactionForMesh('Shelf volume cover',state.stage)).toBeNull();
    expect(interactionForMesh('Display_book8 cover',state.stage)).toBeNull();
  });
  it('uses the same item IDs for packing and provides three-language labels', () => {
    const action=interactionForMesh('apartment_Pack_umbrella_sage','home_pack')!;
    expect(action).toEqual({type:'pack',item:'umbrella'});
    expect(interactionForMesh('Pack_umbrella_sage','plaza_outbound')).toBeNull();
    for(const locale of ['ko','en','es'] as const)expect(translate(locale,interactionLabel(action))).not.toContain('life.');
  });
});
