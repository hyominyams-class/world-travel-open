import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {Material} from '@babylonjs/core/Materials/material';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import frontage from './marinaFrontage.generated.json';

/** The nearby two-storey commercial footprint was excluded by the old h>13m
 * detail gate. Keep its original mass and add bounded, shared facade surfaces. */
export function marinaFrontage(scene:Scene):Mesh[]{
 const glass=new PBRMaterial('SG marina frontage glazing',scene);glass.albedoColor=Color3.FromHexString('#244b50').toLinearSpace();glass.metallic=.18;glass.roughness=.28;glass.maxSimultaneousLights=4;
 const trim=new PBRMaterial('SG marina frontage frames',scene);trim.albedoColor=Color3.FromHexString('#b5b4a7').toLinearSpace();trim.roughness=.72;trim.maxSimultaneousLights=4;
 const groups=[{positions:[] as number[],normals:[] as number[],indices:[] as number[]},{positions:[] as number[],normals:[] as number[],indices:[] as number[]}];
 const ring=frontage.ring,area=ring.reduce((sum,p,i)=>{const q=ring[(i+1)%ring.length];return sum+p[0]*q[1]-q[0]*p[1];},0),outward=area>0?1:-1;
 const quad=(group:number,a:number[],b:number[],bottom:number,top:number,nx:number,nz:number,offset:number)=>{
  const g=groups[group],base=g.positions.length/3;
  // Tangent order is chosen to keep outward-facing triangles counter-clockwise.
  const first=outward>0?b:a,second=outward>0?a:b;
  for(const [p,y]of [[first,bottom],[second,bottom],[second,top],[first,top]] as const){g.positions.push(p[0]+nx*offset,y,p[1]+nz*offset);g.normals.push(nx,0,nz);}
  g.indices.push(base,base+1,base+2,base,base+2,base+3);
 };
 const floorHeight=frontage.height/frontage.floors;
 for(let i=0;i<ring.length;i++){
  const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length<2)continue;
  const nx=outward*dz/length,nz=-outward*dx/length,bays=Math.max(1,Math.floor(length/3.2));
  const at=(t:number)=>[a[0]+dx*t,a[1]+dz*t];
  for(let floor=0;floor<frontage.floors;floor++){
   const bottom=floor*floorHeight+1.05,top=(floor+1)*floorHeight-.85;
   for(let bay=0;bay<bays;bay++){
    const left=(bay+.11)/bays,right=(bay+.89)/bays;
    quad(0,at(left),at(right),bottom,top,nx,nz,.045);
    quad(1,at(left-.015),at(left+.015),bottom-.12,top+.12,nx,nz,.09);
    quad(1,at(right-.015),at(right+.015),bottom-.12,top+.12,nx,nz,.09);
    quad(1,at(left),at(right),bottom-.12,bottom,nx,nz,.09);
    quad(1,at(left),at(right),top,top+.12,nx,nz,.09);
   }
   quad(1,a,b,(floor+1)*floorHeight-.23,(floor+1)*floorHeight,nx,nz,.10);
  }
 }
 const meshes=groups.map((g,i)=>{const mesh=new Mesh('SG Marina mapped frontage '+frontage.sourceId+' '+i,scene),data=new VertexData();Object.assign(data,g);data.applyToMesh(mesh);mesh.sideOrientation=Material.CounterClockWiseSideOrientation;mesh.material=i?trim:glass;mesh.isPickable=false;mesh.receiveShadows=true;mesh.metadata={sourceId:frontage.sourceId,authored:frontage.authored};mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();mesh.doNotSyncBoundingInfo=true;return mesh;});
 scene.onDisposeObservable.addOnce(()=>{glass.dispose();trim.dispose();});return meshes;
}
