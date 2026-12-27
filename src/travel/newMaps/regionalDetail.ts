import {roadSurface} from './roadSurface';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import type {Scene} from '@babylonjs/core/scene';
import {groundHeight,type NavWorld} from '../../life/navigation';
import {validPlayerPoint} from '../../life/thirdPersonWorld';
import type {Place} from '../../life/state';
import {rwandaSteps} from '../rwanda/story';
import {russiaSteps} from '../russia/story';
import {newMapRooms} from './rooms';
import {sampleRoad,segmentDistance,type Planting} from './planting';
import layouts from './spatialLayout.json';
import {DetailGeometry,surface as s} from './detailGeometry';
import {farmStand,fieldFence,grove,instrument,marker,relayTower,shelter,streetLight,windsock} from './regionalProps';

const iron=0x38495a;
const places=Object.keys(layouts);
type Region=keyof typeof layouts;

/** The existing panes are vertical quads on the surveyed outlines. Only use
 * intact front faces, never infer a storey or regularise a building polygon. */
function frontages(g:DetailGeometry,meshes:AbstractMesh[],winter:boolean,route:number[][]){
 for(const m of meshes){
  const name=m.material?.name;
  const wall=name&&/^(RW|RU) facade /.test(name);
  if(!wall&&name!=='RW glass'&&name!=='RU glass'&&name!=='RU warm window')continue;
  if(!m.name.startsWith('Spatial '))continue;
  const p=m.getVerticesData('position');
  if(!p)continue;
  for(let j=0;j+11<p.length;j+=12){
   const dx=p[j+3]-p[j],dz=p[j+5]-p[j+2],w=Math.hypot(dx,dz),h=p[j+7]-p[j+1];
   if((wall?(w<2.5||w>65||h<2.35||h>28):(w<.78||w>1.9||h<1||h>2.1))||Math.abs(p[j+4]-p[j+1])>.01||Math.abs(p[j+9]-p[j])>.01||Math.abs(p[j+11]-p[j+2])>.01)continue;
   const x=p[j]+dx*.5,z=p[j+2]+dz*.5;
   if(Math.abs(x)>57||Math.abs(z)>105||!route.some(([a,b])=>(x-a)**2+(z-b)**2<33**2))continue;
   g.at(x,p[j+1],z,Math.atan2(-dz,-dx));
   const key=Math.abs(Math.floor(x*7+z*3)),lit=name==='RU warm window';
   if(wall){
    // Follow the wall top and base directly, including changes in elevation.
    const cap=winter?s.snow:key%3===0?s.rust:s.greenRoof;
    g.box(0,h-.07,.105,w+.17,.18,.37,cap);
    g.box(0,h-.21,.05,w,.11,.135,s.steel,iron);
    g.box(0,.22,.043,w,.092,.139,winter?s.blue:s.basalt);
    if(w>5){
     const edge=w/2-.18;
     g.rod([edge,.04,.16],[edge,h-.09,.16],.079,s.steel,0xa9b6bf);
     g.rod([edge,.27,.16],[edge,.12,.41],.083,s.steel,0xa9b6bf);
     if(h>5&&w>8){
      const x=-w/2+.4;
      g.box(x,h*.5,.05,.39,h-.23,.14,key%2?s.green:s.ochre);
      for(let y=1.4;y<h-.3;y+=3.1)g.box(x,y,.15,.41,.12,.15,s.snow);
     }
    }
    continue;
   }
   const tile=winter?(lit?s.lit:s.night):key%4===0?s.shop:s.reflection;
   const trim=winter?0xe4eceb:key%3?0xf2e8d1:0x416157;
   g.quad([-w/2,0,.018],[w/2,0,.018],[w/2,h,.018],[-w/2,h,.018],tile);
   g.box(0,h*.74,.045,w,.045,.064,s.snow,trim);
   g.box(0,h*.5,.046,.048,h,.064,s.snow,trim);
   g.box(0,-.048,.065,w+.24,.094,.245,winter?s.snow:s.basalt);
   if(key%3===0){
    g.box(0,h+.13,.135,w+.33,.093,.48,winter?s.snow:key%2?s.greenRoof:s.rust);
    for(const side of [-1,1])g.box(side*(w*.5+.08),h-.01,.088,.06,.23,.19,s.steel,iron);
   }
  }
 }
}

function station(g:DetailGeometry,winter:boolean){
 // Raised cabin, matching the stilted facility at (48,-48) in build_new_map_spatial.py.
 g.at(48,1.3,-48);
 const wall=winter?s.ochre:s.blue,roof=winter?s.snow:s.rust;
 for(const side of [-1,1]){
  for(let j=-1;j<=1;j++)g.box(side*7.027,1.54,3*j,.036,3.08,3,wall);
  for(let j=-2;j<=2;j++)g.box(side*7.06,1.54,2.19*j,.06,3.12,.09,s.snow);
  for(const z of [-2.45,0,2.45]){
   g.box(side*7.10,1.61,z,.11,1.58,1.47,s.snow);
   g.box(side*7.17,1.61,z,.062,1.4,1.29,winter?s.lit:s.reflection);
   g.box(side*7.21,1.61,z,.04,1.41,.065,s.snow);
   g.box(side*7.21,1.88,z,.04,.055,1.34,s.snow);
   g.box(side*7.20,.8,z,.3,.095,1.56,s.steel);
  }
  g.box(0,3.07,side*4.77,14.7,.29,.17,s.red);
  g.box(side*7.28,3.07,0,.17,.29,9.58,s.red);
  g.box(0,3.25,side*2.4,14.75,.11,4.83,roof);
  g.box(0,.11,side*4.57,14.25,.21,.15,s.steel,iron);
  for(const x of [-6,-3,0,3,6])g.box(x,-.64,side*4,.37,1.35,.37,s.steel,iron);
  for(const x of [1.58,3.72,6.7])g.box(side*x,.51,8.93,.082,1.08,.082,s.steel);
  for(const h of [.54,1.03])g.box(side*4.14,h,8.93,5.24,.065,.09,h>1?s.red:s.steel);
 }
 g.box(0,1.22,4.72,1.39,2.37,.13,s.red);
 g.box(0,1.71,4.81,.91,.75,.07,s.night);
 g.box(0,2.61,5.03,2.8,.16,1.37,roof);
 g.rod([4.8,3.2,-2.9],[4.8,5.05,-2.9],.18,s.steel);
 g.box(4.8,5.06,-2.9,.6,.09,.6,s.steel,iron);
 g.at(40,0,-48);
 for(const h of [4,8,12,16,19])g.rod([0,h,0],[0,h+.8,0],.101,s.red);
 for(const side of [-1,1])g.rod([0,14,0],[side*3.8,0,2],.018,s.steel);
}

function porch(g:DetailGeometry,place:Region,world:NavWorld){
 if(place==='rw_kinigi'){
  g.at(-12,groundHeight(world,10,-12),10);
  for(const side of [-1,1]){
   g.box(side*5.6,3.08,0,.25,.25,12.6,s.wood);
   g.box(0,3.08,side*5.6,12.6,.25,.25,s.wood);
   for(const z of [-5.6,5.6]){
    g.box(side*5.6,.43,z,.63,.93,.63,s.basalt);
    g.rod([side*5.6,1.9,z],[side*4.4,3.1,z],.11,s.wood);
   }
   g.box(side*6.04,3.48,0,.19,.18,12.35,s.wood);
   for(const z of [-5.9,5.9])g.rod([side*6.15,3.45,z],[side*6.15,5.77,0],.105,s.wood);
  }
  for(let i=0;i<8;i++)for(const side of [-1,1]){
   const x=i*1.65-6.6;
   g.quad([x,3.52,6.62*side],[x+1.65,3.52,6.62*side],[x+1.65,5.88,0],[x,5.88,0],s.greenRoof);
  }
  g.box(0,5.87,0,13.4,.18,.29,s.rust);
 }
 if(place==='rw_musanze'||place==='ru_tiksi_town'){
  const cold=place==='ru_tiksi_town';
  g.at(cold?-10:-12,0,cold?-3:-5);
  const span=cold?3.2:12.5;
  if(cold){
   // Wrap the outside of the dining hall, leaving the entrance and glazing clear.
   g.at(-13,0,-13.5);
   for(const side of [-1,1]){
    for(let i=0;i<6;i++){
     g.box(side*10.16,.39,-8.75+i*3.5,.12,.78,3.5,s.blue);
     g.box(side*10.16,2.86,-8.75+i*3.5,.12,.7,3.5,s.blue);
    }
    g.box(side*10.21,.82,0,.19,.088,21,s.snow);
    g.box(side*10.47,3.37,0,.23,.24,22.1,s.red);
    g.box(0,3.4,side*10.94,21.1,.21,.28,s.red);
    for(let i=0;i<7;i++){
     const x=-10.57+i*3.02;
     g.quad([x,3.53,side*11.13],[x+3.02,3.53,side*11.13],[x+3.02,5.87,0],[x,5.87,0],s.snow);
    }
   }
   g.at(-10,0,-2.73);
   g.box(0,3.17,1.1,6.4,.18,2.5,s.red);
   g.box(0,3.31,1.1,6.5,.11,2.62,s.snow);
   for(const x of [-2.84,2.84]){
    g.box(x,1.55,2.1,.17,3.1,.17,s.wood);
    g.rod([x,2.3,2.1],[x,3.15,1.25],.078,s.wood);
   }
   g.at(-10,0,-.44);
  }
  for(let j=0;j<20;j++){
   const w=span/10;
   g.box(-span+(j+.5)*w,2.96,0,w,.33,.105,j%2?s.snow:cold?s.red:s.green);
  }
  g.box(0,3.18,0,span*2,.17,.42,cold?s.snow:s.wood);
  for(const x of [-span*.84,-span*.33,span*.33,span*.84]){
   g.box(x,2.74,.14,.075,.65,.075,s.steel,iron);
   g.box(x,2.37,.14,.29,.4,.29,s.lit);
   g.box(x,2.59,.14,.42,.07,.42,s.steel,iron);
   g.box(x,2.15,.14,.35,.065,.35,s.steel,iron);
  }
  if(!cold)for(const x of [-10,-3,5,11]){
   g.box(x,1.47,-2,.23,3.12,.23,s.wood);
   g.box(x,.39,-2,.56,.86,.56,s.basalt);
   for(const sign of [-1,1])g.rod([x,2.12,-2],[x+sign*.87,3.1,-2],.07,s.wood);
  }
 }
}

export function regionalDetail(scene:Scene,id:Place,world:NavWorld,source:AbstractMesh[],plants:Planting[]){
 if(!places.includes(id))throw Error('Unknown regional scenery');
 const place=id as Region,layout=layouts[place],rw=place.startsWith('rw_'),city=place==='rw_kigali',town=place==='ru_tiksi_town';
 const coast=!town&&!rw,winter=town||place==='ru_tiksi_station';
 const g=new DetailGeometry();
 const originalCount=world.colliders.length;
 const roads=layout.roads.map(r=>({...r,path:sampleRoad(r.points)}));
 const route=roads[0].path;
 const pavement=roadSurface(g,place,roads[0],source);
 const targets=[...rwandaSteps,...russiaSteps].filter(x=>x.place===place);
 const height=(x:number,z:number)=>groundHeight(world,z,x);
 const blocked=(x:number,z:number,r:number)=>{
  if(!validPlayerPoint(world,x,z))return true;
  if(targets.some(step=>Math.hypot(x-step.at[0],z-step.at[1])<r+3))return true;
  if((newMapRooms[place]??[]).some(room=>{
   const [a,,b]=room.polygon;
   return x>=a[0]-r-2&&x<=b[0]+r+2&&z>=a[1]-r-6&&z<=b[1]+r+6;
  }))return true;
  if(layout.clearings.some(([a,b,w,d])=>Math.abs(x-a)<w/2+r&&Math.abs(z-b)<d/2+r))return true;
  if(world.colliders.some(c=>Math.abs(c.x-x)<r+c.width/2&&Math.abs(c.z-z)<r+c.depth/2))return true;
  if(world.collisionPolygons.some(({ring})=>ring.some((a,i)=>segmentDistance(x,z,a,ring[(i+1)%ring.length])<r)))return true;
  return roads.some(road=>road.path.some((a,i)=>i&&segmentDistance(x,z,a,road.path[i-1])<road.width/2+road.sidewalkWidth+r+.25));
 };
 frontages(g,source,winter,route);
 porch(g,place,world);
 if(coast){
  station(g,winter);
  g.at(35,height(35,-31),-31);relayTower(g,winter?15:11);
  g.at(36,height(36,-24),-24);windsock(g);
  for(const [x,z] of [[5,15],[21,-4],[38,-28],[42,-32],[55,-36]]){
   g.at(x,height(x,z),z,.35);instrument(g,winter);
  }
 }
 for(let i=4;i<route.length-3;i+=3){
  const [a,b]=route[i],dx=route[i+1][0]-a,dz=route[i+1][1]-b,angle=Math.atan2(dz,dx);
  for(const side of [-1,1]){
   const j=(i-4)/3+(side<0?2:0);
   const placeAt=(offset:number,r:number,solid=0)=>{
    const x=a-Math.sin(angle)*side*offset,z=b+Math.cos(angle)*side*offset;
    if(blocked(x,z,r))return false;
    g.at(x,height(x,z),z,angle+(side>0?Math.PI:0));
    if(solid)world.colliders.push({x,z,width:solid,depth:solid});
    return true;
   };
   if(rw){
    const edge=city?5.1:place==='rw_musanze'?2.65:1.9;
    if(j%5===0&&city&&placeAt(edge+.25,.2,.3))streetLight(g,false);
    if(j%3===1&&placeAt(edge+2.35,.85,.34)){
     const x=a-Math.sin(angle)*side*(edge+2.35),z=b+Math.cos(angle)*side*(edge+2.35);
     plants.push({id:place+'-avenue-'+(2*i+(side===1?1:0)),kind:'tree',x,y:height(x,z),z,scale:6.4+1.35*Math.sin(i),yaw:i*1.7,essential:true});
    }
    if(!city&&j%4===2&&placeAt(edge+1.8,.8))grove(g,3.6+.7*Math.cos(i),i);
    if(j%13===3&&placeAt(edge+3.75,2.6,2.4)){
     if(city)shelter(g,false);else farmStand(g);
    }else if(j%3!==0&&placeAt(edge+1.98,1.66)){
     if(city){
      g.box(0,.29,0,3.35,.75,.58,s.basalt);
      g.box(0,.695,0,3.48,.11,.73,s.boards);
      for(const x of [-1.47,1.47])g.box(x,.8,0,.35,.35,.7,s.brick);
     }else fieldFence(g,3.2,false);
    }
   }else if(town){
    if(j%5===0&&![[-2,50],[18,16],[11,-36]].some(([x,z])=>Math.hypot(a-x,b-z)<7)&&placeAt(5.12,.56,.36))streetLight(g,true);
    if(j%14===3&&placeAt(6.9,2.65,2.4))shelter(g,true);
    else if(j%5<3&&placeAt(6.32,1.85))fieldFence(g,3.39,true);
   }else{
    if(winter&&j%3===0&&placeAt(4.16,.28))marker(g,true);
    if(winter&&j%7<4&&placeAt(7.6,1.8))fieldFence(g,3.47,true);
   }
  }
 }
 if(coast){
  const path=roads[1].path;
  // Timber handrails join the actual post centres on bends and stop at crossings.
  let previous:number[]|undefined;
  for(let i=2;i<path.length-2;i++){
   const [x,z]=path[i],[a,b]=path[i+1],angle=Math.atan2(b-z,a-x),length=Math.hypot(a-x,b-z);
   if(Math.hypot(x-48,z+41)<10||length<.01){previous=undefined;continue;}
   const y=height(x,z),dy=height(a,b)-y;
   g.at(x,y,z,angle);
   if(!winter){
    g.quad([0,.101,1.09],[length,.101+dy,1.09],[length,.101+dy,-1.09],[0,.101,-1.09],s.boards);
    for(const side of [-1,1])g.rod([0,.15,side*1.04],[length,.15+dy,side*1.04],.07,s.wood,0xffffff,.07,4);
   }
   for(const side of [-1,1]){
    const xx=x-Math.sin(angle)*side*1.24,zz=z+Math.cos(angle)*side*1.24;
    if(route.some(([rx,rz])=>Math.hypot(xx-rx,zz-rz)<3.6)){if(side===1)previous=undefined;continue;}
    if(i%(winter?9:4)===0){g.at(xx,height(xx,zz),zz,angle);marker(g,winter);}
    if(!winter&&side===1&&i%4===0){
     const yy=height(xx,zz);
     if(previous&&i%24>0){
      g.at(xx,yy,zz);
      g.rod([0,.9,0],[previous[0]-xx,.9+previous[1]-yy,previous[2]-zz],.025,s.boards);
     }
     previous=[xx,yy,zz];
    }
   }
  }
 }
 const material=new PBRMaterial('Regional surfaces',scene);
 const atlas=new Texture('/assets/regional-detail/surfaces-v1.webp',scene);
 atlas.anisotropicFilteringLevel=4;
 material.albedoTexture=atlas;material.backFaceCulling=false;material.twoSidedLighting=true;
 material.metallic=0;material.roughness=.88;material.maxSimultaneousLights=4;
 const added=new Set(world.colliders.slice(originalCount));
 const release=()=>{
  for(let i=world.colliders.length-1;i>=0;i--)if(added.has(world.colliders[i]))world.colliders.splice(i,1);
 };
 return {meshes:g.finish(scene,material),material,pavement,release};
}
