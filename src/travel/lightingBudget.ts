import type {Scene} from '@babylonjs/core/scene';
/** Reserve uniform blocks for Scene, Material, Mesh, bones and environment on mobile GPUs. */
export function applyTravelLightBudget(scene:Scene){
 for(const material of scene.materials){const lit=material as typeof material&{maxSimultaneousLights?:number};if(typeof lit.maxSimultaneousLights==='number'&&lit.maxSimultaneousLights>4)lit.maxSimultaneousLights=4;}
}

/** Loaded props can add materials after the first frame; only visit those new materials. */
export function installTravelLightBudget(scene:Scene){
 const pending=new Set(scene.materials);
 let materialCount=-1;
 const added=scene.onNewMaterialAddedObservable.add(material=>pending.add(material));
 const before=scene.onBeforeRenderObservable.add(()=>{
  // Babylon announces material additions asynchronously. The length check also
  // covers a material used in the very next frame after it was constructed.
  if(scene.materials.length!==materialCount){materialCount=scene.materials.length;for(const material of scene.materials)pending.add(material);}
  if(!pending.size)return;
  for(const material of pending){
   const lit=material as typeof material&{maxSimultaneousLights?:number};
   if(typeof lit.maxSimultaneousLights==='number'&&lit.maxSimultaneousLights>4)lit.maxSimultaneousLights=4;
  }
  pending.clear();
 });
 scene.onDisposeObservable.addOnce(()=>{
  scene.onNewMaterialAddedObservable.remove(added);
  scene.onBeforeRenderObservable.remove(before);
  pending.clear();
 });
}
