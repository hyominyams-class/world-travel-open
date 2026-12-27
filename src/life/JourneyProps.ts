import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Scene } from '@babylonjs/core/scene';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Place } from './state';
import { groundHeight, type NavWorld } from './navigation';

type Prop = {asset:string;x:number;z:number;y?:number;yaw?:number;scale?:number;autumnOnly?:boolean};
type PlacedProp={node:TransformNode;lod?:TransformNode;autumnOnly:boolean};
const layout:Partial<Record<Place,Prop[]>> = {
  library:[
    {asset:'reading-chair',x:-2.92,z:-1.5,yaw:-Math.PI/2},
    {asset:'reading-chair',x:-2.92,z:1.5,yaw:-Math.PI/2},
    {asset:'square-cushion',x:-4.77,z:1.15,y:.51,yaw:Math.PI/2},
    {asset:'lumbar-cushion',x:-4.77,z:-1.1,y:.51,yaw:Math.PI/2},
    {asset:'indoor-plant',x:4.6,z:-2.6},
    {asset:'umbrella-basket',x:1.3,z:3.95},
  ],
  cafe:[
    {asset:'square-cushion',x:-2.3,z:-4.47,y:.55},
    {asset:'lumbar-cushion',x:.35,z:-4.47,y:.55},
    {asset:'indoor-plant',x:-3.51,z:4.42,scale:.72},
    {asset:'ceramic-vase',x:-3.50,z:-.8,y:1.02},
    {asset:'salt-bread',x:2.62,z:-.4,y:1.10},
    {asset:'madeleine',x:2.63,z:-.65,y:1.10},
    {asset:'umbrella-basket',x:.98,z:4.37},
  ],
  namsan:[
    {asset:'hero-pine',x:9,z:122,scale:1.25},
    {asset:'hero-pine',x:24,z:171,scale:1.05,yaw:1.8},
    {asset:'hero-deciduous',x:21,z:143,autumnOnly:true},
    {asset:'hero-deciduous',x:-7,z:181,scale:1.1,yaw:2.1,autumnOnly:true},
    {asset:'low-shrub',x:9.8,z:124},
    {asset:'low-shrub',x:20.4,z:143.5,scale:.85},
    {asset:'granite-rock-a',x:8,z:122.7},
    {asset:'granite-rock-b',x:23.6,z:169,scale:1.2},
    {asset:'hero-pine',x:6.5,z:134,scale:.95,yaw:2.3},
    {asset:'hero-pine',x:23.8,z:154,scale:1.05,yaw:.8},
    {asset:'low-shrub',x:7.2,z:135,scale:.7},
    {asset:'low-shrub',x:24.1,z:156,scale:.8},
    {asset:'granite-rock-a',x:7.1,z:131.5,scale:.65,yaw:1.4},
    {asset:'granite-rock-b',x:19.8,z:140,scale:.7,yaw:2.4},
  ],
  myeongdong:[{asset:'low-shrub',x:3.2,z:9.4,scale:.7}],
};

/** Optional, per-place shared props. Loading failure never blocks the playable room. */
export class JourneyProps {
  readonly meshes:AbstractMesh[]=[];
  private sources:AssetContainer[]=[];
  private roots:PlacedProp[]=[];
  private pendingLods:{asset:string;placements:{prop:Prop;root:PlacedProp}[]}[]=[];
  private loadingLods?:Promise<void>;
  private capturePins=0;
  private photoPreview=false;
  private disposed=false;
  private constructor(private scene:Scene,private world:NavWorld,private activeShadow:()=>ShadowGenerator,private isDead:()=>boolean){}
  static async create(scene:Scene,place:Place,world:NavWorld,activeShadow:()=>ShadowGenerator,isDead:()=>boolean) {
    const kit=new JourneyProps(scene,world,activeShadow,isDead);
    for(const asset of new Set((layout[place]??[]).map(p=>p.asset))) {
      if(isDead())break;
      try {
        const source=await LoadAssetContainerAsync(`/assets/korea-props-v1/${asset}.glb`,scene);
        if(isDead()){source.dispose();break;}
        kit.sources.push(source);
        const placements:{prop:Prop;root:PlacedProp}[]=[];
        for(const p of (layout[place]??[]).filter(p=>p.asset===asset)) {
          const root={node:kit.instantiate(source,p,'near'),autumnOnly:!!p.autumnOnly};
          kit.roots.push(root);placements.push({prop:p,root});
        }
        if(asset.startsWith('hero-')||asset==='low-shrub')kit.pendingLods.push({asset,placements});
      } catch(error) {console.warn(`Optional journey prop ${asset} unavailable`,error);}
    }
    if(isDead())kit.dispose();
    return kit;
  }
  startLoadingLods(){return this.loadingLods??=this.loadLods();}
  private async loadLods(){
    for(const {asset,placements} of this.pendingLods){
      if(this.disposed||this.isDead())break;
      try{
        const source=await LoadAssetContainerAsync(`/assets/korea-props-v1/${asset}-lod.glb`,this.scene);
        if(this.disposed||this.isDead()){source.dispose();break;}
        this.sources.push(source);
        for(const {prop,root} of placements){
          root.lod=this.instantiate(source,prop,'far');
          root.lod.setEnabled(false);
        }
      }catch{ /* The full-detail original remains usable if the optional LOD is unavailable. */ }
    }
    this.pendingLods=[];
  }
  private instantiate(source:AssetContainer,prop:Prop,suffix:'near'|'far'){
    const name=`Journey ${prop.asset} ${suffix}`;
    for(const mesh of source.meshes)if(mesh instanceof Mesh)mesh.receiveShadows=true;
    const instances=source.instantiateModelsToScene(n=>`${name} ${n}`,false,{doNotInstantiate:false});
    const root=new TransformNode(name,this.scene);
    root.position.set(prop.x,prop.y??groundHeight(this.world,prop.z,prop.x),prop.z);root.rotation.y=prop.yaw??0;root.scaling.setAll(prop.scale??1);
    root.metadata={assetId:prop.asset,source:'meshy',revision:1};
    for(const node of instances.rootNodes)node.parent=root;
    const shadow=this.activeShadow();
    for(const mesh of root.getChildMeshes()){
      mesh.isPickable=false;
      if(mesh instanceof Mesh)mesh.freezeWorldMatrix();
      shadow.addShadowCaster(mesh,false);this.meshes.push(mesh);
    }
    return root;
  }
  holdOriginal(camera:Vector3,season:string):()=>void {
    this.capturePins++;
    this.update(camera,season);
    let held=true;
    return ()=>{
      if(!held)return;
      held=false;
      this.capturePins--;
      if(!this.capturePins)this.update(camera,season);
    };
  }
  update(camera:Vector3,season:string,photo=this.photoPreview) {
    this.photoPreview=photo;
    for(const {node,lod,autumnOnly} of this.roots) {
      const distance=VectorDistanceSquared(node.position,camera);
      const enabled=(!autumnOnly||season==='autumn')&&distance<120*120;
      const useLod=!photo&&this.capturePins===0&&!!lod&&distance>=24*24;
      node.setEnabled(enabled&&!useLod);
      lod?.setEnabled(enabled&&useLod);
    }
  }
  dispose() {
    if(this.disposed)return;
    this.disposed=true;this.pendingLods=[];
    for(const {node,lod} of this.roots){node.dispose();lod?.dispose();}
    for(const source of this.sources)source.dispose();
    this.roots=[];this.sources=[];this.meshes.length=0;
  }
}
function VectorDistanceSquared(a:Vector3,b:Vector3){return (a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;}
