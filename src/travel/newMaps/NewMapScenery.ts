import {regionalDetail} from './regionalDetail';
import {travelImage} from '../../life/travelLite';
import {KigaliLeafWind} from './KigaliLeafWind';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {regionalFoliageAtlas} from '../../life/foliageAtlasAssets';
import {applyBorrowedSceneryVertices} from '../../life/sceneryIndexLod';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector';
import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import {groundHeight,type NavWorld} from '../../life/navigation';
import type {Place} from '../../life/state';
import type {GraphicsQuality} from '../../life/graphicsQuality';
import {newMapPlanting,plantingBudget,type PlantKind,type Planting} from './planting';
import {gravelTextureFor} from './gravelTexture';

type Cell={levels:Mesh[];x:number;z:number;count:number;essential:number;lod:number;tree:boolean;casting:boolean;};
/** Crossed, bent textured sprays and actual branching. Geometry uses the scene's right-handed convention. */
function geometry(kind:PlantKind,detailed:boolean,rw:boolean,bark=false,variant=0){
 const positions:number[]=[],indices:number[]=[],uvs:number[]=[],colors:number[]=[];
 const vertex=(p:number[],uv:number[],shade=1)=>{positions.push(...p);uvs.push(...uv);colors.push(shade*(variant?.94:1),shade*(variant?1:.97),shade*.93,1);return positions.length/3-1;};
 const card=(x:number,y:number,z:number,w:number,h:number,yaw:number,pitch:number,tile:number,shade:number)=>{
  const matrix=Matrix.RotationYawPitchRoll(yaw,pitch,0),u0=(tile%2)*.5+.008,u1=u0+.484,v1=1-Math.floor(tile/2)*.5-.008,v0=v1-.484;
  const pts=[[-w/2,0,0],[w/2,0,0],[w/2,h,0],[-w/2,h,0]].map(p=>Vector3.TransformCoordinates(Vector3.FromArray(p),matrix).addInPlaceFromFloats(x,y,z).asArray());
  const start=positions.length/3;pts.forEach((p,i)=>vertex(p,[[u0,v0],[u1,v0],[u1,v1],[u0,v1]][i],shade));indices.push(start,start+1,start+2,start,start+2,start+3);
 };
 const branch=(a:number[],b:number[],radius:number)=>{
  const av=Vector3.FromArray(a),bv=Vector3.FromArray(b),axis=bv.subtract(av).normalize(),u=Vector3.Cross(axis,Math.abs(axis.y)<.9?Vector3.Up():Vector3.Right()).normalize(),v=Vector3.Cross(axis,u),n=detailed?7:5,start=positions.length/3;
  for(let row=0;row<2;row++)for(let i=0;i<n;i++){const angle=i*Math.PI*2/n;const p=(row?bv:av).add(u.scale(Math.cos(angle)*radius*(row?.6:1))).addInPlace(v.scale(Math.sin(angle)*radius*(row?.6:1)));vertex(p.asArray(),[i/n,row*Vector3.Distance(av,bv)*5]);}
  for(let i=0;i<n;i++){const j=(i+1)%n;indices.push(start+i,start+j,start+n+j,start+i,start+n+j,start+n+i);}
 };
 if(kind==='tree'){
  const spread=variant?.76:1.1,lean=variant?.075:-.025;
  if(bark){
   branch([0,0,0],[.012,.24,.004],.022);branch([.012,.24,.004],[lean*.45,.46,.015],.017);branch([lean*.45,.46,.015],[lean,.65,.025],.011);
   for(let j=0;j<7;j++){const a=j*2.399+variant*.8,end=[lean+Math.cos(a)*(.19+j%3*.035)*spread,.62+(j%3)*.085+variant*.06,Math.sin(a)*.23*spread];branch([lean*.4,.30+j*.037,.01],end,.009-j*.0004);branch(end,[end[0]*1.14,end[1]+.10,end[2]*1.14],.0038);}
  }else for(let j=0;j<(detailed?120:48);j++){const a=j*2.399+variant*.8,r=(.10+Math.sqrt((j%11)/11)*.34)*spread,y=.55+(j%7)*.045+variant*.10;card(lean+Math.cos(a)*r,y,Math.sin(a)*r,.38+(j%3)*.045,.32+(j%2)*.04,a,(j%5-2)*.31,j%(variant?3:4)===0?1:0,.76+(j%5)*.05);}
 }else if(kind==='rock'||kind==='snow'){
  const n=detailed?14:8,rings=detailed?5:3,r=kind==='snow'?1.4:.65,h=kind==='snow'?.20:.48,start=positions.length/3;
  for(let row=0;row<rings;row++){const elevation=row/rings*Math.PI/2;for(let i=0;i<n;i++){const a=i*Math.PI*2/n,variation=kind==='snow'?1:.87+.10*Math.sin(i*2.1)+.06*Math.cos(row+i*1.3);vertex([Math.cos(a)*Math.cos(elevation)*r*variation,Math.sin(elevation)*h-.025,Math.sin(a)*Math.cos(elevation)*r*variation],[i/n,row/rings]);}}
  const top=vertex([.06,h-.025,0],[.5,1]);
  for(let row=0;row<rings-1;row++)for(let i=0;i<n;i++){const a=start+row*n+i,b=start+(row+1)*n+i,c=start+(row+1)*n+(i+1)%n,d=start+row*n+(i+1)%n;indices.push(a,b,c,a,c,d);}
  for(let i=0;i<n;i++)indices.push(start+(rings-1)*n+i,top,start+(rings-1)*n+(i+1)%n);
 }else if(kind==='moss'){
  for(let j=0;j<(detailed?5:2);j++){const a=j*2.399;card(Math.cos(a)*.24,.025,Math.sin(a)*.24,.9,.8,a,-Math.PI/2,3,.85+j*.03);}
 }else{
  const tile=kind==='grass'?(rw?2:0):kind==='shrub'?(rw?1:2):kind==='potato'?3:1;
  const n=detailed?(kind==='shrub'?9:5):3,w=kind==='shrub'?1.15:kind==='grass'?1.35:.95,h=kind==='shrub'?1.15:kind==='bean'?.9:kind==='grass'?.52:.65;
  for(let j=0;j<n;j++){const a=j*2.399;card(Math.cos(a)*.16,0,Math.sin(a)*.16,w,h,a,(j%3-1)*.18,!rw&&kind==='grass'&&j%3===0?1:tile,.82+j%4*.05);}
 }
 const data=new VertexData();data.positions=positions;data.indices=indices;data.uvs=uvs;data.colors=colors;const normals:number[]=[];VertexData.ComputeNormals(positions,indices,normals,{useRightHandedSystem:true});data.normals=normals;return data;
}
export class NewMapScenery{
 private leafWind?:KigaliLeafWind;
 private pavement?:Texture;
 private releaseDetails:()=>void;
 readonly meshes:Mesh[]=[];readonly placements:Planting[];private sources:Mesh[]=[];private cells:Cell[]=[];private materials:PBRMaterial[]=[];private clock=1;private dead=false;private quality?:GraphicsQuality;private lastX?:number;private lastZ?:number;private shadow?:ShadowGenerator;private contact?:StandardMaterial;
 constructor(scene:Scene,private place:Place,world:NavWorld,worldMeshes:AbstractMesh[],foliageAtlas?:Texture,gravelWebpUrl?:string,lite=false){
  const image=(url:string)=>lite?travelImage(url):url;
  this.placements=newMapPlanting(place,world);const rw=place.startsWith('rw_');
  const foliage=new PBRMaterial('New map textured foliage',scene);foliage.albedoTexture=foliageAtlas??new Texture(regionalFoliageAtlas(place),scene);foliage.albedoTexture.hasAlpha=true;foliage.useAlphaFromAlbedoTexture=true;foliage.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHATEST;foliage.alphaCutOff=.62;foliage.backFaceCulling=false;foliage.twoSidedLighting=true;
  if(rw)this.leafWind=new KigaliLeafWind(foliage);
  const bark=new PBRMaterial('New map bark',scene);bark.albedoTexture=new Texture(image('/assets/scenery-kit-v1/shared-772d7a35b1d9.jpg'),scene);
  const pathMaterial=worldMeshes.find(mesh=>mesh.material?.name===(rw?'RW path':'RU path'))?.material;
  const pathTexture=pathMaterial instanceof PBRMaterial?pathMaterial.albedoTexture:undefined;
  const rock=new PBRMaterial('New map stone',scene);rock.albedoColor=Color3.FromHexString('#c4c8c1');
  const pathUrl=pathTexture instanceof Texture&&pathTexture.isReady()?pathTexture.url??undefined:undefined;
  rock.albedoTexture=new Texture(image(gravelTextureFor(pathUrl,gravelWebpUrl)),scene);
  const detail=regionalDetail(scene,place,world,worldMeshes,this.placements);
  this.meshes.push(...detail.meshes);
  this.pavement=detail.pavement;
  this.releaseDetails=detail.release;
  const snow=new PBRMaterial('New map snow',scene);snow.albedoColor=Color3.FromHexString('#c2cbd1');
  this.materials=[foliage,bark,rock,snow,detail.material];for(const m of this.materials){m.metallic=0;m.roughness=.92;m.maxSimultaneousLights=4;for(const t of m.getActiveTextures())t.anisotropicFilteringLevel=4;}
  const sources=new Map<string,Mesh[]>();
  for(const kind of new Set(this.placements.map(p=>p.kind)))for(const variant of kind==='tree'?[0,1]:[0])for(const layer of kind==='tree'?['leaf','bark']:['leaf']){const levels=[true,false].map(detail=>{const m=new Mesh(`Nature ${kind} ${layer} source`,scene);geometry(kind,detail,rw,layer==='bark',variant).applyToMesh(m);m.material=layer==='bark'?bark:kind==='rock'?rock:kind==='snow'?snow:foliage;m.setEnabled(false);this.sources.push(m);return m;});sources.set(kind+layer+variant,levels);}
  const variantFor=(p:Planting)=>p.kind==='tree'?Number(p.id.split('-').at(-1))%2:0;
  const groups=new Map<string,Planting[]>();for(const p of this.placements){const key=`${p.kind}:${variantFor(p)}:${Math.floor(p.x/24)}:${Math.floor(p.z/24)}`;const group=groups.get(key)??[];group.push(p);groups.set(key,group);}
  for(const [key,rows] of groups){rows.sort((a,b)=>Number(b.essential)-Number(a.essential));const matrices=new Float32Array(rows.length*16);rows.forEach((p,i)=>{const seed=Number(p.id.split('-').at(-1)),wide=.74+(seed%7)*.04,tall=p.kind==='tree'?.92+(seed%5)*.04:.58+(seed%9)*.05;Matrix.Compose(new Vector3(p.scale*wide,p.scale*tall,p.scale*(1.0-(seed%5)*.04)),Quaternion.RotationYawPitchRoll(p.yaw,0,0),new Vector3(p.x,p.y,p.z)).copyToArray(matrices,i*16);});
   for(const layer of rows[0].kind==='tree'?['leaf','bark']:['leaf']){
    const levels=sources.get(rows[0].kind+layer+variantFor(rows[0]))!.map((source,lod)=>{const m=source.clone(`New map grass cell ${key} ${layer} LOD${lod}`,null,true)!;applyBorrowedSceneryVertices(source,m,source.getIndices()!);m.setEnabled(false);m.isPickable=false;m.receiveShadows=true;m.metadata={newMapPlanting:true};m.thinInstanceSetBuffer('matrix',matrices,16,true);m.thinInstanceRefreshBoundingInfo();m.freezeWorldMatrix();this.meshes.push(m);return m;});
    this.cells.push({levels,x:rows.reduce((s,p)=>s+p.x,0)/rows.length,z:rows.reduce((s,p)=>s+p.z,0)/rows.length,count:rows.length,essential:rows.filter(p=>p.essential).length,lod:-1,tree:rows[0].kind==='tree',casting:false});
   }
  }
  // Grounded contact darkening without a full-screen MRT/SSAO pass.
  const p:number[]=[],c:number[]=[],idx:number[]=[];
  const v=(x:number,z:number,a:number)=>{p.push(x,groundHeight(world,z,x)+.018,z);c.push(0,0,0,a);return p.length/3-1;};
  for(const t of this.placements.filter(t=>t.kind==='tree')){const center=v(t.x,t.z,.25),n=14;for(let i=0;i<n;i++)v(t.x+Math.cos(i*Math.PI*2/n)*t.scale*.15,t.z+Math.sin(i*Math.PI*2/n)*t.scale*.15,0);for(let i=0;i<n;i++)idx.push(center,center+1+(i+1)%n,center+1+i);}
  for(const r of world.colliders.filter(r=>r.width>4&&r.depth>4)){
   const start=p.length/3;for(const margin of [0,.7])for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]])v(r.x+x*(r.width/2+margin),r.z+z*(r.depth/2+margin),margin?0:.2);
   for(let i=0;i<4;i++){const j=(i+1)%4;idx.push(start+i,start+j,start+4+j,start+i,start+4+j,start+4+i);}
  }
  if(p.length){const mat=new StandardMaterial('New map contact darkening',scene);mat.disableLighting=true;mat.diffuseColor=Color3.Black();mat.emissiveColor=Color3.Black();mat.backFaceCulling=false;const mesh=new Mesh('New map ground contact',scene);mesh.material=mat;const data=new VertexData();data.positions=p;data.colors=c;data.indices=idx;data.applyToMesh(mesh);mesh.hasVertexAlpha=true;mesh.isPickable=false;mesh.metadata={newMapPlanting:true};mesh.freezeWorldMatrix();this.contact=mat;this.meshes.push(mesh);}
 }
 update(dt:number,viewer:Vector3,quality:GraphicsQuality,shadow?:ShadowGenerator,motion=1){
  if(this.dead)return;
  if(this.leafWind){this.leafWind.seconds+=dt;this.leafWind.strength=motion;}
  this.clock+=dt;
  const shadowChanged=shadow!==this.shadow;
  if(shadowChanged){
   this.shadow=shadow;this.clock=1;
   for(const cell of this.cells){
    cell.casting=false;
    // Quality swaps carry the old caster list into the new generator.
    for(const mesh of cell.levels)shadow?.removeShadowCaster(mesh,false);
   }
  }
  const qualityChanged=quality!==this.quality;
  if(!qualityChanged&&!shadowChanged&&viewer.x===this.lastX&&viewer.z===this.lastZ)return;
  if(this.clock<.35&&!qualityChanged)return;
  this.clock=0;this.quality=quality;this.lastX=viewer.x;this.lastZ=viewer.z;
  const budget=plantingBudget[quality];
  for(const cell of this.cells){
   const d=Math.hypot(viewer.x-cell.x,viewer.z-cell.z);
   const range=(cell.tree?150:budget.distance)+(cell.lod>=0?8:0);
   const lod=d>range?-1:d<budget.detail+(cell.lod===0?4:0)?0:1;
   const casting=cell.tree&&d<32;
   if(qualityChanged){
    const count=cell.tree?cell.count:Math.max(cell.essential,Math.ceil(cell.count*budget.density));
    for(const mesh of cell.levels)mesh.thinInstanceCount=count;
   }
   if(cell.casting&&(cell.lod!==lod||!casting))shadow?.removeShadowCaster(cell.levels[cell.lod],false);
   if(cell.lod!==lod){
    cell.levels[cell.lod]?.setEnabled(false);
    cell.levels[lod]?.setEnabled(true);
   }
   if(casting&&(!cell.casting||cell.lod!==lod))shadow?.addShadowCaster(cell.levels[lod],false);
   cell.lod=lod;cell.casting=casting;
  }
 }
 get stats(){return{placements:this.placements.length,trees:this.placements.filter(p=>p.kind==='tree').length,cells:this.cells.length,visibleCells:this.cells.filter(c=>c.lod>=0).length,visibleInstances:this.cells.reduce((n,c)=>n+(c.lod<0?0:c.levels[c.lod].thinInstanceCount),0),quality:this.quality};}
 dispose(){if(this.dead)return;this.dead=true;for(const m of [...this.meshes,...this.sources]){this.shadow?.removeShadowCaster(m,false);m.dispose();}for(const m of this.materials)m.dispose(false,true);this.releaseDetails();this.pavement?.dispose();this.contact?.dispose();this.cells=[];}
}
