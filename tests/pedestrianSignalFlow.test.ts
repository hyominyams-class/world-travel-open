import {it,expect} from 'vitest';
import {newTravel,reduceTravel,currentStep,validTravel,saveTravel,loadTravel} from '../src/travel/state';
import {koreaSteps} from '../src/travel/story';
import {crossingStart,pedestrianGreen,crossingTrafficStop} from '../src/travel/crossing';
const waiting=()=>{const s=newTravel();s.mode='country';s.onboarding.phase='complete';s.kr.index=koreaSteps.findIndex(x=>x.id==='crossing_wait');s.kr.completed=koreaSteps.slice(0,s.kr.index).map(x=>x.id);return s;};
it('opens the crossing automatically only after waiting and all vehicles clear',()=>{
 let s=waiting();const tick=(clear:boolean)=>{s=reduceTravel(s,{type:'tick',seconds:1,position:[crossingStart.x,0,crossingStart.z],crossingClear:clear});};
 for(let i=0;i<4;i++)tick(true);expect(currentStep(s).id).toBe('crossing_wait');
 tick(false);expect(currentStep(s).id).toBe('crossing_wait');expect(pedestrianGreen('crossing_wait',s.kr.signalSeconds,false,false)).toBe(false);
 tick(true);expect(currentStep(s).id).toBe('crossing');expect(s.kr.crossingStarted).toBe(true);expect(validTravel(s)).toBe(true);
 expect(s.kr.completed.filter(x=>x==='crossing_wait')).toHaveLength(1);
 const storage=new Map<string,string>();saveTravel(s,{setItem:(k,v)=>storage.set(k,v)});const resumed=loadTravel({getItem:k=>storage.get(k)??null});expect(currentStep(resumed).id).toBe('crossing');expect(resumed.kr.crossingStarted).toBe(true);
});
it('resets waiting if the player leaves, and keeps traffic stopped for the full walk',()=>{
 let s=waiting();s.kr.signalSeconds=4;s=reduceTravel(s,{type:'tick',seconds:1,position:[10,0,-70],crossingClear:true});expect(s.kr.signalSeconds).toBe(0);expect(currentStep(s).id).toBe('crossing_wait');
 expect(crossingTrafficStop('crossing_wait',2,false)).toBe(false);expect(crossingTrafficStop('crossing_wait',3,false)).toBe(true);
 expect(pedestrianGreen('crossing',5,true,false)).toBe(true);expect(crossingTrafficStop('crossing',5,true)).toBe(true);expect(pedestrianGreen('gangnam_view',5,false,true)).toBe(false);
});
it('renders separate standing and walking lamps without lighting both at once',async()=>{
 const {NullEngine}=await import('@babylonjs/core/Engines/nullEngine');const {Scene}=await import('@babylonjs/core/scene');const {PedestrianSignals}=await import('../src/travel/PedestrianSignals');
 const engine=new NullEngine(),scene=new Scene(engine),signals=new PedestrianSignals(scene,()=>.14);
 const red=scene.getMaterialByName('Travel signal standing red') as import('@babylonjs/core/Materials/standardMaterial').StandardMaterial;
 const green=scene.getMaterialByName('Travel signal walking green') as import('@babylonjs/core/Materials/standardMaterial').StandardMaterial;
 expect(red.emissiveColor.r).toBeGreaterThan(1);expect(green.emissiveColor.g).toBe(0);signals.update(true);expect(red.emissiveColor.r).toBe(0);expect(green.emissiveColor.g).toBeGreaterThan(1);
 expect(scene.meshes.filter(m=>m.name==='Travel signal pole')).toHaveLength(2);signals.dispose();expect(scene.getMaterialByName('Travel signal walking green')).toBeNull();scene.dispose();engine.dispose();
});
it('draws the fixed signal parts as one frozen mesh per material when merged (3-9)',async()=>{
 const {NullEngine}=await import('@babylonjs/core/Engines/nullEngine');const {Scene}=await import('@babylonjs/core/scene');const {PedestrianSignals}=await import('../src/travel/PedestrianSignals');
 const {Vector3}=await import('@babylonjs/core/Maths/math.vector');
 const count=(merge:boolean)=>{
  const engine=new NullEngine(),scene=new Scene(engine),signals=new PedestrianSignals(scene,()=>.14,merge);
  const meshes=scene.meshes.filter(m=>m.getTotalVertices()>0);for(const m of meshes)m.computeWorldMatrix(true);const byMaterial=new Map<string,number>();for(const m of meshes)byMaterial.set(m.material!.name,(byMaterial.get(m.material!.name)??0)+m.getTotalVertices());
  let head:{material:string;offset:number;normals:number[]}|undefined;
  if(!merge){
   // Follow the same root/child order as the merge and compare the split shader's
   // inverse-transpose normals, rather than Babylon's ordinary merged W*n values.
   const parts=scene.transformNodes.filter(n=>n.name.startsWith('Travel pedestrian signal ')).flatMap(root=>root.getChildMeshes(false)),part=parts.find(m=>m.name==='Travel signal person head')!;
   const materialParts=parts.filter(m=>m.material===part.material),offset=materialParts.slice(0,materialParts.indexOf(part)).reduce((n,m)=>n+m.getTotalVertices()*3,0),local=part.getVerticesData('normal')!,transform=part.getWorldMatrix().clone().invert().transpose(),normals:number[]=[];
   for(let i=0;i<local.length;i+=3){const normal=Vector3.TransformNormal(Vector3.FromArray(local,i),transform).normalize();normals.push(normal.x,normal.y,normal.z);}head={material:part.material!.name,offset,normals};
  }
  const normalsByMaterial=new Map(meshes.map(m=>[m.material!.name,Array.from(m.getVerticesData('normal')!)]));
  const red=scene.getMaterialByName('Travel signal standing red') as import('@babylonjs/core/Materials/standardMaterial').StandardMaterial;signals.update(true);const lit=red.emissiveColor.r;
  const result={draws:meshes.length,frozen:meshes.every(m=>m.isWorldMatrixFrozen),pickable:meshes.some(m=>m.isPickable),byMaterial,lit,head,normalsByMaterial,bounds:meshes.map(m=>m.getBoundingInfo().boundingBox).reduce((a,b)=>({min:Math.min(a.min,b.minimumWorld.y),max:Math.max(a.max,b.maximumWorld.y)}),{min:Infinity,max:-Infinity})};
  signals.dispose();const left=scene.meshes.length;scene.dispose();engine.dispose();return {...result,left};
 };
 const split=count(false),merged=count(true);
 expect(split.draws).toBeGreaterThan(40);expect(merged.draws).toBe(4);expect(merged.frozen).toBe(true);expect(merged.pickable).toBe(false);
 expect(merged.byMaterial).toEqual(split.byMaterial);expect(merged.lit).toBe(0);expect(merged.bounds.min).toBeCloseTo(split.bounds.min,5);expect(merged.bounds.max).toBeCloseTo(split.bounds.max,5);expect(merged.left).toBe(0);
 const head=split.head!,normals=merged.normalsByMaterial.get(head.material)!;expect(head.normals.length).toBeGreaterThan(0);for(const [i,value]of head.normals.entries())expect(Math.abs(normals[head.offset+i]-value)).toBeLessThan(1e-5);
});
