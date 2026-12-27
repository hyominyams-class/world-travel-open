import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { lawnBladeGeometry, lawnTiles } from './lawnGeometry';
import { insidePolygon } from '../world/cityhallGeometry';
import { groundHeight, type NavWorld } from './navigation';
import { sceneryLayout, plantedBedCenters, plantedBedRadius, type SceneryId, type SceneryPlacement } from './sceneryLayout';
import type { Place } from './state';
import {AutumnFoliage} from './AutumnFoliage';
import {SceneryMeshLods,type SceneryLodFamily,type SceneryIndexLodFamily} from './SceneryMeshLods';
import {matchesSceneryDigest} from './sceneryIndexLod';
import sceneryLodManifest from './sceneryLods.generated.json';
const lodFamilies:Partial<Record<SceneryId,SceneryLodFamily>>=sceneryLodManifest.families;

export class SceneryKit {
  readonly meshes:AbstractMesh[]=[];
  readonly usedAssets=new Set<SceneryId>();
  readonly placements:SceneryPlacement[];
  private containers:AssetContainer[]=[];
  private roots:{root:TransformNode;radius:number}[]=[];
  private materials=new Map<string,PBRMaterial>();
  private lastCheck=-1;
  private leafEffects:AutumnFoliage[]=[];
  private seasonalLeaves:AbstractMesh[]=[];
  private lastSeason='';
  private leafLitter?:Mesh;
  readonly geometryLods:SceneryMeshLods;
  private constructor(private scene:Scene,private world:NavWorld,private place:Place){this.placements=sceneryLayout(place);this.geometryLods=new SceneryMeshLods(scene,{deferLoading:true});}

  static async create(scene:Scene,place:Place,world:NavWorld,baseMeshes:AbstractMesh[],shadow:ShadowGenerator,isDead:()=>boolean,assetOverrides:Partial<Record<SceneryId,string>>={},lodOverrides:Partial<Record<SceneryId,string>>={},indexLods:Partial<Record<SceneryId,SceneryIndexLodFamily>>={},extraPlacements:readonly SceneryPlacement[]=[]):Promise<SceneryKit>{
    const kit=new SceneryKit(scene,world,place);
    kit.placements.push(...extraPlacements);
    try {
      if(place==='namsan'&&!baseMeshes.some(m=>m.name.includes('NamsanLeaf'))) {
        const nearTrees=world.colliders.filter(p=>Math.abs(p.width-.42)<.001&&Math.abs(p.depth-.42)<.001&&p.z>=109&&p.z<=151);
        nearTrees.forEach((p,i)=>kit.placements.push({asset:i%2?'multi-stem-tree':'fan-leaf-tree',x:p.x,z:p.z,scale:i%2?1.55:1.4,radius:70}));
        for(const mesh of baseMeshes)if(mesh.name==='namsan_Bark'||/^namsan_DECIDUOUS_LEAVES_[0-4]$/.test(mesh.name)){
          mesh.metadata={...mesh.metadata,replacedBySceneryKit:true};mesh.setEnabled(false);
        }
      }
      const assets=new Set(kit.placements.map(p=>p.asset));
      if(place==='cityhall')assets.add('turf-patch');
      for(const asset of assets) {
        if(isDead())break;
        let family=!assetOverrides[asset]&&!lodOverrides[asset]?(indexLods[asset]??lodFamilies[asset]):undefined;
        const url=assetOverrides[asset]??(family?`${family.sourceUrl}?v=${family.sha256}`:`/assets/scenery-kit-v1/${asset}.glb`);
        let source:AssetContainer;
        if(family?.indexBuffer){
          // The indices reference vertices in this exact GLB. Keep the source
          // playable if the delivered GLB differs from the manifest.
          const response=await fetch(url);
          if(!response.ok)throw Error(`Scenery HTTP ${response.status}: ${url}`);
          const bytes=await response.arrayBuffer();
          if(isDead())break;
          const verified=await matchesSceneryDigest(bytes,family.sha256).catch(()=>false);
          if(isDead())break;
          if(!verified)family=undefined;
          source=await LoadAssetContainerAsync(new Uint8Array(bytes),scene,{pluginExtension:'.glb',rootUrl:url.slice(0,url.lastIndexOf('/')+1)});
        }else source=await LoadAssetContainerAsync(url,scene);
        kit.containers.push(source);
        const familyInstances:AbstractMesh[]=[];
        const distantPrototypes=new Map<string,Mesh>();
        if(isDead())break;
        for(const mesh of source.meshes)mesh.receiveShadows=true;
        for(const material of [...source.materials])if(material instanceof PBRMaterial) {
          const shared=kit.materials.get(material.name);
          if(shared) {
            for(const mesh of source.meshes)if(mesh.material===material)mesh.material=shared;
            const textures=material.getActiveTextures();material.dispose(false,false);
            source.materials.splice(source.materials.indexOf(material),1);
            for(const texture of textures)if(![...kit.materials.values()].some(m=>m.getActiveTextures().includes(texture)))texture.dispose();
          } else {material.maxSimultaneousLights=6;for(const texture of material.getActiveTextures())texture.anisotropicFilteringLevel=8;kit.materials.set(material.name,material);if(material.name.startsWith('Leaf'))kit.leafEffects.push(new AutumnFoliage(material,material.name.includes('Namsan')?Color3.FromHexString(material.name.includes('Gold')?'#efb13e':'#e36c25').toLinearSpace():undefined));}
        }
        if(lodOverrides[asset]){
          const distant=await LoadAssetContainerAsync(lodOverrides[asset]!,scene);kit.containers.push(distant);
          if(isDead())break;
          for(const mesh of distant.meshes)if(mesh instanceof Mesh&&mesh.getTotalVertices()>0){
            const original=source.meshes.find(m=>m instanceof Mesh&&m.material?.name===mesh.material?.name) as Mesh|undefined;
            if(original){
              mesh.material=original.material;mesh.receiveShadows=true;original.addLODLevel(42,mesh);
              const prototype=new Mesh('Shared tree background '+asset,scene);mesh.geometry?.applyToMesh(prototype);prototype.material=original.material;prototype.setEnabled(false);distantPrototypes.set(original.material!.name,prototype);kit.meshes.push(prototype);
            }
          }
        }
        if(asset==='turf-patch') {
          const lawn=world.navObstacles?.find(v=>'ring'in v);
          const original=source.meshes.find(m=>m instanceof Mesh&&m.material?.name==='Grass') as Mesh|undefined;
          if(lawn&&'ring'in lawn&&original){
            const data=VertexData.ExtractFromMesh(original);
            const shared=new Mesh('Uniform lawn blade source',scene);lawnBladeGeometry(data).applyToMesh(shared);shared.material=original.material;shared.receiveShadows=true;shared.setEnabled(false);
            const distant=new Mesh('Distant lawn blade source',scene);lawnBladeGeometry(data,()=>true,'distant').applyToMesh(distant);distant.material=original.material;distant.receiveShadows=true;
            shared.addLODLevel(18,distant);
            for(const {x,z,edge} of lawnTiles(lawn.ring)){
              let mesh:AbstractMesh;
              if(edge){
                const keep=(px:number,pz:number)=>insidePolygon({x:x+px,z:z+pz},lawn.ring);
                const trimmed=new Mesh('Boundary lawn blades',scene);lawnBladeGeometry(data,keep).applyToMesh(trimmed);trimmed.material=original.material;mesh=trimmed;
                const low=new Mesh('Distant boundary lawn blades',scene);lawnBladeGeometry(data,keep,'distant').applyToMesh(low);low.material=original.material;low.receiveShadows=true;low.isPickable=false;
                trimmed.addLODLevel(18,low);kit.meshes.push(low);
              }
              else mesh=shared.createInstance('Uniform lawn blades');
              mesh.position.set(x,.155,z);if(mesh instanceof Mesh)mesh.receiveShadows=true;mesh.isPickable=false;kit.meshes.push(mesh);
            }
            kit.meshes.push(shared,distant);kit.usedAssets.add(asset);
          }
        }
        for(const p of kit.placements.filter(p=>p.asset===asset)) {
          const name=`Scenery ${asset} ${kit.roots.length}`;
          const instances=source.instantiateModelsToScene(n=>`${name} ${n}`,false,{doNotInstantiate:false});
          const root=new TransformNode(name,scene);root.position.set(p.x,p.y??groundHeight(world,p.z,p.x),p.z);root.rotation.y=p.yaw??0;root.scaling.setAll(p.scale??1);
          root.metadata={assetId:asset,role:'scenery'};
          for(const node of instances.rootNodes)node.parent=root;
          if(p.distantOnly)for(const mesh of root.getChildMeshes()){
            const prototype=mesh.material?distantPrototypes.get(mesh.material.name):undefined;
            if(prototype){const low=prototype.createInstance(mesh.name+' distant');low.parent=mesh.parent;low.position.copyFrom(mesh.position);low.rotation.copyFrom(mesh.rotation);low.rotationQuaternion=mesh.rotationQuaternion?.clone()??null;low.scaling.copyFrom(mesh.scaling);mesh.dispose();}
          }
          const meshes=root.getChildMeshes();
          if(asset.includes('tree'))for(const mesh of meshes)if(mesh.material?.name.startsWith('Leaf'))kit.seasonalLeaves.push(mesh);
          familyInstances.push(...meshes);
          for(const mesh of meshes){
            mesh.isPickable=false;if(mesh instanceof Mesh)mesh.receiveShadows=true;
            if(asset==='turf-patch'&&mesh.material?.name==='Existing Higgsfield turf'){mesh.setEnabled(false);continue;}
            kit.meshes.push(mesh);
            // Shadow-map texels cannot resolve the tiny seed-head filaments.
            // The complete grass blades carry the plant silhouette instead.
            if(p.castShadow!==false&&!(place==='library'&&asset==='ornamental-grass')&&asset!=='turf-patch'&&!/Dry seed|Diffuser/.test(mesh.material?.name??''))shadow.addShadowCaster(mesh,false);
          }
          kit.roots.push({root,radius:p.radius??90});kit.usedAssets.add(asset);
        }
        if(family)kit.geometryLods.register(family,source,familyInstances);
      }
      if(isDead()){kit.dispose();return kit;}
      if(place==='namsan'){
        const positions:number[]=[],indices:number[]=[],colors:number[]=[],palette=[[.65,.17,.035],[.79,.49,.055],[.39,.065,.035],[.43,.37,.08]];
        const random=(n:number)=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v);};
        kit.placements.filter(p=>p.asset.includes('tree')).forEach((p,i)=>{for(let j=0;j<22;j++){
          const n=i*53+j,angle=random(n+3)*Math.PI*2,radius=.4+random(n+11)*2.2,x=p.x+Math.cos(angle)*radius,z=p.z+Math.sin(angle)*radius,y=groundHeight(world,z,x)+.016,base=positions.length/3,size=.06+random(n+17)*.045;
          for(const [dx,dz] of [[0,-1],[-.42,0],[0,1],[.42,0]]){positions.push(x+dx*size,y,z+dz*size);colors.push(...palette[n%4],1);}indices.push(base,base+1,base+2,base,base+2,base+3);
        }});
        const data=new VertexData();data.positions=positions;data.indices=indices;data.colors=colors;data.normals=[];VertexData.ComputeNormals(positions,indices,data.normals);
        const litter=new Mesh('Namsan autumn leaf litter',scene);data.applyToMesh(litter);litter.isPickable=false;litter.freezeWorldMatrix();
        const material=new PBRMaterial('Autumn fallen leaves',scene);material.albedoColor=Color3.White();material.roughness=1;material.backFaceCulling=false;material.maxSimultaneousLights=4;litter.material=material;litter.setEnabled(false);kit.leafLitter=litter;kit.meshes.push(litter);scene.onDisposeObservable.addOnce(()=>material.dispose());
      }
      if(place==='cityhall') {
        const soil=new PBRMaterial('Planting bed soil',scene);soil.albedoColor=new Color3(.16,.13,.085);soil.roughness=.98;
        for(const [x,z] of plantedBedCenters) {
          const rim=MeshBuilder.CreateCylinder('Landscaped stone edge',{diameter:plantedBedRadius*2,height:.085,tessellation:48},scene);rim.position.set(x+.6,world.floorY+.0425,z);rim.material=kit.materials.get('Cast limestone')??soil;rim.receiveShadows=true;rim.isPickable=false;
          const bed=MeshBuilder.CreateCylinder('Recessed planting soil',{diameter:plantedBedRadius*2-.23,height:.01,tessellation:48},scene);bed.position.set(x+.6,world.floorY+.082,z);bed.material=soil;bed.receiveShadows=true;bed.isPickable=false;
          kit.meshes.push(rim,bed);
        }
        for(const mesh of baseMeshes) {
          // The bronze batch contains only the old exterior clock's two bezels.
          if(mesh.name==='cityhall_quality_bronze')mesh.setEnabled(false);
          if(/(?:GEN_)?40_(?:bench|lamps|Bollards|Planters|PlanterSoil|Shrubs)|20_Clock(?:Face|Hands|Marks)|10_LawnBlades/i.test(mesh.name))mesh.setEnabled(false);
          if(/10_SeoulLawn/.test(mesh.name)) {
            const turf=kit.materials.get('Existing Higgsfield turf');
            if(turf){mesh.material=turf;if(mesh instanceof Mesh&&mesh.isVerticesDataPresent('uv')){const pos=mesh.getVerticesData('position'),uv=mesh.getVerticesData('uv');if(pos&&uv){const mapped=new Float32Array(uv.length);for(let i=0;i<mapped.length/2;i++){mapped[i*2]=pos[i*3]/.6;mapped[i*2+1]=pos[i*3+2]/.6;}mesh.setVerticesData('uv',mapped);}}}
          }
        }
      }
      return kit;
    }catch(error){kit.dispose();throw error;}
  }
  update(position:Vector3,seconds:number,season:string,photo=false):void {
    this.geometryLods.setPinned(photo);
    if(seconds-this.lastCheck<.25)return;this.lastCheck=seconds;
    for(const {root,radius} of this.roots) {
      const enabled=root.metadata?.assetId==='ornamental-grass'||Vector3.DistanceSquared(position,root.position)<radius*radius;
      if(root.isEnabled()!==enabled)root.setEnabled(enabled);
    }
    if(season!==this.lastSeason){
      this.lastSeason=season;
      for(const mesh of this.seasonalLeaves)mesh.setEnabled(season!=='winter');
      for(const effect of this.leafEffects)effect.amount=season==='autumn'?1:0;
      this.leafLitter?.setEnabled(season==='autumn');
      // Optional render copies follow the original leaf state immediately.
      this.geometryLods.update(true);
    }
  }
  dispose():void {this.geometryLods.dispose();for(const mesh of this.meshes)if(!mesh.isDisposed())mesh.dispose();for(const {root} of this.roots)root.dispose();for(const source of this.containers)source.dispose();this.roots=[];this.containers=[];this.seasonalLeaves=[];}
}
