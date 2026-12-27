import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';

// Only authored boxes/tubes and explicitly oriented architecture surfaces.
// Leave legacy OSM extrusions, foliage and glass two-sided until their winding
// or thin-surface requirements have been verified separately.
const closedMaterials=new Set(['Bark','Cast limestone','Graphite powder coat','Brushed stainless','Aged bronze','Granite','Warm ceramic',
  'stoneTrim','bronze','wood','metal','slab','tactile','Facade cut stone','Facade joint','Facade bronze','Facade brass','Facade seal','Facade oak','Facade blind']);
export function configureExteriorCulling(material:PBRMaterial):void {
  if(!material.needAlphaBlending()&&(closedMaterials.has(material.name)||material.name.startsWith('ARCH ')||/^Facade limestone [0-3]$/.test(material.name)))material.backFaceCulling=true;
}
