import {describe,expect,it} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {AssetContainer} from '@babylonjs/core/assetContainer';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/core/Meshes/instancedMesh';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {Material} from '@babylonjs/core/Materials/material';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {applyRigidSkin,buildRigidSkinTemplate,capLightLimit,encodeGamma} from '../src/life/rigidCrowdSkin';

const colours:[string,number,number][]=[['fabric','#5a6e8c',.82],['skin','#c99b7a',.55],['shoes','#1d1b19',.4]];
/** A small crowd model in the loader's shape: rigid part nodes and single-colour
 * primitives under static geometry nodes. In a left-handed scene the glTF root is
 * mirrored; in a right-handed one (the game's) it is not, and the loader marks each
 * primitive counter-clockwise while a new mesh defaults to clockwise. One geometry node
 * is mirrored to cover a negative local determinant. */
function crowdModel(scene:Scene,textured=false):AssetContainer{
 const materials=colours.map(([name,hex,rough])=>{const m=new PBRMaterial(name,scene);m.albedoColor=Color3.FromHexString(hex).toLinearSpace();m.roughness=rough;m.metallic=0;m.backFaceCulling=false;m.twoSidedLighting=true;return m;});
 if(textured)materials[1].albedoTexture=new Texture(null,scene);
 const root=new Mesh('__root__',scene);
 if(!scene.useRightHandedSystem){root.rotationQuaternion=Quaternion.FromEulerAngles(0,Math.PI,0);root.scaling.set(1,1,-1);}
 const node=(name:string,parent:TransformNode,x:number,y:number,z:number)=>{const n=new TransformNode(name,scene);n.parent=parent;n.position.set(x,y,z);return n;};
 const visitor=node('VisitorRoot',root,0,0,0),hips=node('Hips',visitor,0,.95,0),arm=node('ArmLeft',hips,.2,.45,0),forearm=node('ForearmLeft',arm,0,-.28,0),leg=node('LegLeft',hips,.1,-.05,0),shin=node('ShinLeft',leg,0,-.45,0);
 const part=(name:string,parent:TransformNode,material:PBRMaterial,size:number,y:number,scaleY=1,scaleX=1)=>{const geometry=new Mesh(name+' geometry',scene);geometry.parent=parent;geometry.scaling.set(scaleX,scaleY,1);
  const prim=MeshBuilder.CreateBox(name+' geometry_primitive0',{width:size,height:size*1.6,depth:size*.7},scene);prim.parent=geometry;prim.position.set(size*.2,y,0);prim.material=material;
  if(scene.useRightHandedSystem)prim.sideOrientation=Material.CounterClockWiseSideOrientation;return prim;};
 part('Hips',hips,materials[0],.3,.1);part('ArmLeft',arm,materials[0],.1,-.12,1,-1);part('ForearmLeft',forearm,materials[1],.08,-.12,1.3);
 part('LegLeft',leg,materials[0],.12,-.2);part('ShinLeft',shin,materials[2],.1,-.2);
 const container=new AssetContainer(scene);container.moveAllFromScene();return container;
}
function worldVertices(meshes:readonly AbstractMesh[],skinned=false):number[][]{
 const out:number[][]=[];
 for(const mesh of meshes){
  if(!mesh.getTotalVertices())continue;
  mesh.skeleton?.prepare(true);
  const data=mesh.getPositionData(skinned,false)!,world=mesh.computeWorldMatrix(true);
  for(let i=0;i<data.length;i+=3){const v=Vector3.TransformCoordinates(new Vector3(data[i],data[i+1],data[i+2]),world);out.push([v.x,v.y,v.z].map(n=>Math.round(n*1e4)/1e4));}
 }
 return out.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
}
const pose=(nodes:Map<string,TransformNode>)=>{
 const set=(name:string,x:number,z=0)=>{const n=nodes.get(name)!;n.rotationQuaternion=null;n.rotation.set(x,0,z);};
 set('ArmLeft',-.9,.08);set('ForearmLeft',-.6);set('LegLeft',.35);set('ShinLeft',.5);nodes.get('ShinLeft')!.scaling.set(1,1.06,1);
};
const person=(container:AssetContainer,prefix:string)=>{
 const entries=container.instantiateModelsToScene(n=>`${prefix} ${n}`,false,{doNotInstantiate:false}),root=new TransformNode(prefix,container.scene);
 for(const n of entries.rootNodes)n.parent=root;root.position.set(3,0,-2);root.rotation.y=.7;
 const nodes=new Map<string,TransformNode>();for(const n of root.getDescendants(false))if(n instanceof TransformNode)nodes.set(n.name.slice(prefix.length+1),n);
 return {root,nodes,entries};
};

/** Which side of each triangle Babylon lights as its front: the winding's geometric
 * normal against the vertex normals, under the mesh's side orientation and the sign of its
 * world determinant. Two-sided lighting flips the normal on the other side. */
function facing(meshes:readonly AbstractMesh[],skinned=false):string[]{
 const out:string[]=[];
 for(const mesh of meshes){
  if(!mesh.getTotalVertices())continue;
  const source=(mesh as AbstractMesh&{sourceMesh?:Mesh}).sourceMesh??mesh as Mesh;
  const pos=mesh.getPositionData(skinned,false)!,nor=mesh.getNormalsData(skinned,false)!,idx=mesh.getIndices()!,world=mesh.computeWorldMatrix(true),normalWorld=world.clone().invert().transpose();
  const orient=(source.sideOrientation===Material.CounterClockWiseSideOrientation?1:-1)*(world.determinant()<0?-1:1);
  const at=(i:number)=>Vector3.TransformCoordinates(new Vector3(pos[3*i],pos[3*i+1],pos[3*i+2]),world),normal=(i:number)=>Vector3.TransformNormal(new Vector3(nor[3*i],nor[3*i+1],nor[3*i+2]),normalWorld);
  for(let t=0;t<idx.length;t+=3){
   const a=at(idx[t]),b=at(idx[t+1]),c=at(idx[t+2]),winding=Vector3.Cross(b.subtract(a),c.subtract(a)),n=normal(idx[t]).add(normal(idx[t+1])).add(normal(idx[t+2]));
   const centre=a.add(b).add(c).scale(1/3);
   out.push([centre.x,centre.y,centre.z].map(v=>(Math.round(v*100)/100+0).toFixed(2)).join(',')+' '+Math.sign(Vector3.Dot(winding,n))*orient);
  }
 }
 return out.sort();
}

describe('Rigid crowd skin (3-1)',()=>{
 it.each([['left-handed, mirrored root',false],['right-handed, counter-clockwise glTF primitives',true]])('draws a posed person as one skinned mesh matching its part primitives (%s)',(_,rightHanded)=>{
  const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=rightHanded;const container=crowdModel(scene);
  const template=buildRigidSkinTemplate(container,'Crowd skin')!;
  expect(template).toBeDefined();
  expect(template.bones.map(b=>b.name)).toEqual(['VisitorRoot','Hips','ArmLeft','ForearmLeft','LegLeft','ShinLeft']);
  const reference=person(container,'A'),skinned=person(container,'B');
  const primitives=skinned.root.getChildMeshes().filter(m=>m.getTotalVertices()>0);
  expect(primitives.length).toBe(5);
  const skin=applyRigidSkin(template,name=>skinned.nodes.get(name),'B skin',primitives)!;
  expect(skin).toBeDefined();
  expect(skinned.root.getChildMeshes().filter(m=>!m.isDisposed()&&m.getTotalVertices()>0)).toEqual([skin.mesh]);
  pose(reference.nodes);pose(skinned.nodes);skinned.root.computeWorldMatrix(true);
  for(const n of reference.root.getDescendants(false))(n as TransformNode).computeWorldMatrix?.(true);
  for(const n of skinned.root.getDescendants(false))(n as TransformNode).computeWorldMatrix?.(true);
  const expected=worldVertices(reference.root.getChildMeshes()),actual=worldVertices([skin.mesh],true);
  // The second person stands where the first does once both roots share a transform.
  expect(actual.length).toBe(expected.length);
  for(let i=0;i<actual.length;i++)for(let k=0;k<3;k++)expect(actual[i][k]).toBeCloseTo(expected[i][k],3);
  // Lighting sees the same world normals (paired with their positions).
  const normalsOf=(meshes:readonly AbstractMesh[],skinned=false)=>{const out:string[]=[];for(const mesh of meshes){if(!mesh.getTotalVertices())continue;
   const pos=mesh.getPositionData(skinned,false)!,nor=mesh.getNormalsData(skinned,false)!,world=mesh.computeWorldMatrix(true),normalWorld=world.clone().invert().transpose();
   for(let i=0;i<pos.length;i+=3){const p=Vector3.TransformCoordinates(new Vector3(pos[i],pos[i+1],pos[i+2]),world),n=Vector3.TransformNormal(new Vector3(nor[i],nor[i+1],nor[i+2]),normalWorld).normalize();
    out.push([p.x,p.y,p.z,n.x,n.y,n.z].map(v=>(Math.round(v*100)/100+0).toFixed(2)).join(','));}}
   return out.sort();};
  expect(normalsOf([skin.mesh],true)).toEqual(normalsOf(reference.root.getChildMeshes()));
  // Each triangle keeps the same lit side, so two-sided lighting does not turn a person inside out.
  expect(skin.mesh.sideOrientation).toBe(Material.CounterClockWiseSideOrientation);
  expect(facing([skin.mesh],true)).toEqual(facing(reference.root.getChildMeshes()));
  skin.dispose();template.dispose();scene.dispose();engine.dispose();
 });
 it('keeps each source colour, roughness and metallic as a palette texel',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),container=crowdModel(scene),template=buildRigidSkinTemplate(container,'Crowd skin')!;
  const m=template.material;
  expect(m.albedoTexture).toBe(template.textures[0]);expect(m.metallicTexture).toBe(template.textures[1]);
  expect(m.useRoughnessFromMetallicTextureGreen&&m.useMetallnessFromMetallicTextureBlue&&!m.useRoughnessFromMetallicTextureAlpha).toBe(true);
  expect(m.backFaceCulling).toBe(false);expect(m.twoSidedLighting).toBe(true);
  expect(template.textures[1].gammaSpace).toBe(false);
  // Every vertex samples the centre of its material's texel.
  const uvs=template.mesh.getVerticesData('uv')!,us=new Set<number>();for(let i=0;i<uvs.length;i+=2)us.add(Math.round(uvs[i]*1e4)/1e4);
  expect([...us].sort()).toEqual([1/6,.5,5/6].map(u=>Math.round(u*1e4)/1e4).sort());
  for(const [,hex] of colours){const linear=Color3.FromHexString(hex).toLinearSpace();for(const c of [linear.r,linear.g,linear.b])expect(Math.abs((encodeGamma(c)/255)**2.2-c)).toBeLessThan(.004);}
  template.dispose();scene.dispose();engine.dispose();
 });
 it('keeps the configured light limit when a later model load raises every material',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),template=buildRigidSkinTemplate(crowdModel(scene),'Crowd skin')!;
  const m=template.material;m.maxSimultaneousLights=4;capLightLimit(m);
  // The glTF loader's completion step: raise to the scene's light count.
  m.maxSimultaneousLights=Math.max(m.maxSimultaneousLights,7);
  expect(m.maxSimultaneousLights).toBe(4);
  m.maxSimultaneousLights=3;expect(m.maxSimultaneousLights).toBe(3);
  expect(m.clone('copy').maxSimultaneousLights).toBe(3);
  template.dispose();scene.dispose();engine.dispose();
 });
 it('leaves textured models and missing parts unconverted',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  expect(buildRigidSkinTemplate(crowdModel(scene,true),'Textured')).toBeUndefined();
  const container=crowdModel(scene),template=buildRigidSkinTemplate(container,'Crowd skin')!,p=person(container,'C');
  const primitives=p.root.getChildMeshes();
  expect(applyRigidSkin(template,name=>name==='ShinLeft'?undefined:p.nodes.get(name),'C skin',primitives)).toBeUndefined();
  expect(primitives.every(m=>!m.isDisposed())).toBe(true);
  template.dispose();scene.dispose();engine.dispose();
 });
});
