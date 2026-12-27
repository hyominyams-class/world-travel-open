import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { AssetContainer, InstantiatedEntries } from '@babylonjs/core/assetContainer';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { groundHeight, type NavWorld } from './navigation';
import { crowdRoutes, crowdTier, routeLengths, sampleCrowdRoute } from './crowdRoutes';

type Walker={root:TransformNode;entries:InstantiatedEntries;clip:AnimationGroup;route:number[][];lengths:number[];distance:number;speed:number;phase:number;poseAge:number;visible:boolean};

/** Shared geometry/materials, independent skeletons. This is not GPU-instanced skinning. */
export class PedestrianCrowd {
  private source?:AssetContainer;
  private walkers:Walker[]=[];
  private disposed=false;
  private constructor(private world:NavWorld){}
  static async create(scene:Scene,world:NavWorld,isDead:()=>boolean):Promise<PedestrianCrowd> {
    const crowd=new PedestrianCrowd(world);
    try {
      crowd.source=await LoadAssetContainerAsync('/assets/characters/meshy-man-casual-walk.glb',scene);
      if(isDead()){crowd.dispose();return crowd;}
      const routes=crowdRoutes(world);
      for(let i=0;i<6&&routes.length;i++) {
        const entries=crowd.source.instantiateModelsToScene(n=>`Pedestrian ${i} ${n}`,false,{doNotInstantiate:true});
        const root=new TransformNode(`Pedestrian ${i}`,scene);
        // Casual Walk faces local +X (including its animated hip rotation).
        // Align the asset with the route controller's +Z forward direction.
        const model=new TransformNode(`Pedestrian ${i} model`,scene);
        model.parent=root;model.rotation.y=-Math.PI/2;
        for(const n of entries.rootNodes)n.parent=model;
        for(const mesh of root.getChildMeshes()){mesh.isPickable=false;mesh.receiveShadows=true;mesh.alwaysSelectAsActiveMesh=true;}
        const clip=entries.animationGroups[0];
        if(!clip){entries.dispose();root.dispose();continue;}
        // Keep hip bob and rotation, remove horizontal root motion from the source clip.
        for(const targeted of clip.targetedAnimations)if(/Hips$/.test(targeted.target.name)&&targeted.animation.targetProperty==='position'){
          const animation=targeted.animation.clone();const keys=animation.getKeys();const first=keys[0].value as Vector3;
          animation.setKeys(keys.map(k=>({...k,value:new Vector3(first.x,(k.value as Vector3).y,first.z)})));
          targeted.animation=animation;
        }
        clip.start(true);clip.pause();
        const route=routes[i%routes.length],lengths=routeLengths(route);
        const walker={root,entries,clip,route,lengths,distance:lengths[lengths.length-1]*(i/6),speed:1.05+(i%3)*.09,phase:i*.19,poseAge:1,visible:false};
        root.setEnabled(false);crowd.walkers.push(walker);
      }
    }catch(error){crowd.dispose();throw error;}
    return crowd;
  }
  update(dt:number,viewer:Vector3,paused:boolean):void {
    if(this.disposed||paused)return;
    const step=Math.min(dt,.1);
    for(const w of this.walkers){
      w.distance+=step*w.speed;w.phase+=step*(w.speed/1.1);w.poseAge+=step;
      const p=sampleCrowdRoute(w.route,w.lengths,w.distance);
      const tier=crowdTier(Math.hypot(viewer.x-p.x,viewer.z-p.z),w.visible);
      if(tier==='hidden'){if(w.visible)w.root.setEnabled(false);w.visible=false;continue;}
      w.root.position.set(p.x,groundHeight(this.world,p.z,p.x),p.z);
      // Match the actual segment tangent; delayed yaw makes cornering look sideways.
      w.root.rotation.y=p.yaw;
      if(!w.visible){w.root.setEnabled(true);w.poseAge=1;}w.visible=true;
      if(w.poseAge>=(tier==='near'?1/30:1/10)){
        const span=w.clip.to-w.clip.from;
        const fps=w.clip.targetedAnimations[0].animation.framePerSecond;
        // Phase is elapsed seconds, not a fraction of this multi-stride clip.
        w.clip.goToFrame(w.clip.from+(w.phase*fps)%span);w.poseAge=0;
      }
    }
  }
  get stats(){return {total:this.walkers.length,visible:this.walkers.filter(w=>w.visible).length,modelLoads:this.source?1:0};}
  dispose():void {
    if(this.disposed)return;this.disposed=true;
    for(const w of this.walkers){w.entries.dispose();w.root.dispose();}
    this.walkers=[];this.source?.dispose();
  }
}
