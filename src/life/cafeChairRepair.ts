import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';

/** Both v5 GLBs retained two metal legs at the old aisle position. The
 * complete chair is already at z=-.03. Keep its four legs and the other
 * furniture sharing the black material, including the window stools. */
export function removeOldCafeLegs(meshes:readonly AbstractMesh[]){
  const frame=meshes.find(mesh=>mesh.name==='cafe_black');
  if(!(frame instanceof Mesh)||frame.subMeshes.length!==1)return;
  const vertices=frame.getVerticesData('position'),indices=frame.getIndices();
  if(!vertices||!indices)return;
  const transform=frame.computeWorldMatrix(true);
  const point=new Vector3();
  const obsolete=new Uint8Array(vertices.length/3);
  for(let i=0;i<vertices.length;i+=3){
    Vector3.TransformCoordinatesFromFloatsToRef(vertices[i],vertices[i+1],vertices[i+2],transform,point);
    if(Math.abs(point.x+.95)<.24&&Math.abs(point.z-.498)<.032&&point.y>.012&&point.y<.46)obsolete[i/3]=1;
  }
  const keep:number[]=[];
  for(let i=0;i<indices.length;i+=3){
    if(obsolete[indices[i]]&&obsolete[indices[i+1]]&&obsolete[indices[i+2]])continue;
    keep.push(indices[i],indices[i+1],indices[i+2]);
  }
  if(keep.length!==indices.length)frame.setIndices(keep);
}
