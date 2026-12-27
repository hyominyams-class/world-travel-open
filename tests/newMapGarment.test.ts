import {describe,it,expect} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {Skeleton} from '@babylonjs/core/Bones/skeleton';
import {Bone} from '@babylonjs/core/Bones/bone';
import {Matrix} from '@babylonjs/core/Maths/math.vector';
import {GarmentBaseMask} from '../src/travel/newMaps/GarmentBaseMask';
import fs from 'node:fs';
import crypto from 'node:crypto';

describe('regional garment coverage without changing the supplied avatar',()=>{
 it('replaces only covered knit triangles, keeps face/hands/legs and restores the exact indices',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),mesh=new Mesh('avatar',scene),skeleton=new Skeleton('avatar','avatar',scene);
  for(const [i,name] of ['Spine','RightHand','Head'].entries())new Bone(name,skeleton,null,Matrix.Identity(),Matrix.Identity(),Matrix.Identity(),i);
  const data=new VertexData();data.positions=[];data.indices=[];data.matricesIndices=[];data.matricesWeights=[];
  for(const [i,[height,joint]] of [[1,0],[1.55,2],[1,1],[.3,0],[1.4,2]].entries()){
   for(const [x,z] of [[0,0],[.05,0],[0,.05]]){data.positions.push(x,height,z);data.matricesIndices.push(joint,0,0,0);data.matricesWeights.push(1,0,0,0);}
   data.indices.push(i*3,i*3+1,i*3+2);
  }
  // Imported GLB attributes use the GPU Float32 representation.
  data.positions=new Float32Array(data.positions);data.applyToMesh(mesh);mesh.skeleton=skeleton;
  const other=mesh.clone('shared-source')!,positions=Array.from(mesh.getVerticesData('position')!),original=Array.from(mesh.getIndices()!);
  const mask=new GarmentBaseMask([mesh]);expect(mask.removedTriangles).toBe(1);
  mask.set(true);const derived=other.clone('derived arm')!;mask.addMeshes([derived,derived]);
  expect(mask.removedTriangles).toBe(2);expect(Array.from(derived.getIndices()!)).toEqual(original.slice(3));
  for(let i=0;i<10;i++){mask.set(true);expect(Array.from(mesh.getIndices()!)).toEqual(original.slice(3));expect(Array.from(derived.getIndices()!)).toEqual(original.slice(3));expect(Array.from(other.getIndices()!)).toEqual(original);mask.set(false);expect(Array.from(mesh.getIndices()!)).toEqual(original);expect(Array.from(derived.getIndices()!)).toEqual(original);}
  expect(Array.from(mesh.getVerticesData('position')!)).toEqual(positions);mask.dispose();scene.dispose();engine.dispose();
 });
 it.skipIf(!fs.existsSync('public/assets/rwanda/clothing/woman-coat.glb'))('retains the original source hash and rejects the earlier metre-long thickness spikes',()=>{
  const ledger=JSON.parse(fs.readFileSync('data/sources/new-map-clothing-v1.json','utf8'));
  for(const row of ledger.items){
   expect(crypto.createHash('sha256').update(fs.readFileSync(row.source)).digest('hex')).toBe(row.sourceSha256);
   const bytes=fs.readFileSync(row.runtime),gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
   for(const mesh of gltf.meshes)for(const primitive of mesh.primitives){const a=gltf.accessors[primitive.attributes.POSITION];expect(Math.max(...a.max.map(Math.abs),...a.min.map(Math.abs))).toBeLessThan(2);}
  }
 });
});
