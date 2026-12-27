import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { NavWorld } from './navigation';
import { groundHeight } from './navigation';
import { sceneryLayout } from './sceneryLayout';

/** The loader splits tree primitives by material. Register original high-detail
 * bark, including models not enabled until their first LOD evaluation. The live
 * camera predicate still ignores disabled meshes; leaves never enter this set. */
export function forestBarkCameraMeshes(sources:readonly AbstractMesh[]):AbstractMesh[]{
 return sources.filter(source=>source.getTotalVertices()>0&&!/LOD[12](?:\b|_)/i.test(source.name)&&/\bbark\b/i.test(source.material?.name??'')&&!source.material?.needAlphaBlending());
}

/** Camera-only solids. The navigation footprints are already authoritative for
 * buildings; ray-testing the city-wide window batches wastes hundreds of thousands
 * of triangle tests and can let the camera pass through a window aperture.
 */
export function cityhallCameraColliders(scene:Scene,world:NavWorld,place:'cityhall'|'gangnam'|'eg_giza'='cityhall',heights:Readonly<Record<string,number>>={}):Mesh[]{
  const meshes:Mesh[]=[],placements=place==='cityhall'?sceneryLayout('cityhall'):[];
  // Ray intersection needs a triangle material even though these solids never render.
  const material=new StandardMaterial('Camera collision triangles',scene);
  const heightByAsset:Record<string,number>={'park-bench':1.04,'backless-bench':.49,'park-light':4.8,bollard:.84,'litter-bin':1.05,'planted-trough':1.45,'round-planter':1.25,'fan-leaf-tree':5.8,'multi-stem-tree':4.5,'heritage-window':3};
  const make=(name:string,x:number,z:number,width:number,depth:number,height:number,yaw=0)=>{
    const m=MeshBuilder.CreateBox('Camera proxy '+name,{width,depth,height},scene);
    m.position.set(x,groundHeight(world,z,x)+height/2,z);m.rotation.y=yaw;
    m.material=material;m.layerMask=0;m.isPickable=false;m.metadata={role:'camera_collision'};m.computeWorldMatrix(true);m.freezeWorldMatrix();m.doNotSyncBoundingInfo=true;meshes.push(m);
  };
  for(const [i,r] of world.colliders.entries()){
    const placement=placements.find(p=>Math.hypot(p.x-r.x,p.z-r.z)<.04);
    const max=Math.max(r.width,r.depth),min=Math.min(r.width,r.depth);
    const root=placement?scene.transformNodes.find(n=>n.metadata?.assetId===placement.asset&&Math.hypot(n.position.x-r.x,n.position.z-r.z)<.04):undefined;
    const bounds=root?.getHierarchyBoundingVectors(true,m=>typeof m.getTotalVertices==='function'&&m.getTotalVertices()>0);
    const measured=bounds?bounds.max.y-groundHeight(world,r.z,r.x):undefined;
    const desertHeight=r.z>58&&r.z<76&&r.x>14&&r.x<27?3.05:r.x===31&&r.z===59?.9:r.z<115&&r.z>99&&r.x>91&&r.x<109?3.1:max<1?.9:max>5?2.5:1.2;
    const height=place==='eg_giza'?desertHeight:measured??(placement?(heightByAsset[placement.asset]??1.5)*(placement.scale??1):max>10?40:max>3?4:min<.9&&max>1.1?1.12:max<.7?6:1.5);
    make(String(i),r.x,r.z,r.width,r.depth,height);
  }
  for(const polygon of world.collisionPolygons){
    const ring=polygon.ring;
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
      if(length<.001)continue;
      make(polygon.id+'-'+i,(a[0]+b[0])/2,(a[1]+b[1])/2,length,.06,heights[polygon.id]??22,-Math.atan2(dz,dx));
    }
  }
  return meshes;
}

/** The room bounds already keep the follow camera inside. Use the same simple
 * furniture footprints as walking collision so a camera ray never traverses
 * the cafe's large merged cement/wood meshes or the observatory skyline.
 */
export function indoorCameraColliders(scene:Scene,world:NavWorld,place:'cafe'|'observatory'):Mesh[]{
  const material=new StandardMaterial('Indoor camera collision triangles',scene);
  return world.colliders.map((rect,index)=>{
    const height=place==='observatory'?1.2:
      rect.x<-3.3||rect.z<-4.1?3.1:
      rect.x>1.6&&rect.depth>3?1.35:1.05;
    const mesh=MeshBuilder.CreateBox(`Camera proxy ${place} ${index}`,{width:rect.width,depth:rect.depth,height},scene);
    mesh.position.set(rect.x,groundHeight(world,rect.z,rect.x)+height/2,rect.z);
    mesh.material=material;mesh.layerMask=0;mesh.isPickable=false;
    mesh.metadata={role:'camera_collision'};
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();mesh.doNotSyncBoundingInfo=true;
    return mesh;
  });
}

/** Compact camera-only bounds for dense foliage; no per-leaf triangle raycasts. */
export function foliageCameraColliders(scene:Scene,meshes:readonly AbstractMesh[]):Mesh[]{
 const material=new StandardMaterial('Foliage camera collision triangles',scene);
 return meshes.filter(m=>m.getTotalVertices()>0&&/tree|shrub/i.test(m.name)&&/leaf|foliage|crown|canopy/i.test(m.name.split('__').at(-1)??'')&&!/bark|trunk/i.test(m.name.split('__').at(-1)??'')).map((source,index)=>{
  source.computeWorldMatrix(true);const bounds=source.getBoundingInfo().boundingBox,size=bounds.maximumWorld.subtract(bounds.minimumWorld);
  const mesh=MeshBuilder.CreateBox(`Camera foliage ${index}`,{width:size.x+.3,height:size.y+.3,depth:size.z+.3},scene);
  mesh.position.copyFrom(bounds.centerWorld);mesh.material=material;mesh.layerMask=0;mesh.isPickable=false;
  mesh.metadata={role:'camera_collision',foliage:true};mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();return mesh;
 });
}
