import {expect,it,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {EgyptIrrigation} from '../src/travel/egypt/EgyptIrrigation';

it('changes the authored flow mesh visibility only when the irrigation state changes',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const flow=new Mesh('EG Irrigation flow main',scene),wheel=new Mesh('EG Irrigation wheel',scene);
 const irrigation=new EgyptIrrigation(scene,[flow,wheel]);
 const toggle=vi.spyOn(flow,'setEnabled');
 try{
  irrigation.update(0,false);
  expect(flow.isEnabled()).toBe(false);
  irrigation.update(.016,false);
  irrigation.update(.016,true,1);
  expect(flow.isEnabled()).toBe(true);
  irrigation.update(.016,true,2);
  irrigation.update(0,true,2);
  irrigation.update(.016,false);
  expect(flow.isEnabled()).toBe(false);
  expect(toggle.mock.calls).toEqual([[false],[true],[false]]);
  expect(wheel.isEnabled()).toBe(true);
 }finally{irrigation.dispose();scene.dispose();engine.dispose();}
});
