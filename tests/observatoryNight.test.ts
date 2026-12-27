import { describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { ObservatoryNightLights, observatoryNight, OBSERVATORY_EYE } from '../src/life/ObservatoryNightLights';
import { observatoryTrafficRoutes, sampleNightTraffic, OBSERVATORY_TRAFFIC_BUDGET } from '../src/life/ObservatoryTrafficLights';

describe('observatory distant night lights',()=>{
  it('stays off by day and ramps without flashing',()=>{
    expect(observatoryNight(0)).toEqual({emission:0,bloom:0,windows:0,enabled:false});
    expect(observatoryNight(-1)).toEqual(observatoryNight(0));
    expect(observatoryNight(2)).toEqual(observatoryNight(1));
    expect(observatoryNight(.5).emission).toBe(observatoryNight(1).emission/2);
  });
  it('lays tower-facing street light on existing roads without real lights or changing roads',()=>{
    const engine=new NullEngine(),scene=new Scene(engine),road=new Mesh('Road',scene);
    const mat=new StandardMaterial('Road',scene);road.material=mat;
    const vertices=[500,-300,-1000,520,-300,-1000,520,-300,-1200,500,-300,-1200];
    const data=new VertexData();data.positions=vertices;data.indices=[0,1,2,0,2,3];data.applyToMesh(road);
    const accents=new ObservatoryNightLights(scene,[road]);
    expect(accents.mesh.getTotalVertices()).toBeGreaterThan(0);
    expect(accents.counts.lamps).toBeGreaterThan(0);expect(accents.counts.pools).toBeGreaterThan(0);
    expect(accents.mesh.isEnabled()).toBe(false);
    accents.update(1);expect(accents.mesh.isEnabled()).toBe(true);
    expect(accents.mesh.isPickable).toBe(false);expect(scene.lights).toHaveLength(0);
    expect(Array.from(road.getVerticesData('position')!)).toEqual(vertices);
    expect(scene.meshes).toHaveLength(3);
    // Lamp glows face the tower instead of lying flat on the road like painted tiles.
    const p=accents.mesh.getVerticesData('position')!,uv=accents.mesh.getVerticesData('uv')!;
    for(let q=0;q<p.length/12;q++){
      if(uv[q*8]>=.5)continue;
      const at=(k:number)=>new Vector3(p[q*12+k*3],p[q*12+k*3+1],p[q*12+k*3+2]);
      const normal=Vector3.Cross(at(1).subtract(at(0)),at(3).subtract(at(0))).normalize();
      const centre=at(0).add(at(2)).scale(.5);
      expect(Math.abs(Vector3.Dot(normal,OBSERVATORY_EYE.subtract(centre).normalize()))).toBeGreaterThan(.999);
    }
    const again=new ObservatoryNightLights(scene,[road]);
    expect(Array.from(again.mesh.getVerticesData('position')!)).toEqual(Array.from(p));
    scene.dispose();engine.dispose();
  });
  it('moves traffic in standard quality, freezes during pause/off/day, and changes quality without recreating resources',()=>{
    const engine=new NullEngine(),scene=new Scene(engine),road=new Mesh('Road',scene);
    road.material=new StandardMaterial('Road',scene);
    const data=new VertexData();data.positions=[500,-300,-1000,520,-300,-1000,520,-300,-1800,500,-300,-1800];
    data.indices=[0,1,2,0,2,3];data.applyToMesh(road);
    const lights=new ObservatoryNightLights(scene,[road]),traffic=lights.traffic.mesh;
    lights.update(1);lights.animate(0,'standard');
    const initial=Array.from(traffic.getVerticesData('position')!);
    for(let i=0;i<30;i++)lights.animate(1/30,'standard');
    const moving=Array.from(traffic.getVerticesData('position')!);
    expect(moving).not.toEqual(initial);expect(moving.every(Number.isFinite)).toBe(true);
    const seconds=lights.animationSeconds,meshes=scene.meshes.length,materials=scene.materials.length;
    lights.animate(.1,'standard','full',true);expect(lights.animationSeconds).toBe(seconds);
    expect(Array.from(traffic.getVerticesData('position')!)).toEqual(moving);
    lights.animate(.1,'standard','off');expect(lights.animationSeconds).toBe(seconds);
    lights.animate(0,'high');expect(scene.meshes.length).toBe(meshes);expect(scene.materials.length).toBe(materials);
    expect(scene.lights).toHaveLength(0);
    lights.update(0);lights.animate(.1,'high');expect(traffic.isEnabled()).toBe(false);expect(lights.animationSeconds).toBe(seconds);
    lights.update(1);lights.animate(.1,'standard','reduced');expect(lights.animationSeconds).toBeCloseTo(seconds+.06);
    scene.dispose();expect(traffic.isDisposed()).toBe(true);engine.dispose();
  });
  it('follows joined bends without bridging unrelated roads, and fades before wrapping',()=>{
    const engine=new NullEngine(),scene=new Scene(engine),road=new Mesh('Road',scene);
    road.material=new StandardMaterial('Road',scene);
    const data=new VertexData();data.positions=[
      490,-300,-1000,510,-300,-1000,510,-300,-1200,490,-300,-1200,
      490,-300,-1200,510,-300,-1200,610,-300,-1400,590,-300,-1400,
      1490,-300,-1000,1510,-300,-1000,1510,-300,-1200,1490,-300,-1200];
    data.indices=[0,1,2,0,2,3,4,5,6,4,6,7,8,9,10,8,10,11];data.applyToMesh(road);
    const routes=observatoryTrafficRoutes([road]);expect(routes).toHaveLength(2);
    const bent=routes.find(r=>r.segments.length===2)!;
    const before=sampleNightTraffic(bent,199.9,0),after=sampleNightTraffic(bent,200.1,0);
    expect(Math.hypot(before.x-after.x,before.z-after.z)).toBeLessThan(.21);
    expect(after.x).toBeGreaterThan(before.x);
    expect(sampleNightTraffic(bent,0,1).fade).toBe(0);
    expect(sampleNightTraffic(bent,bent.length-.01,-1).fade).toBeLessThan(.001);
    expect(sampleNightTraffic(bent,-20,-1)).toEqual(sampleNightTraffic(bent,bent.length-20,-1));
    const left=sampleNightTraffic(bent,100,1),right=sampleNightTraffic(bent,100,-1);
    expect(Math.abs(left.x-right.x)).toBeCloseTo(8.8);
    scene.dispose();engine.dispose();
  });
  it('keeps transparent submesh bounds when standard quality limits a large traffic batch',()=>{
    const engine=new NullEngine(),scene=new Scene(engine),road=new Mesh('Road',scene);
    road.material=new StandardMaterial('Road',scene);
    const positions:number[]=[],indices:number[]=[];
    for(let i=0;i<55;i++){
      const x=500+i*30,v=positions.length/3;
      positions.push(x,-300,-1000,x+20,-300,-1000,x+20,-300,-2700,x,-300,-2700);
      indices.push(v,v+1,v+2,v,v+2,v+3);
    }
    const data=new VertexData();data.positions=positions;data.indices=indices;data.applyToMesh(road);
    const lights=new ObservatoryNightLights(scene,[road]);lights.update(1);lights.animate(0,'standard');
    expect(lights.traffic.visibleCount).toBe(OBSERVATORY_TRAFFIC_BUDGET.standard);
    const sub=lights.traffic.mesh.subMeshes[0];expect(sub.IsGlobal).toBe(false);
    expect(sub.getBoundingInfo().boundingSphere.radius).toBeGreaterThan(100);
    lights.animate(0,'standard');expect(lights.traffic.visibleCount).toBe(OBSERVATORY_TRAFFIC_BUDGET.standard);
    expect(sub.getBoundingInfo().boundingSphere.radius).toBeGreaterThan(100);
    lights.animate(0,'high');expect(lights.traffic.visibleCount).toBe(OBSERVATORY_TRAFFIC_BUDGET.high);
    expect(sub.IsGlobal).toBe(true);expect(sub.getBoundingInfo()).toBeDefined();
    scene.dispose();engine.dispose();
  });
});
