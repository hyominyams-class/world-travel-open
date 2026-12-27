import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {TransformNode} from '@babylonjs/core/Meshes/transformNode';
/** A garment can share the Travel prefix, but must never shorten its owner's camera. */
export function travelCameraBlockers(meshes:AbstractMesh[],avatarMeshes:AbstractMesh[],avatarRoot:TransformNode,movableRoots:TransformNode[]){
 return meshes.filter(m=>m.name.startsWith('Travel ')&&!avatarMeshes.includes(m)&&!m.isDescendantOf(avatarRoot)&&!movableRoots.some(root=>m.isDescendantOf(root))&&!/destination|crosswalk|water stream|artwork|vapor/.test(m.name));
}
