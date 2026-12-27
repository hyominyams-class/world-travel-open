/** Isolated developer material booth on the real game's renderer and lighting. */
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { Scene } from '@babylonjs/core/scene';
import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import type { OutdoorEnvironment } from './outdoorEnvironment';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';

export async function architectureWorkshop(scene:Scene,camera:UniversalCamera,environment:OutdoorEnvironment,url:string){
  if(!import.meta.env.DEV)throw Error('Development booth only');
  const originals=scene.meshes.map(mesh=>({mesh,enabled:mesh.isEnabled(false)}));
  const sky=scene.getMeshByName('Atmospheric sky')!;
  const container=await LoadAssetContainerAsync(url,scene);container.addAllToScene();
  const bearing=Math.atan2(-.999,-.046),sample=url.includes('facade-sample');
  if(sample)for(const node of container.rootNodes)if(node instanceof TransformNode)node.rotation.y+=bearing;
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(const mesh of container.meshes)if(mesh.getTotalVertices()>0){mesh.computeWorldMatrix(true);const b=mesh.getBoundingInfo().boundingBox;minX=Math.min(minX,b.minimumWorld.x);maxX=Math.max(maxX,b.maximumWorld.x);minZ=Math.min(minZ,b.minimumWorld.z);maxZ=Math.max(maxZ,b.maximumWorld.z);}
  for(const node of container.rootNodes)if(node instanceof TransformNode)node.position.addInPlace(new Vector3(500-(minX+maxX)/2,.14,500-(minZ+maxZ)/2));
  const levels=container.transformNodes.filter(n=>/_LOD[012]$/.test(n.name));
  for(const level of levels)level.setEnabled(level.name.endsWith('_LOD0'));
  let minY=Infinity,maxY=-Infinity;
  for(const mesh of container.meshes)if(mesh.getTotalVertices()>0){mesh.computeWorldMatrix(true);const b=mesh.getBoundingInfo().boundingBox;minY=Math.min(minY,b.minimumWorld.y);maxY=Math.max(maxY,b.maximumWorld.y);}
  const centerY=(minY+maxY)/2;
  const emissions=container.materials.filter(m=>m instanceof PBRMaterial).map(m=>({material:m as PBRMaterial,color:(m as PBRMaterial).emissiveColor.clone()}));
  for(const {material} of emissions){material.maxSimultaneousLights=6;environment.attach(material);}
  const ground=MeshBuilder.CreateGround('Workshop ground',{width:120,height:120},scene);ground.position.set(500,.14,500);
  const mat=new PBRMaterial('Workshop neutral ground',scene);mat.albedoColor=new Color3(.32,.34,.32);mat.roughness=.95;environment.attach(mat);ground.material=mat;ground.receiveShadows=true;
  const sun=scene.getLightByName('Sun through windows') as DirectionalLight;
  const shadow=sun.getShadowGenerator() as ShadowGenerator;
  for(const mesh of container.meshes){mesh.receiveShadows=true;if(mesh.getTotalVertices()>0&&!mesh.material?.needAlphaBlending())shadow.addShadowCaster(mesh,false);}
  let distance=15,angle=0;
  const observer=scene.onBeforeRenderObservable.add(()=>{
    for(const {mesh} of originals)if(mesh!==sky)mesh.setEnabled(false);
    camera.position.set(500+Math.sin(bearing+angle)*distance,centerY,500+Math.cos(bearing+angle)*distance);camera.setTarget(new Vector3(500,centerY,500));
    sky.position.copyFrom(camera.position);sun.position.copyFrom(camera.position.subtract(sun.direction.scale(150)));
    for(const e of emissions)e.material.emissiveColor=e.color.scale(environment.weights.z);
  });
  return {
    view(metres:number,radians:number){distance=metres;angle=radians;},
    level(index:number){for(const node of levels)node.setEnabled(node.name.endsWith('_LOD'+index));},
    meshes:container.meshes,
    dispose(){scene.onBeforeRenderObservable.remove(observer);for(const {mesh,enabled} of originals)mesh.setEnabled(enabled);container.dispose();ground.dispose();mat.dispose();},
  };
}
