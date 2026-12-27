import {describe,it,expect,vi,afterEach,beforeEach} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {BackgroundResidents} from '../src/life/BackgroundResidents';
import {ResidentWalkQuery} from '../src/life/ResidentWalkQuery';
let validPlayerPoint:ReturnType<typeof vi.spyOn>;
beforeEach(()=>{validPlayerPoint=vi.spyOn(ResidentWalkQuery.prototype,'valid').mockReturnValue(true);});
function fixture(){
 const engine=new NullEngine(),scene=new Scene(engine),root=new TransformNode('resident',scene);
 const world={floorY:0,walkBounds:{minX:-20,maxX:20,minZ:-20,maxZ:20},colliders:[],collisionPolygons:[]};
 const shadow={addShadowCaster(){},removeShadowCaster(){}};
 const residents=Reflect.construct(BackgroundResidents,[world,'gangnam','high',shadow,'winter']) as BackgroundResidents;
 const person={spec:{id:'still',at:[0,0],yaw:0,behavior:'look'},root,entries:{dispose(){}},nodes:new Map(),meshes:[],route:[],lengths:[],distance:0,phase:0,age:0,visible:true,casting:false,offset:{x:0,z:0},sidestepping:false,rainHeld:false,activity:'look',moving:false,seed:0};
 Object.assign(residents,{people:[person]});
 return {residents,person,dispose(){residents.dispose();scene.dispose();engine.dispose();}};
}
afterEach(()=>vi.restoreAllMocks());
describe('stationary resident navigation work',()=>{
 it('does not revalidate a zero displacement but continues activity time and poses',()=>{
  const f=fixture();try{
   for(let i=0;i<200;i++)f.residents.update(.05,new Vector3(0,2,-3),false,new Vector3(10,0,10));
   expect(validPlayerPoint).not.toHaveBeenCalled();expect(f.person.offset).toEqual({x:0,z:0});expect(f.person.sidestepping).toBe(false);expect(f.person.phase).toBeCloseTo(10);expect(f.person.root.position.asArray()).toEqual([0,0,0]);
  }finally{f.dispose();}
 });
 it('retains collision checks for a sidestep and for returning to the standing point',()=>{
  const f=fixture();try{
   const viewer=new Vector3(0,2,-3);f.residents.update(.1,viewer,false,new Vector3(.5,0,0));
   expect(validPlayerPoint).toHaveBeenCalledTimes(1);expect(f.person.offset.x).toBeCloseTo(-.075);expect(f.person.sidestepping).toBe(true);
   vi.mocked(validPlayerPoint).mockReturnValue(false);const before=f.person.offset.x;
   f.residents.update(.1,viewer,false,new Vector3(10,0,10));expect(validPlayerPoint).toHaveBeenCalledTimes(2);expect(f.person.offset.x).toBe(before);expect(f.person.sidestepping).toBe(false);
   vi.mocked(validPlayerPoint).mockReturnValue(true);f.residents.update(.1,viewer,false,new Vector3(10,0,10));expect(f.person.offset.x).toBeCloseTo(before*.7);expect(f.person.sidestepping).toBe(true);
  }finally{f.dispose();}
 });
 it('preserves pause with an outstanding displacement',()=>{
  const f=fixture();try{
   f.person.offset.x=.4;f.residents.update(.1,new Vector3(0,2,-3),true,new Vector3(.5,0,0));
   expect(validPlayerPoint).not.toHaveBeenCalled();expect(f.person.offset.x).toBe(.4);expect(f.person.phase).toBe(0);
  }finally{f.dispose();}
 });
});
