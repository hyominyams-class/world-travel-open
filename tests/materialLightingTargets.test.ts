import {expect,it} from 'vitest';
import {prepareMaterialLightingTargets} from '../src/life/materialLightingTargets';

const materials=(...names:string[])=>names.map(name=>({name}));
const names=(records:{name:string}[])=>records.map(record=>record.name);

it('limits ordinary maps to the materials with shared weather or lighting adjustments',()=>{
 const values=materials('concrete','RW path wetmat','ARCH library room glass','NamsanLeaf model','tree DECIDUOUS','Reading Lamp','Windows mullion','wetmat border');
 const targets=prepareMaterialLightingTargets(values,'rw_kinigi').weather;
 expect(names(targets.map(t=>t.record))).toEqual(names(values.slice(1)));
 expect(targets[0]).toMatchObject({rwandaGround:true,wetmat:true,nightAmbient:false});
 expect(targets[1].architectureGlow).toBe(true);
 expect(targets[2].namsanLeaf).toBe(true);
 expect(targets[3].deciduous).toBe(true);
 expect(targets[4].lampGlow).toBe(true);
 expect(targets[5].windowGlow).toBe(true);
 expect(prepareMaterialLightingTargets(materials('RW stone','brick'),'eg_giza').weather).toHaveLength(0);
});

it('keeps observatory-only materials and respects the baked ambient exclusion',()=>{
 const values=materials('City41','Forest3','Road','WindowGlowCool','NightBaked wall','FacadeBaked Windows','Citywide sign');
 const targets=prepareMaterialLightingTargets(values,'observatory').weather;
 expect(names(targets.map(t=>t.record))).toEqual(['City41','Forest3','Road','WindowGlowCool','FacadeBaked Windows','Citywide sign']);
 expect(targets[0]).toMatchObject({observatoryCity:true,nightAmbient:true,exterior:true});
 expect(targets[1].observatoryForest).toBe(true);
 expect(targets[4]).toMatchObject({windowGlow:true,nightAmbient:false});
 expect(targets[5].observatoryCity).toBe(false);
});

it('preserves overlapping facade and billboard properties and original record order',()=>{
 const values=materials('Tower Billboard 2','H glass dark','Tower Signature blue','Facade ledge','Street upper windows GN warm','ArchitectureBaked glass');
 const targets=prepareMaterialLightingTargets(values,'gangnam');
 expect(targets.gangnamFacades).toEqual([
  {record:values[0],intensity:.8},{record:values[2],intensity:1.1},{record:values[3],intensity:.8},
 ]);
 expect(targets.gangnamBillboards).toEqual([values[0]]);
 expect(targets.gangnamHardware).toEqual([values[1]]);
 expect(targets.gangnamWindows).toEqual([values[4]]);
 expect(targets.weather.map(t=>t.record)).toEqual(values.slice(0,-1));
});
