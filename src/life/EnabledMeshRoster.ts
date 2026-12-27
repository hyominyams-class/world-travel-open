import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Scene} from '@babylonjs/core/scene';
import type {Observer} from '@babylonjs/core/Misc/observable';

interface MeshRosterOptions{renderOnly?:boolean;omitFromRender?:ReadonlySet<AbstractMesh>;}

/** Rebuild the default scene roster only when effective enabled state changes. */
export class EnabledMeshRoster {
 private readonly original;
 private readonly meshObservers=new Map<AbstractMesh,Observer<boolean>>();
 private readonly list:{data:AbstractMesh[];length:number}={data:[],length:0};
 private excludedFromRender=0;
 private evaluating=false;
 private readonly beforeEvaluation?:Observer<Scene>;
 private readonly afterEvaluation?:Observer<Scene>;
 private dirty=true;
 private count=-1;
 private calls=0;
 private rebuilds=0;
 private readonly removed;
 private readonly added;
 private readonly sceneDispose;
 private readonly markDirty=()=>{this.dirty=true;};
 private readonly getCandidates=()=>{
  const native=this.original.call(this.scene);
  // Custom providers retain their own spatial selection and ordering.
  if(native.data!==this.scene.meshes||(this.options.renderOnly&&!this.evaluating))return native;
  this.calls++;
  if(!this.dirty&&this.count===native.length)return this.list;
  this.dirty=false;this.count=native.length;this.rebuilds++;
  const data=this.list.data;data.length=0;this.excludedFromRender=0;
  for(let i=0;i<native.length;i++){
   const mesh=native.data[i];
   if(!this.meshObservers.has(mesh))this.meshObservers.set(mesh,mesh.onEffectiveEnabledStateChangedObservable.add(this.markDirty));
   if(!mesh.isEnabled())continue;
   if(this.options.omitFromRender?.has(mesh)){this.excludedFromRender++;continue;}
   data.push(mesh);
  }
  this.list.length=data.length;
  return this.list;
 };
 constructor(private readonly scene:Scene,private readonly options:MeshRosterOptions={}){
  this.original=scene.getActiveMeshCandidates;
  if(options.renderOnly){
   this.beforeEvaluation=scene.onBeforeActiveMeshesEvaluationObservable.add(()=>this.evaluating=true);
   this.afterEvaluation=scene.onAfterActiveMeshesEvaluationObservable.add(()=>this.evaluating=false);
  }
  this.removed=scene.onMeshRemovedObservable.add(mesh=>{
   const observer=this.meshObservers.get(mesh);
   if(observer){mesh.onEffectiveEnabledStateChangedObservable.remove(observer);this.meshObservers.delete(mesh);}
   this.dirty=true;
  });
  this.added=scene.onNewMeshAddedObservable.add(this.markDirty);
  this.sceneDispose=scene.onDisposeObservable.addOnce(()=>this.dispose());
  scene.getActiveMeshCandidates=this.getCandidates;
 }
 get stats(){return {calls:this.calls,rebuilds:this.rebuilds,tracked:this.meshObservers.size,selected:this.list.length,excludedFromRender:this.excludedFromRender};}
 dispose(){
  if(this.scene.getActiveMeshCandidates===this.getCandidates)this.scene.getActiveMeshCandidates=this.original;
  this.scene.onMeshRemovedObservable.remove(this.removed);
  this.scene.onNewMeshAddedObservable.remove(this.added);
  this.scene.onDisposeObservable.remove(this.sceneDispose);
  for(const [mesh,observer] of this.meshObservers)mesh.onEffectiveEnabledStateChangedObservable.remove(observer);
  if(this.beforeEvaluation)this.scene.onBeforeActiveMeshesEvaluationObservable.remove(this.beforeEvaluation);
  if(this.afterEvaluation)this.scene.onAfterActiveMeshesEvaluationObservable.remove(this.afterEvaluation);
  this.meshObservers.clear();this.list.data.length=0;this.list.length=0;
 }
}
