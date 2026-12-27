import {expect,it} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {marinaFrontage} from '../src/travel/singapore/MarinaFrontage';

it('faces the exterior on every mapped edge without expanding the original building height',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=true;
 const meshes=marinaFrontage(scene);
 for(const mesh of meshes){
  const p=mesh.getVerticesData('position')!,n=mesh.getVerticesData('normal')!,indices=mesh.getIndices()!;
  for(let i=0;i<indices.length;i+=3){const [a,b,c]=[indices[i],indices[i+1],indices[i+2]].map(v=>Vector3.FromArray(p,v*3)),normal=Vector3.FromArray(n,indices[i]*3);expect(Vector3.Dot(Vector3.Cross(b.subtract(a),c.subtract(a)),normal)).toBeGreaterThan(0);}
  expect(mesh.getBoundingInfo().boundingBox.maximumWorld.y).toBeLessThanOrEqual(12);expect(mesh.isWorldMatrixFrozen).toBe(true);
 }
 scene.dispose();engine.dispose();
});
