import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { libraryRainSample } from './libraryWeather';

/** A bounded extraction of the plaza, sharing the exterior source and weather clock.
 * The compact room remains an authored interior, connected by the existing portal.
 */
export class LibraryExterior {
  private cutaway = false;
  private splashPaths=Array.from({length:32},()=>Array.from({length:5},()=>new Vector3()));
  private splashes;
  private facade;
  private constructor(scene:Scene,readonly container:AssetContainer){
    this.facade=container.meshes.filter(m=>m.name.startsWith('Library exterior facade '));
    // The room owns its window reveals; never overlay a second, differently sized frame.
    for(const mesh of container.meshes.filter(m=>m.name.startsWith('Library window surround ')))mesh.setEnabled(false);
    for(const mesh of container.meshes){mesh.isPickable=false;mesh.receiveShadows=true;}
    for(const mesh of this.facade)mesh.setEnabled(false);
    this.splashes=MeshBuilder.CreateLineSystem('Library rain ground splashes',{lines:this.splashPaths,updatable:true},scene);
    this.splashes.color=new Color3(.66,.74,.76);this.splashes.isPickable=false;
  }
  static async create(scene:Scene,isDead:()=>boolean){
    const container=await LoadAssetContainerAsync('/assets/life/library-exterior-v1/library-exterior.glb',scene);
    if(isDead()){container.dispose();return undefined;}
    container.addAllToScene();return new LibraryExterior(scene,container);
  }
  setExteriorShot(exterior:boolean){
    if(exterior===this.cutaway)return;
    this.cutaway=exterior;
    for(const mesh of this.facade)mesh.setEnabled(exterior);

  }
  updateRain(lines:Vector3[][],elapsed:number,amount:number){
    for(let i=0;i<lines.length;i++){
      const p=libraryRainSample(i,elapsed,this.cutaway);
      lines[i][0].set(p.x,p.y,p.z);lines[i][1].set(p.x+.11,p.y-.56,p.z+.055);
    }
    this.splashes.setEnabled(amount>0);this.splashes.alpha=.32*amount;
    if(amount<=0)return;
    for(let i=0;i<this.splashPaths.length;i++){
      const p=libraryRainSample(i*5,elapsed,this.cutaway),phase=(elapsed*1.7+i*.317)%1;
      const r=.025+phase*.105,y=p.floor+.012+(1-phase)*.035;
      const points=this.splashPaths[i];
      points[0].set(p.x-r,y,p.z);points[1].set(p.x,y+.025*(1-phase),p.z-r);
      points[2].set(p.x+r,y,p.z);points[3].set(p.x,y,p.z+r);points[4].copyFrom(points[0]);
    }
    MeshBuilder.CreateLineSystem('Library rain ground splashes',{lines:this.splashPaths,instance:this.splashes});
  }
  dispose(){this.splashes.dispose();this.container.dispose();}
}
