import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
export interface GizaPyramidLodSpec{match:string;levels:{url:string;distance:number}[]}
/** Bounding-centre distance keeps the photographic viewpoint on the full mesh. */
export async function attachGizaPyramidLods(scene:Scene,world:AbstractMesh[],spec:GizaPyramidLodSpec,isDead:()=>boolean){
 const high=world.filter(m=>m.name.startsWith(spec.match)&&m instanceof Mesh&&m.getTotalVertices()>0)as Mesh[];
 for(const level of spec.levels){
  const c=await LoadAssetContainerAsync(level.url,scene);if(isDead()){c.dispose();return;}c.addAllToScene();scene.onDisposeObservable.addOnce(()=>c.dispose());
  const lows=c.meshes.filter(m=>m instanceof Mesh&&m.getTotalVertices()>0)as Mesh[];
  if(lows.length!==high.length)throw Error('Khufu LOD primitive layout mismatch');
  for(let i=0;i<high.length;i++){lows[i].material=high[i].material;lows[i].isPickable=false;lows[i].receiveShadows=true;high[i].addLODLevel(level.distance,lows[i]);}
 }
}
