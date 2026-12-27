import type {Scene} from '@babylonjs/core/scene';
import type {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {Light} from '@babylonjs/core/Lights/light';

/** Scene light insertion pushes through InstancedMesh.lightSources, but its
 * resync hook is a no-op. Refresh the container template after actor-only fill
 * inclusion lists have been assigned. No work runs every frame.
 */
export function syncSharedSceneryLights(scene:Scene,sources:readonly Mesh[]):()=>void{
 const templates=[...new Set(sources)];if(!templates.length)return ()=>{};
 let disposed=false,pending=false;const enabled=new Map<Light,()=>void>();
 const synchronize=()=>{if(disposed||scene.isDisposed)return;for(const mesh of templates)if(!mesh.isDisposed())mesh._resyncLightSources();scene.onBeforeRenderObservable.remove(initial);};
 const schedule=()=>{if(disposed||pending)return;pending=true;queueMicrotask(()=>{pending=false;synchronize();});};
 const observe=(light:Light)=>{if(enabled.has(light))return;const observer=light.onEnabledStateChangedObservable.add(schedule);enabled.set(light,()=>light.onEnabledStateChangedObservable.remove(observer));};
 for(const light of scene.lights)observe(light);
 const initial=scene.onBeforeRenderObservable.addOnce(synchronize);
 const added=scene.onNewLightAddedObservable.add(light=>{observe(light);schedule();});
 const removed=scene.onLightRemovedObservable.add(light=>{enabled.get(light)?.();enabled.delete(light);schedule();});
 const remove=()=>{if(disposed)return;disposed=true;scene.onBeforeRenderObservable.remove(initial);scene.onNewLightAddedObservable.remove(added);scene.onLightRemovedObservable.remove(removed);for(const stop of enabled.values())stop();enabled.clear();scene.onDisposeObservable.remove(onDispose);};
 const onDispose=scene.onDisposeObservable.addOnce(remove);return remove;
}
