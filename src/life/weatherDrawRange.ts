import type {Mesh} from '@babylonjs/core/Meshes/mesh';
/** Changing a global submesh to a partial range requires its own bounding info. */
export function setWeatherDrawCount(mesh:Mesh,count:number):void{
 const sub=mesh.subMeshes?.[0];if(!sub)return;
 const next=Math.max(1,Math.min(mesh.getTotalIndices(),Math.floor(count)));
 if(sub.indexCount===next)return;
 sub.indexCount=next;
 sub.refreshBoundingInfo();
}
