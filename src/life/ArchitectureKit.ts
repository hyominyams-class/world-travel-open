import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {applyArchitectureNight,architectureLod,isArchitectureRole,type ArchitectureMaterialBinding,type ArchitectureRole} from './ArchitectureMaterials';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';

export interface ArchitectureAsset {
  materialRoles?:Record<string,ArchitectureRole>;nightEmissionScale?:number;
  static?:boolean;id:string;url:string;bounds:[number,number,number,number];lodDistances:[number,number];
}
/** Stable entity IDs and footprint coordinates, independent of locale and saves. */
export class ArchitectureKit {
  readonly meshes:AbstractMesh[]=[];
  readonly materialBindings:ArchitectureMaterialBinding[]=[];
  private entries:{asset:ArchitectureAsset;container:AssetContainer;levels:TransformNode[];active:number}[]=[];
  static async create(scene:Scene,assets:ArchitectureAsset[],isDead:()=>boolean):Promise<ArchitectureKit>{
    const kit=new ArchitectureKit();
    try{
      for(const asset of assets){
        if(isDead())break;
        const container=await LoadAssetContainerAsync(asset.url,scene);
        if(isDead()){container.dispose();break;}
        if(asset.materialRoles)for(const material of container.materials){
          if(!(material instanceof PBRMaterial))continue;
          const role=asset.materialRoles[material.name];
          if(!isArchitectureRole(role)){container.dispose();throw Error(`Missing material role: ${asset.id}/${material.name}`);}
          kit.materialBindings.push({material,role,buildingId:asset.id,emission:material.emissiveColor.clone(),nightScale:asset.nightEmissionScale??1});
        }
        container.addAllToScene();
        const levels=asset.static?[container.rootNodes[0] as TransformNode]:[0,1,2].map(i=>container.transformNodes.find(n=>n.name.endsWith('_LOD'+i)));
        if(levels.some(v=>!v)){container.dispose();throw Error('Architecture LOD hierarchy is incomplete');}
        for(const [i,node] of levels.entries())node!.setEnabled(i===(asset.static?0:1));
        kit.entries.push({asset,container,levels:levels as TransformNode[],active:asset.static?0:1});kit.meshes.push(...container.meshes);
      }
      return kit;
    }catch(error){kit.dispose();throw error;}
  }
  update(camera:Vector3):void {
    for(const entry of this.entries){
      if(entry.asset.static)continue;
      const [minX,maxX,minZ,maxZ]=entry.asset.bounds;
      const distance=Math.hypot(Math.max(minX-camera.x,0,camera.x-maxX),Math.max(minZ-camera.z,0,camera.z-maxZ));
      const next=architectureLod(distance,entry.active,entry.asset.lodDistances);
      if(next!==entry.active){entry.levels[entry.active].setEnabled(false);entry.levels[next].setEnabled(true);entry.active=next;}
    }
  }
  setNight(night:number){applyArchitectureNight(this.materialBindings,night);}
  get stats(){return this.entries.map(e=>({id:e.asset.id,lod:e.active}));}
  dispose():void{for(const entry of this.entries)entry.container.dispose();this.entries=[];this.materialBindings.length=0;this.meshes.length=0;}
}
