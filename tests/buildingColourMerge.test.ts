import {describe,expect,it} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/instancedMesh';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {Material} from '@babylonjs/core/Materials/material';
import {PointLight} from '@babylonjs/core/Lights/pointLight';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture';
import {mergeBuildingColours,type BuildingMergeOptions} from '../src/life/buildingColourMerge';
import {encodeGamma} from '../src/life/rigidCrowdSkin';

const building:BuildingMergeOptions['building']=mesh=>/^MD (\d\d) /.exec(mesh.name)?.[1];

function colour(scene:Scene,name:string,hex:string,roughness:number,metallic=0):PBRMaterial{
 const m=new PBRMaterial(name,scene);m.albedoColor=Color3.FromHexString(hex).toLinearSpace();m.roughness=roughness;m.metallic=metallic;
 m.backFaceCulling=false;m.twoSidedLighting=true;m.maxSimultaneousLights=4;return m;
}
/** A shop part as the loader leaves it: a counter-clockwise glTF primitive placed in the street. */
function part(scene:Scene,name:string,material:PBRMaterial,x:number,z:number,mirrored=false):Mesh{
 const mesh=MeshBuilder.CreateBox(name,{width:.8,height:1.4,depth:.5},scene);
 mesh.position.set(x,.7,z);mesh.rotation.y=x*.3;mesh.material=material;
 mesh.sideOrientation=Material.CounterClockWiseSideOrientation;
 if(mirrored)mesh.scaling.set(-1,1,1);
 return mesh;
}
function street(){
 const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
 const books=['#8a3324','#2f5d7c','#d9c27a'].map((hex,i)=>colour(scene,`V3 books ${i}`,hex,.7+i*.05));
 const steel=colour(scene,'V3 steel',"#9aa0a6",.32,1),champagne=colour(scene,'V3 champagne','#c8b48a',.28,1);
 const meshes:Mesh[]=[
  part(scene,'MD 00 books a',books[0],-6,2),part(scene,'MD 00 books b',books[1],-6,3,true),part(scene,'MD 00 books c',books[2],-6.5,4),
  part(scene,'MD 00 frame',steel,-7,2),part(scene,'MD 00 trim',champagne,-7,3),
  part(scene,'MD 01 books a',books[0],6,-2),part(scene,'MD 01 books b',books[2],6,-3),
  part(scene,'MD 02 books a',books[1],6,8),
 ];
 return {engine,scene,books,steel,champagne,meshes};
}
const drawn=(scene:Scene)=>scene.meshes.filter(m=>!m.isDisposed()&&m.getTotalVertices()>0);
/** Sorted world triangles: corner positions, the lit side (winding against normals under
 * the side orientation and world determinant) and the palette u of each corner. */
function triangles(meshes:readonly AbstractMesh[],u:(mesh:AbstractMesh,uv:number)=>string):string[]{
 const out:string[]=[];
 for(const mesh of meshes){
  const pos=mesh.getVerticesData('position')!,nor=mesh.getVerticesData('normal')!,uvs=mesh.getVerticesData('uv')!,idx=mesh.getIndices()!;
  const world=mesh.computeWorldMatrix(true),normalWorld=world.clone().invert().transpose();
  const orient=((mesh as Mesh).sideOrientation===Material.CounterClockWiseSideOrientation?1:-1)*(world.determinant()<0?-1:1);
  const at=(i:number)=>Vector3.TransformCoordinates(new Vector3(pos[3*i],pos[3*i+1],pos[3*i+2]),world);
  const normal=(i:number)=>Vector3.TransformNormal(new Vector3(nor[3*i],nor[3*i+1],nor[3*i+2]),normalWorld);
  for(let t=0;t<idx.length;t+=3){
   const [a,b,c]=[at(idx[t]),at(idx[t+1]),at(idx[t+2])];
   const lit=Math.sign(Vector3.Dot(Vector3.Cross(b.subtract(a),c.subtract(a)),normal(idx[t]).add(normal(idx[t+1])).add(normal(idx[t+2]))))*orient;
   const corners=[a,b,c].map(p=>[p.x,p.y,p.z].map(v=>(Math.round(v*1e3)/1e3+0).toFixed(3)).join(',')).sort().join(' ');
   out.push(`${corners} ${lit} ${u(mesh,uvs[2*idx[t]])}`);
  }
 }
 return out.sort();
}
const texels=(texture:RawTexture)=>[...(texture.getInternalTexture() as unknown as {_bufferView:Uint8Array})._bufferView];

describe('Building colour merge (3-7)',()=>{
 it('draws each building\'s colour variants as one palette mesh with the same triangles and lit sides',()=>{
  const {engine,scene,books,steel,champagne,meshes}=street();
  // Each source's triangles, labelled with its material, before the merge.
  const label=new Map(meshes.map(m=>[m,m.material!.name]));
  const before=triangles(meshes.filter(m=>!m.name.startsWith('MD 02')),m=>label.get(m)!);
  const merge=mergeBuildingColours(scene,meshes,{building});
  // Every colour in shops 00 and 01 (books and metals differ only in colour) merges; shop 02's single mesh stays.
  expect(merge.meshes.map(m=>m.metadata.buildingMerge)).toEqual([{building:'00',sources:5},{building:'01',sources:2}]);
  expect(merge.sources.map(m=>m.name).sort()).toEqual(['MD 00 books a','MD 00 books b','MD 00 books c','MD 00 frame','MD 00 trim','MD 01 books a','MD 01 books b']);
  expect(merge.materials.length).toBe(1);expect(merge.reflective).toEqual([]);
  for(const m of merge.sources)m.dispose(false,false);
  expect(drawn(scene).length).toBe(meshes.length-7+2);
  // Same world triangles, lit on the same side (a mirrored source included), each corner on its material's texel.
  const palette=[...books,steel,champagne],material=merge.materials[0],order=palette.map(b=>b.name);
  const after=triangles(merge.meshes,(_,uv)=>order[Math.floor(uv*order.length)]);
  expect(after).toEqual(before);
  // Quantised like the loader's sources: byte normals and short palette u (4 bytes each), float positions.
  for(const mesh of merge.meshes){
   const normal=mesh.getVertexBuffer('normal')!,uv=mesh.getVertexBuffer('uv')!;
   expect([normal.type,normal.normalized,normal.byteStride,uv.type,uv.normalized,uv.byteStride]).toEqual([VertexBuffer.BYTE,true,4,VertexBuffer.UNSIGNED_SHORT,true,4]);
   const n=mesh.getVerticesData('normal')!;for(let i=0;i<n.length;i+=3)expect(Math.abs(Math.hypot(n[i],n[i+1],n[i+2])-1)).toBeLessThan(.01);
  }
  for(const mesh of merge.meshes){expect(mesh.material).toBe(material);expect(mesh.sideOrientation).toBe(Material.CounterClockWiseSideOrientation);expect(mesh.isWorldMatrixFrozen).toBe(true);}
  // Palette: albedo stored gamma-encoded, roughness in green and metallic in blue of a linear texture.
  const [albedo,surface]=merge.textures;
  expect(material.albedoTexture).toBe(albedo);expect(material.metallicTexture).toBe(surface);expect(surface.gammaSpace).toBe(false);
  expect(material.useRoughnessFromMetallicTextureGreen&&material.useMetallnessFromMetallicTextureBlue&&!material.useRoughnessFromMetallicTextureAlpha).toBe(true);
  expect(material.albedoColor.asArray()).toEqual([1,1,1]);expect([material.metallic,material.roughness]).toEqual([1,1]);
  expect(albedo.samplingMode).toBe(Texture.NEAREST_SAMPLINGMODE);
  expect(texels(albedo)).toEqual(palette.flatMap(b=>[encodeGamma(b.albedoColor.r),encodeGamma(b.albedoColor.g),encodeGamma(b.albedoColor.b),255]));
  expect(texels(surface)).toEqual(palette.flatMap(b=>[0,Math.round(b.roughness!*255),Math.round(b.metallic!*255),255]));
  // Settings that are not colour carry over from the sources.
  expect([material.backFaceCulling,material.twoSidedLighting,material.maxSimultaneousLights]).toEqual([false,true,4]);
  scene.dispose();engine.dispose();
 });
 it('gives probe-reflective metals their own palette and leaves lamps, glass, glow and textures alone',()=>{
  const {engine,scene,steel,champagne,meshes}=street();
  const lamp=colour(scene,'V3 lamp warm','#ffffff',.5),glass=colour(scene,'V3 frosted glass','#dfe8ec',.1);
  const glow=colour(scene,'V3 sign 4','#e04a3a',.4);glow.emissiveColor.set(.6,.1,.05);
  const textured=colour(scene,'V3 wall','#c0b8a8',.8);textured.albedoTexture=new Texture(null,scene);
  const extra=[part(scene,'MD 00 frame b',steel,-7,4),part(scene,'MD 00 trim b',champagne,-7.5,5),
   part(scene,'MD 00 lamp a',lamp,-6,6),part(scene,'MD 00 lamp b',lamp,-6,7),part(scene,'MD 00 pane a',glass,-6,8),part(scene,'MD 00 pane b',glass,-6,9),
   part(scene,'MD 00 sign a',glow,-6,10),part(scene,'MD 00 sign b',glow,-6,11),part(scene,'MD 00 wall a',textured,-6,12),part(scene,'MD 00 wall b',textured,-6,13),
   part(scene,'Street pole a',steel,0,1),part(scene,'Street pole b',steel,0,2)];
  const merge=mergeBuildingColours(scene,[...meshes,...extra],{building,reflective:m=>/^V3 (steel|champagne)$/.test(m.name)});
  // Books (plain) and steel+champagne (reflective) merge per shop; nothing else does.
  expect(merge.meshes.map(m=>[m.metadata.buildingMerge.sources,merge.reflective.includes(m.material as PBRMaterial)])).toEqual([[3,false],[2,false],[4,true]]);
  expect(merge.sources.some(m=>/lamp|pane|sign|wall|Street/.test(m.name))).toBe(false);
  expect(merge.reflective.length).toBe(1);
  expect(texels(merge.textures[3])).toEqual([steel,champagne].flatMap(b=>[0,Math.round(b.roughness!*255),Math.round(b.metallic!*255),255]));
  scene.dispose();engine.dispose();
 });
 it('keeps sources the scene changes later and those lit by different lights apart, and carries light lists over',()=>{
  const {engine,scene,books,meshes}=street();
  const kept=mergeBuildingColours(scene,meshes,{building,keep:m=>m===books[1]});
  // Without books 1, shop 00 has four colour meshes left and shop 01 two.
  expect(kept.meshes.map(m=>m.metadata.buildingMerge)).toEqual([{building:'00',sources:4},{building:'01',sources:2}]);
  expect(kept.sources.some(m=>m.material===books[1])).toBe(false);
  for(const m of kept.meshes)m.dispose();for(const t of kept.textures)t.dispose();for(const m of kept.materials)m.dispose();
  // A shop light that reaches only two parts of shop 00: those merge together and keep the light.
  const light=new PointLight('MD 00 shop light',new Vector3(-6,2,3),scene);
  light.includedOnlyMeshes.push(meshes[0],meshes[1]);
  const lit=mergeBuildingColours(scene,meshes,{building});
  const shop00=lit.meshes.filter(m=>m.metadata.buildingMerge.building==='00');
  expect(shop00.map(m=>m.metadata.buildingMerge.sources).sort()).toEqual([2,3]);
  expect(light.includedOnlyMeshes.filter(m=>shop00.includes(m as Mesh)).length).toBe(1);
  scene.dispose();engine.dispose();
 });
 it('merges only when the scene restores its own plugins, and keeps Babylon\'s PBR plugin settings',()=>{
  class ScenePlugin extends MaterialPluginBase{constructor(material:PBRMaterial){super(material,'Scene plugin',200,{});this._enable(true);}getClassName(){return 'ScenePlugin';}}
  const {engine,scene,books,steel,champagne,meshes}=street();
  for(const m of [...books,steel,champagne]){new ScenePlugin(m);m.clearCoat.isEnabled=true;m.clearCoat.intensity=.4;}
  expect(mergeBuildingColours(scene,meshes,{building}).meshes).toEqual([]);
  const restored=mergeBuildingColours(scene,meshes,{building,prepare:m=>{new ScenePlugin(m);}});
  expect(restored.meshes.length).toBe(2);
  expect(restored.materials[0].pluginManager?.getPlugin('Scene plugin')).toBeTruthy();
  // Babylon's own PBR plugins keep their settings.
  expect([restored.materials[0].clearCoat.isEnabled,restored.materials[0].clearCoat.intensity]).toEqual([true,.4]);
  scene.dispose();engine.dispose();
 });
});
