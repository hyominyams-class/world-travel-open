import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {interiorSurface} from './interiorSurface';
import type {Scene} from '@babylonjs/core/scene';
import type {Place} from '../life/state';
import type {Rectangle} from '../world/cityhallGeometry';
import details from './interiors.generated.json';

type Detail = {url:string;colliders:Rectangle[]};
const places:Partial<Record<Place,Detail>>=details;

/** The mesh and its footprint must appear together. Leave the base route
 * usable when an optional furnishing pack is missing on an older cache. */
export async function loadInteriorDetails(scene:Scene,place:Place,dead:()=>boolean):Promise<Rectangle[]> {
  const spec=places[place];
  if(!spec)return [];
  try {
    const pack=await LoadAssetContainerAsync(spec.url,scene);
    if(dead()||scene.isDisposed){pack.dispose();return [];}
    const paint=interiorSurface(scene);
    paint.useLogarithmicDepth=place==='observatory';
    for(const mesh of pack.meshes){
      if(!mesh.getTotalVertices())continue;
      // GLTFLoader marks even solid RGBA colours as transparent. Drawing
      // the floor in that pass would paint over the chairs in the same mesh.
      mesh.hasVertexAlpha=false;
      mesh.material=paint;
      mesh.isPickable=false;
      mesh.freezeWorldMatrix();
    }
    pack.addAllToScene();
    return spec.colliders.map(rect=>({...rect}));
  } catch(error) {
    if(!dead())console.warn('Optional interior unavailable',place,error);
    return [];
  }
}
