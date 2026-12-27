import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Place } from './state';
import { groundHeight, type NavWorld } from './navigation';

/** Small authored joinery and ground details. Coordinates share the gameplay world.
 * Scene owns these meshes/materials; no extra animation, texture downloads or lights.
 */
export function buildSpaceDetails(scene:Scene,place:Place,world:NavWorld):Mesh[]{
  if(!['cityhall','myeongdong','namsan','cafe','gangnam'].includes(place))return [];
  const meshes:Mesh[]=[];
  const material=(name:string,color:string,roughness:number,sourceNames:string[]=[])=>{
    const source=scene.materials.find(m=>m instanceof PBRMaterial&&sourceNames.includes(m.name)) as PBRMaterial|undefined;
    const m=source?.clone(name)??new PBRMaterial(name,scene);
    m.albedoColor=Color3.FromHexString(color);m.roughness=roughness;m.metallic=0;
    // Clones retain licensed PBR surface maps but not baked lighting from other geometry.
    m.lightmapTexture=null;m.ambientTexture=null;
    return m;
  };
  const stone=material('Public threshold stone','#939b96',.8,['stone','slab','SummitStone']);
  const metal=material('Public dark metal','#283d3d',.48);
  const wood=material('Public warm joinery','#886d4c',.67,['oak','wood']);
  const soil=material('Public trail earth','#454b37',.97,['Summit forest floor']);
  const glass=material('Public dark storefront','#18383e',.28);
  const cream=material('Public warm masonry','#b8ae97',.81);
  const awning=material('Public muted awning','#3d6259',.80);
  const interior=material('Public shop interior','#b4a58d',.8);interior.emissiveColor=Color3.FromHexString('#a9987b').scale(.08);
  const lamp=material('Public shop lamp','#e2c694',.42);lamp.emissiveColor=Color3.FromHexString('#e2bd88').scale(.4);
  const box=(name:string,x:number,y:number,z:number,w:number,h:number,d:number,mat:PBRMaterial)=>{
    const mesh=MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);
    mesh.position.set(x,y,z);mesh.material=mat;mesh.isPickable=false;mesh.receiveShadows=true;meshes.push(mesh);return mesh;
  };
  const ground=(x:number,z:number)=>groundHeight(world,z,x);
  if(place==='cityhall'){
    // Define existing seating pockets; the central lawn and pedestrian routes stay open.
    for(const x of [-28.54,42.44])for(const z of [34.4,53.6,72.8]){
      const y=ground(x,z);
      box('Plaza seat landing',x,y+.006,z,1.25,.012,2.5,stone);
      box('Plaza seat landing seam',x,y+.013,z+.98,1.22,.003,.012,metal);
    }
  }
  if(place==='myeongdong'){
    // Both ends look into a cross-street rather than an empty ground/sky seam.
    const ends=[{depth:-49,direction:1,properties:[[-7,6,17,3],[-.5,6.8,12,2],[6.7,7.4,22,4]]},
      {depth:65,direction:-1,properties:[[-8.1,8,21,4],[-.8,6.5,16,3],[6.2,7.5,13,2]]}];
    for(const end of ends)for(const [x,w,h,bays] of end.properties){
      const front=end.depth+end.direction*3.1;
      box('Cross street building',x,h/2,end.depth,w,h,6,cream);
      box('Cross street plinth',x,.18,front+end.direction*.02,w,.36,.28,stone);
      box('Cross street glazing',x,1.6,front-end.direction*.03,w-.5,2.5,.09,glass);
      box('Cross street fascia',x,3.25,front+end.direction*.08,w-.12,.50,.20,x<0?metal:wood);
      for(let col=0;col<bays;col++){
        const xx=x-w/2+(col+.5)*w/bays;
        for(let yy=5;yy<h-1;yy+=3.15){
          box('Cross street recess',xx,yy,front-end.direction*.02,w/bays*.66,1.85,.1,metal);
          box('Cross street window',xx,yy,front+end.direction*.07,w/bays*.58,1.68,.05,glass);
          box('Cross street sill',xx,yy-.91,front+end.direction*.17,w/bays*.72,.10,.3,stone);
        }
      }
      box('Cross street parapet',x,h+.2,front,w+.15,.34,.40,stone);
    }
  }
  if(place==='gangnam'){
    // Existing hero-side pavement edge; narrow pale edging makes the dark road legible.
    for(let z=-122;z<=-66;z+=2){
      const x=-16.5+(z+96.5)*.36;
      const edge=box('Gangnam pavement edge',x,.13,z,.14,.09,2.15,stone);
      edge.rotation.y=Math.atan(.36);
    }
  }
  if(place==='cafe'){
    // Close the sightlines between independent shop buildings with a deep alley.
    // These sit behind the frontage GLB, never in front of its display interiors.
    box('Cafe rear alley paving',-14.1,-.0375,0,7.9,.025,34,stone);
    box('Cafe distant block',-17.45,7.5,0,.30,15,34,cream);
  }
  if(place==='namsan'){
    // Follow the existing authored connector, staying outside its 8m paved width.
    for(let z=113;z<=141;z+=2){
      const center=16-(z-118)*.16;
      for(const side of [-1,1]){
        const x=center+side*4.53;
        const shoulder=box('Trail planted shoulder',x,ground(x,z)+.008,z,.58,.016,2.04,soil);
        shoulder.rotation.x=-Math.atan(.095);
      }
    }
    for(const [x,z] of [[21,157],[-8,199]]){
      const landing=box('Namsan rest landing',x,ground(x,z)+.007,z,3.1,.014,3.1,stone);
      landing.rotation.x=-Math.atan(.095);
    }
    // Human-scale arrival furniture around the existing tower approach, clear centre.
    for(const x of [-12,12]){
      const y=ground(x,205);
      box('Summit low planter',x,y+.24,205,5,.48,2.1,stone);
      box('Summit planter earth',x,y+.49,205,4.65,.03,1.76,soil);
      for(const dx of [-1.7,-.8,.1,1])box('Summit seat slat',x+dx,y+.60,203.7,.70,.09,.65,wood);
      world.colliders.push({x,z:205,width:5,depth:2.1});
    }
  }
  // Share static geometry/materials within each detail group without creating broad colliders.
  const batched:Mesh[]=[];
  for(const mat of [stone,metal,wood,soil,glass,cream,awning,lamp,interior]){
    const group=meshes.filter(m=>m.material===mat);
    if(!group.length){mat.dispose();continue;}
    const merged=Mesh.MergeMeshes(group,true,true,undefined,false,false);
    if(merged){merged.name=`Space detail ${place} ${mat.name}`;merged.isPickable=false;merged.receiveShadows=true;batched.push(merged);}
    else batched.push(...group);
  }
  return batched;
}
