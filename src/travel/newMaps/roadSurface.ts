import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {DetailGeometry,surface,type Point} from './detailGeometry';

type Road={width:number;path:number[][]};
type Edge={u:number;v:number;row:Point[]};
const key=(x:number,z:number)=>Math.round(x*100)*100000+Math.round(z*100);

/** Follow the baked ribbon rather than projecting straight tracks across a bend.
 * Match both edges to their exported heights so paint rests on the road slope. */
export function roadSurface(g:DetailGeometry,place:string,road:Road,source:AbstractMesh[]){
 const city=place==='rw_kigali',winter=place==='ru_tiksi_station'||place==='ru_tiksi_town';
 const kind=city?'asphalt':winter?'snow':place==='ru_tiksi_tundra'?'gravel':'earth';
 const edges=new Map<number,Edge>(),rows:Point[][]=[];
 const {path,width}=road;
 let distance=0;
 for(let i=0;i<path.length;i++){
  const [x,z]=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
  const dx=b[0]-a[0],dz=b[1]-a[1],scale=width*.5/Math.hypot(dx,dz);
  if(i)distance+=Math.hypot(x-a[0],z-a[1]);
  const row:Point[]=[];rows.push(row);
  for(const side of [-1,1])edges.set(key(x+side*dz*scale,z-side*dx*scale),{u:(side+1)*.5,v:distance/width,row});
 }
 const pathName=place.startsWith('rw_')?'RW path':'RU path';
 let atlas:Texture|undefined;
 for(const mesh of source){
  if(!(mesh instanceof Mesh)||!(mesh.material instanceof PBRMaterial)||mesh.material.name!==pathName)continue;
  const p=mesh.getVerticesData('position'),uv=mesh.getVerticesData('uv',true,true);
  if(!p||!uv)continue;
  if(!atlas){
   atlas=new Texture('/assets/regional-detail/'+kind+'-v1.webp',mesh.getScene());
   atlas.wrapU=atlas.wrapV=Texture.MIRROR_ADDRESSMODE;
   atlas.anisotropicFilteringLevel=4;
  }
  mesh.material.albedoTexture=atlas;
  for(let i=0,j=0;i<p.length;i+=3,j+=2){
   const hit=edges.get(key(p[i],p[i+2]));
   if(!hit)continue;
   uv[j]=hit.u;uv[j+1]=hit.v;
   hit.row[hit.u]=[p[i],p[i+1]+.012,p[i+2]];
  }
  mesh.setVerticesData('uv',uv);
 }
 if(city)for(let i=1;i<rows.length;i++){
  const a=rows[i-1],b=rows[i];
  if(!a[0]||!a[1]||!b[0]||!b[1])continue;
  const point=(row:Point[],f:number):Point=>row[0].map((v,k)=>v+(row[1][k]-v)*f) as Point;
  g.at(0,0,0);
  for(const f of i%5<2?[.043,.5,.957]:[.043,.957]){
   g.quad(point(a,f-.009),point(a,f+.009),point(b,f+.009),point(b,f-.009),surface.snow,0xeadeb9);
  }
 }
 return atlas;
}
