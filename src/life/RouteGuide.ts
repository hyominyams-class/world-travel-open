import {closestRoutePoint} from './routeProgress';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { groundHeight, type NavWorld } from './navigation';

// Clear raised paving details while keeping walls and props as occluders.
const routeClearance=(world:NavWorld)=>Math.max(.22,world.routeLift??0);

/** A single width in world units, sampled along the walkable route, with depth testing. */
export function routeRibbon(points:number[][],width:number,world:NavWorld){
  const positions:number[]=[],indices:number[]=[],normals:number[]=[];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz);if(length<.001)continue;
    const x=-dz/length*width/2,z=dx/length*width/2,steps=Math.ceil(length/.25);
    for(let step=0;step<steps;step++){
      const start=[a[0]+dx*step/steps,0,a[2]+dz*step/steps];
      const end=[a[0]+dx*(step+1)/steps,0,a[2]+dz*(step+1)/steps];
      const vertices=([[start,-1],[start,1],[end,-1],[end,1]] as const).map(([p,sign])=>[p[0]+x*sign,p[2]+z*sign]);
      // Clear both edges, including short segments crossing a raised paving step.
      const y=Math.max(...vertices.map(([vx,vz])=>groundHeight(world,vz,vx)))+routeClearance(world),base=positions.length/3;
      for(const [vx,vz] of vertices){positions.push(vx,y,vz);normals.push(0,1,0);}
      indices.push(base,base+2,base+1,base+1,base+2,base+3);
    }
  }
  return {positions,indices,normals};
}
export class RouteGuide {
  private outer:Mesh;private inner:Mesh;private ring:Mesh;
  private pointLight:Mesh;private pointHalo:Mesh;private pointPointer:LinesMesh;
  constructor(scene:Scene){
    const material=(name:string,hex:string)=>{const m=new StandardMaterial(name,scene);m.disableLighting=true;m.emissiveColor=Color3.FromHexString(hex);m.backFaceCulling=false;return m;};
    this.outer=new Mesh('Route dark outline',scene);this.outer.material=material('Route outline','#073548');
    this.inner=new Mesh('Route cyan ribbon',scene);this.inner.material=material('Route cyan','#18dcff');
    this.inner.material.zOffset=-1;
    this.ring=MeshBuilder.CreateTorus('Route destination',{diameter:1.15,thickness:.07,tessellation:40},scene);this.ring.material=material('Route arrival amber','#ffca38');
    // Compact indoor destination: a small pool of light and a camera-facing pointer.
    // These are scene-owned, unpickable, depth-tested meshes; no bloom pass or route ribbon.
    this.pointLight=MeshBuilder.CreateDisc('Indoor target light',{radius:.38,tessellation:40},scene);
    this.pointLight.rotation.x=Math.PI/2;
    const light=material('Indoor target translucent cyan','#36edff');light.alpha=.16;light.disableDepthWrite=true;
    this.pointLight.material=light;
    this.pointHalo=MeshBuilder.CreateTorus('Indoor target rim',{diameter:.68,thickness:.018,tessellation:40},scene);
    this.pointHalo.material=material('Indoor target rim cyan','#36edff');
    const v=(x:number,y:number)=>new Vector3(x,y,0);
    this.pointPointer=MeshBuilder.CreateLineSystem('Indoor target pointer',{lines:[
      [v(0,.19),v(.15,0),v(0,-.19),v(-.15,0),v(0,.19)],
      [v(-.11,-.29),v(0,-.40),v(.11,-.29)],
      [v(0,-.44),v(0,-.62)],
    ]},scene);
    // A light core stays visible in dark interiors without changing scene illumination.
    this.pointPointer.color=Color3.FromHexString('#baffff');
    this.pointPointer.billboardMode=Mesh.BILLBOARDMODE_ALL;
    for(const m of [this.outer,this.inner,this.ring,this.pointLight,this.pointHalo,this.pointPointer]){m.isPickable=false;m.setEnabled(false);}
  }
  update(route:number[][],position:readonly number[],destination:number[]|undefined,world:NavWorld,visible:boolean,pointMode=false){
    const showPoint=visible&&pointMode&&!!destination;
    for(const mesh of [this.pointLight,this.pointHalo,this.pointPointer])mesh.setEnabled(showPoint);
    if(showPoint&&destination){
      const [x,,z]=destination,y=groundHeight(world,z,x);
      this.pointLight.position.set(x,y+routeClearance(world),z);
      this.pointHalo.position.set(x,y+routeClearance(world)+.015,z);
      this.pointPointer.position.set(x,y+1.35,z);
    }
    const showRoute=visible&&!pointMode;
    const closest=closestRoutePoint(route,position);
    const points=route.slice(closest); // Never connect the actor across a wall to an arbitrary waypoint.
    for(const [mesh,width] of [[this.outer,.24],[this.inner,.12]] as const){
      const ribbon=showRoute&&points.length>1?routeRibbon(points,width,world):null;
      mesh.setEnabled(!!ribbon?.indices.length);
      if(ribbon?.indices.length){const data=new VertexData();Object.assign(data,ribbon);mesh.releaseSubMeshes();data.applyToMesh(mesh,true);}
    }
    this.ring.setEnabled(showRoute&&!!destination);if(destination)this.ring.position.set(destination[0],groundHeight(world,destination[2],destination[0])+routeClearance(world)+.035,destination[2]);
  }
}
