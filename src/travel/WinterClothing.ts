import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {Scene} from '@babylonjs/core/scene';
import type {Color3} from '@babylonjs/core/Maths/math.color';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {playerAvatars,type PlayerAvatarId} from '../life/playerAvatar';
import {FirstPersonGarmentClip} from '../life/FirstPersonGarmentClip';

/** Separate clothing skins follow the provided avatar's existing transform nodes. */
export class WinterClothing {
 readonly meshes:AbstractMesh[]=[];
 readonly colors:Partial<Record<'coat'|'gloves',Color3>>={};
 private containers:AssetContainer[]=[];private roots:Partial<Record<'coat'|'gloves',TransformNode>>={};private dead=false;
 private clips:FirstPersonGarmentClip[]=[];
 ready=false;
 constructor(private scene:Scene,private avatar:PlayerAvatarId,private parent:TransformNode,private nodes:Map<string,TransformNode>,private shadows:ShadowGenerator,private assetRoot='/assets/travel/clothing',private kinds:readonly ('coat'|'gloves')[]=['coat','gloves']){}
 async load(){
  let packed:Partial<Record<'coat'|'gloves',{url:string}>>={};
  if(this.assetRoot==='/assets/rwanda/clothing'||this.assetRoot==='/assets/russia/clothing'){
   const response=await fetch(this.assetRoot+'/manifest.json');
   if(response.ok)packed=await response.json();
   else if(!import.meta.env.DEV||response.status!==404)throw Error('Unable to load clothing manifest: '+this.assetRoot);
  }
  if(this.dead)return;
  for(const kind of this.kinds){
   const c=await LoadAssetContainerAsync(packed[kind]?.url??`${this.assetRoot}/woman-${kind}.glb`,this.scene);
   if(this.dead){c.dispose();return;}
   c.addAllToScene();this.containers.push(c);
   const root=new TransformNode(`Player winter ${kind}`,this.scene);root.parent=this.parent;root.rotation.y=playerAvatars.woman.forwardYaw;
   for(const node of c.rootNodes)node.parent=root;
   for(const skeleton of c.skeletons)for(const bone of skeleton.bones){const node=this.nodes.get(bone.name.replace(/^mixamorig:/,''));if(node)bone.linkTransformNode(node);}
   for(const material of c.materials)if(material instanceof PBRMaterial){material.metallic=0;material.roughness=.92;material.backFaceCulling=false;material.emissiveColor.set(.025,.025,.025);material.maxSimultaneousLights=4;this.colors[kind]??=material.albedoColor.clone();this.clips.push(new FirstPersonGarmentClip(material,this.nodes,kind==='gloves'));}
   for(const mesh of c.meshes){mesh.isPickable=false;mesh.receiveShadows=true;mesh.alwaysSelectAsActiveMesh=true;if(mesh.getTotalVertices()){this.meshes.push(mesh);this.shadows.addShadowCaster(mesh,false);}}
   root.setEnabled(false);this.roots[kind]=root;
  }
  this.ready=true;
 }
 set(coat:boolean,gloves:boolean){this.roots.coat?.setEnabled(coat);this.roots.gloves?.setEnabled(gloves);}
 firstPersonRegion(mesh:AbstractMesh):'forearm'|'hand'|undefined {return this.roots.gloves&&mesh.isDescendantOf(this.roots.gloves)?'hand':this.roots.coat&&mesh.isDescendantOf(this.roots.coat)?'forearm':undefined;}
 setFirstPersonClip(enabled:boolean,sleeveReveal=1){for(const clip of this.clips){clip.fpClip=enabled;clip.sleeveReveal=sleeveReveal;}}
 dispose(){this.dead=true;for(const c of this.containers)c.dispose();for(const root of Object.values(this.roots))root.dispose();}
}
