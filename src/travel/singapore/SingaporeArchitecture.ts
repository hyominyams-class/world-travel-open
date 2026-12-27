import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {createReadableSign} from '../../life/readableSign';
import {translate,type Locale,type MessageKey} from '../../i18n';
/** Reusable upper-storey surfaces; walkable ground-floor reveals remain geometry.
 * The ornate material is an attributed photographic adaptation, not a survey. */
export class SingaporeArchitecture {
 readonly meshes:AbstractMesh[]=[];
 private labels:{texture:DynamicTexture;key:MessageKey}[]=[];
 private locale?:Locale;
 constructor(scene:Scene,base:AbstractMesh[],signs:{position:number[];kind:string}[]=[]){
  // The street slab ends at 72.5m, while mapped context buildings extend much
  // farther. Continue the non-walkable site beneath them so their foundations
  // never expose the sky from the ends and sides of the playable street.
  const paving=base.find(mesh=>mesh.material?.name==='SG paving')?.material;
  const context=base.filter(mesh=>/^SG OSM context |^SG Sultan /.test(mesh.name)&&mesh.getTotalVertices()>0);
  if(paving&&context.length){
   const extent={minX:-24,maxX:24,minZ:-72.5,maxZ:72.5};
   for(const mesh of context){mesh.computeWorldMatrix(true);const b=mesh.getBoundingInfo().boundingBox;extent.minX=Math.min(extent.minX,b.minimumWorld.x-30);extent.maxX=Math.max(extent.maxX,b.maximumWorld.x+30);extent.minZ=Math.min(extent.minZ,b.minimumWorld.z-30);extent.maxZ=Math.max(extent.maxZ,b.maximumWorld.z+30);}
   const strips=[
    [extent.minX,extent.maxX,extent.minZ,-72.5],
    [extent.minX,extent.maxX,72.5,extent.maxZ],
    [extent.minX,-24,-72.5,72.5],
    [24,extent.maxX,-72.5,72.5],
   ];
   for(const [index,[minX,maxX,minZ,maxZ]]of strips.entries()){
    if(maxX<=minX||maxZ<=minZ)continue;
    // "Site" excludes these horizontal receivers from the existing caster list.
    const ground=MeshBuilder.CreateGround('SG context ground Site '+index,{width:maxX-minX,height:maxZ-minZ},scene);
    ground.position.set((minX+maxX)/2,.02,(minZ+maxZ)/2);ground.material=paving;ground.receiveShadows=true;ground.isPickable=false;
    const positions=ground.getVerticesData('position');if(positions){const uv=[];for(let i=0;i<positions.length;i+=3)uv.push((positions[i]+ground.position.x)*.25,(positions[i+2]+ground.position.z)*.25);ground.setVerticesData('uv',uv);}
    ground.computeWorldMatrix(true);ground.freezeWorldMatrix();ground.doNotSyncBoundingInfo=true;this.meshes.push(ground);
   }
  }
  for(const mesh of base)if(/^SG (Shophouses|heritage details)/.test(mesh.name)&&/recessed windows|green shutters|louvres|window crown|pilasters|arched window crown|recessed relief panel|plaster rosette|sill brackets|stall windows|upper louvres/.test(mesh.name))mesh.setEnabled(false);
  const materials=['shophouse-facade','shophouse-simple'].map((id,i)=>{
   const m=new PBRMaterial('SG heritage photograph surface '+i,scene);m.albedoTexture=new Texture('/assets/singapore/textures/'+id+'-v1.webp',scene);m.albedoTexture.anisotropicFilteringLevel=8;m.roughness=.87;m.metallic=0;m.maxSimultaneousLights=4;return m;
  });
  for(let i=0;i<12;i++)for(const side of [-1,1]){
   const facade=MeshBuilder.CreatePlane('SG heritage upper facade '+side+' '+i,{width:9.95,height:5.25},scene);facade.position.set(side*9.71,6.075,-55+i*11);facade.rotation.y=side*Math.PI/2;facade.material=materials[(i+(side>0?1:0))%2];facade.isPickable=false;facade.receiveShadows=true;this.meshes.push(facade);
  }
  const labelMaterials=new Map<string,StandardMaterial>();
  for(const {position,kind} of signs){
   let material=labelMaterials.get(kind);
   if(!material){material=new StandardMaterial('SG street sign '+kind,scene);const texture=new DynamicTexture('SG sign '+kind,{width:512,height:160},scene,false);material.diffuseTexture=texture;material.emissiveColor=new Color3(.3,.3,.3);material.specularColor=Color3.Black();this.labels.push({texture,key:`travel.sg.shop.${kind}` as MessageKey});labelMaterials.set(kind,material);}
   const label=createReadableSign(scene,new Vector3(position[0],position[1],position[2]+.13),new Vector3(0,0,1),1.1,.42);label.material=material;this.meshes.push(label);
  }
  scene.onDisposeObservable.addOnce(()=>{for(const m of [...materials,...labelMaterials.values()])m.dispose(true,true);});
 }
 setLocale(locale:Locale){if(this.locale===locale)return;this.locale=locale;
  for(const {texture,key} of this.labels){const c=texture.getContext(),text=translate(locale,key);c.fillStyle='#173d37';c.fillRect(0,0,512,160);c.font='600 38px sans-serif';const size=Math.min(38,38*465/Math.max(1,c.measureText(text).width));c.font=`600 ${size}px sans-serif`;c.fillStyle='#f2ddaa';c.fillText(text,(512-c.measureText(text).width)/2,96);texture.update();}
 }
}
