import {it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {captureMergedNormalSources,correctMergedNormals} from '../src/life/mergedNormals';

it('corrects nonuniform and mirrored source normals in merge order without changing uniform ranges',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 try{
  const scaled=MeshBuilder.CreateSphere('rotated nonuniform',{segments:6},scene),uniform=MeshBuilder.CreateBox('uniform',{},scene),mirrored=MeshBuilder.CreateSphere('mirrored nonuniform',{segments:8},scene);
  scaled.position.set(2,3,4);scaled.rotation.set(.3,.7,-.2);scaled.scaling.set(2,.5,1.3);
  uniform.position.set(-4,2,1);uniform.rotation.set(.4,-.1,.6);uniform.scaling.setAll(2);
  mirrored.position.set(5,-2,3);mirrored.rotation.set(-.5,.2,.9);mirrored.scaling.set(-.4,1.7,.8);
  const sources=[scaled,uniform,mirrored],records=captureMergedNormalSources(sources),positions=sources.map(m=>Array.from(m.getVerticesData('position')!)),indices=sources.map(m=>Array.from(m.getIndices()!)),locals=records.map(r=>Array.from(r.normals!));
  const merged=Mesh.MergeMeshes(sources,true,true,undefined,false,false)!;expect(sources.every(m=>m.isDisposed())).toBe(true);
  const before=Array.from(merged.getVerticesData('normal')!),positionData=Array.from(merged.getVerticesData('position')!),indexData=Array.from(merged.getIndices()!);correctMergedNormals(merged,records);
  const normals=merged.getVerticesData('normal')!;let vertexOffset=0,indexOffset=0,changed=0;
  for(const [s,record]of records.entries()){
   const transform=record.world.clone().invert().transpose();
   for(let i=0;i<record.vertices*3;i+=3){
    const position=Vector3.TransformCoordinates(Vector3.FromArray(positions[s],i),record.world),at=vertexOffset*3+i;
    for(const [axis,value]of [position.x,position.y,position.z].entries())expect(Math.abs(positionData[at+axis]-value)).toBeLessThan(1e-5);
    if(s===1)expect(Array.from(normals.slice(at,at+3))).toEqual(before.slice(at,at+3));
    else{const expected=Vector3.TransformNormal(Vector3.FromArray(locals[s],i),transform).normalize();for(const [axis,value]of [expected.x,expected.y,expected.z].entries())expect(Math.abs(normals[at+axis]-value)).toBeLessThan(1e-5);if(Vector3.Distance(Vector3.FromArray(before,at).normalize(),expected)>1e-3)changed++;}
   }
   const expectedIndices=indices[s].map(i=>i+vertexOffset);if(record.world.determinant()<0)for(let i=0;i<expectedIndices.length;i+=3)[expectedIndices[i+1],expectedIndices[i+2]]=[expectedIndices[i+2],expectedIndices[i+1]];
   expect(indexData.slice(indexOffset,indexOffset+expectedIndices.length)).toEqual(expectedIndices);vertexOffset+=record.vertices;indexOffset+=expectedIndices.length;
   expect(Array.from(record.normals!)).toEqual(locals[s]);
  }
  expect(vertexOffset).toBe(merged.getTotalVertices());expect(changed).toBeGreaterThan(0);expect(merged.getVertexBuffer('normal')!.isUpdatable()).toBe(false);expect(Array.from(merged.getVerticesData('position')!)).toEqual(positionData);expect(Array.from(merged.getIndices()!)).toEqual(indexData);
 }finally{scene.dispose();engine.dispose();}
});
