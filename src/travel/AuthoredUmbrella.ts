import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Material } from '@babylonjs/core/Materials/material';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { umbrellaMotion,umbrellaSample } from '../life/umbrellaMotion';

/** Approved canopy and mechanism, centred on the grip; no character mesh duplication. */
export class AuthoredUmbrella {
  private cloth:Mesh;
  private runner:Mesh;
  private ribs:Mesh[]=[];
  private positions=umbrellaMotion.canopy.closed.slice();
  private normals:number[]=[];
  private opening=-1;
  constructor(root:TransformNode,scene:Scene,metal:StandardMaterial,fabric:StandardMaterial) {
    const cylinder=(name:string,radius:number,height:number,y:number)=>{
      const m=MeshBuilder.CreateCylinder('Travel umbrella '+name,{diameter:radius*2,height,tessellation:16},scene);
      m.parent=root;m.position.y=y;m.material=metal;m.isPickable=false;return m;
    };
    cylinder('shaft',.009,.89,.41);cylinder('grip',.021,.15,0);cylinder('tip',.014,.07,.87);
    this.runner=cylinder('runner',.018,.065,.065);
    fabric.backFaceCulling=false;fabric.sideOrientation=Material.CounterClockWiseSideOrientation;
    this.cloth=new Mesh('Travel umbrella fabric',scene);this.cloth.parent=root;this.cloth.material=fabric;this.cloth.isPickable=false;
    const vertices=new VertexData();vertices.positions=this.positions;vertices.indices=umbrellaMotion.canopy.indices;
    VertexData.ComputeNormals(this.positions,vertices.indices,this.normals);vertices.normals=this.normals;vertices.applyToMesh(this.cloth,true);
    for(let i=0;i<8;i++){
      const rib=MeshBuilder.CreateTube('Travel umbrella rib '+i,{path:this.ribPath(i,0),radius:.003,tessellation:6,updatable:true},scene);
      rib.parent=root;rib.material=metal;rib.isPickable=false;this.ribs.push(rib);
    }
    this.update(0);
  }
  private ribPath(i:number,open:number):Vector3[] {
    const angle=i*Math.PI/4;
    return Array.from({length:9},(_,j)=>{const t=j/8,r=.012+(.065*(1-open)+.6*open)*t;
      return new Vector3(r*Math.cos(angle),.832-(1-open)*.64*t-open*.24*t*t,-r*Math.sin(angle));});
  }
  update(seconds:number):void {
    const {opening,runner}=umbrellaSample(seconds);this.runner.position.y=runner;
    if(Math.abs(opening-this.opening)<1e-6)return;this.opening=opening;
    const {closed,open,indices}=umbrellaMotion.canopy;
    for(let i=0;i<this.positions.length;i++)this.positions[i]=closed[i]*(1-opening)+open[i]*opening;
    VertexData.ComputeNormals(this.positions,indices,this.normals);
    this.cloth.updateVerticesData(VertexBuffer.PositionKind,this.positions,true);
    this.cloth.updateVerticesData(VertexBuffer.NormalKind,this.normals);
    for(let i=0;i<this.ribs.length;i++)MeshBuilder.CreateTube(this.ribs[i].name,{path:this.ribPath(i,opening),instance:this.ribs[i]});
  }
}
