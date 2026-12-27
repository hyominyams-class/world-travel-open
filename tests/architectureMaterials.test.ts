import {expect,it} from 'vitest';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {applyArchitectureNight,architectureLod,type ArchitectureMaterialBinding} from '../src/life/ArchitectureMaterials';
it('keeps facade colour independent of occupancy emission and clamps time',()=>{
 const wall:any={emissiveColor:new Color3(1,1,1),albedoColor:new Color3(.4,.3,.2)},room:any={emissiveColor:Color3.Black()};
 const bindings:ArchitectureMaterialBinding[]=[{material:wall,role:'wall',buildingId:'a',emission:new Color3(1,1,1),nightScale:1},{material:room,role:'farInterior',buildingId:'a',emission:new Color3(.8,.6,.4),nightScale:.7}];
 applyArchitectureNight(bindings,2);expect(wall.emissiveColor.equals(Color3.Black())).toBe(true);expect(room.emissiveColor.r).toBeCloseTo(.56);expect(wall.albedoColor.r).toBe(.4);
 applyArchitectureNight(bindings,-1);expect(room.emissiveColor.equals(Color3.Black())).toBe(true);
});
it('has three persistent levels with hysteresis at both transitions',()=>{
 expect(architectureLod(26,0,[25,140])).toBe(0);expect(architectureLod(27.1,0,[25,140])).toBe(1);
 expect(architectureLod(24,1,[25,140])).toBe(1);expect(architectureLod(22.9,1,[25,140])).toBe(0);
 expect(architectureLod(141,1,[25,140])).toBe(1);expect(architectureLod(142.1,1,[25,140])).toBe(2);
 expect(architectureLod(139,2,[25,140])).toBe(2);expect(architectureLod(137.9,2,[25,140])).toBe(1);expect(architectureLod(1000,2,[25,140])).toBe(2);
});
