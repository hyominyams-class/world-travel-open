import {eaveMounts,lineHeight,plateLevels,streetMounts,waterfrontMounts} from './flagMounts';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import type {Scene} from '@babylonjs/core/scene';
import type {LifeWeatherFrame} from '../../life/weather';
import type {Place} from '../../life/state';

// Position is the pinned point for each vertex. uv.x is distance along
// the loose edge. All cloth in one draw, including brass stays and cords.
const vertexSource=`
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 cloth;
uniform mat4 worldViewProjection;
uniform float time,pressure;
varying vec2 tex;
varying float kind,tone;
varying vec3 point;
void main(){
  tex=uv;kind=cloth.x;tone=cloth.w;
  float u=uv.x,v=uv.y;
  float theta=cloth.z+position.z*.38+position.x*.41;
  float beat=time*2.65+theta;
  float force=pressure*(.87+.13*sin(beat));
  vec3 p=position;
  if(kind>.5 && kind<2.5){
    float wave=sin(theta+u*8.-time*5.7+v*.72)+.42*sin(14.*u-time*9.5+theta-v*1.1);
    float flutter=sin(17.*u+v*1.7-time*11.5+theta);
    float lengthAlong=cloth.y*u;
    float rise=clamp(.14+force,0.,1.);
    p.x+=lengthAlong*(.44+.51*rise-.045*wave);
    p.y+=lengthAlong*(-.45*(1.-rise)+force*(.067*flutter+.12*sin(beat-u*5.)));
    p.z+=lengthAlong*(-.075+wave*(.064+.132*force));
  }else if(kind>2.5 && kind<3.5){
    float bend=force*(.78+.19*sin(beat-u*3.));
    p.x+=u*cloth.y*bend;
    p.y-=u*cloth.y*sqrt(max(.04,1.-bend*bend));
    p.z+=.18*force*u*sin(time*5.+theta-u*7.);
  }else if(kind>3.5){
    p.x=mod(p.x+time*1.18,10.)-5.;
    p.y+=.23*force*sin(beat*.84);
    p.z+=.17*force*cos(beat);
    p+=vec3((u-.5)*.195,(v-.5)*.092*cos(beat),.1*(v-.5)*sin(beat));
  }
  point=p;
  gl_Position=worldViewProjection*vec4(p,1.);
}`;
const fragmentSource=`
precision highp float;
varying vec2 tex;
varying float kind,tone;
varying vec3 point;
uniform float pressure,wet;
void main(){
  vec3 gold=vec3(.99,.724,.267),teal=vec3(.026,.44,.462);
  vec3 c=tone<.5?teal:tone<1.5?gold:vec3(.82,.225,.148);
  if(kind<.5)c=tone<.5?vec3(.23,.158,.107):vec3(.83,.583,.283);
  else if(kind>3.5){
    vec2 q=tex*2.-1.;
    if(dot(q,q)>.93||pressure<.18)discard;
    c=mix(vec3(.43,.56,.17),vec3(.9,.67,.18),tone*.47);
  }else{
    vec3 edge=tone>.5&&tone<1.5?teal:gold;
    if(kind<1.5){
      vec2 q=(tex-vec2(.42,.5))*vec2(1.85,1.);
      float a=atan(q.y,q.x);
      float r=length(q)/(.74+.22*cos(a*8.));
      if((r<.328&&r>.263)||(r<.13&&r>.089))c=edge;
      if(min(tex.y,1.-tex.y)<.037||tex.x<.029||tex.x>.981)c=edge;
    }else if(kind<2.5&&tex.x>.88+.24*abs(tex.y-.5))discard;
    else if(kind>2.5&&tex.x>.78)c=edge;
    c*=.96+.04*sin(tex.x*193.);
  }
  vec3 n=normalize(cross(dFdx(point),dFdy(point)));
  float light=.66+.37*abs(dot(n,normalize(vec3(.23,.64,.78))));
  gl_FragColor=vec4(c*light*(1.-wet*.144),1.);
}`;

export function createSquallCloth(scene:Scene,place:Place){
 const points:number[]=[],uvs:number[]=[],tags:number[]=[],faces:number[]=[];
 const grid=(nx:number,ny:number,kind:number,length:number,seed:number,tone:number,
             point:(u:number,v:number)=>number[])=>{
   const first=points.length/3;
   for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
     const u=i/nx,v=j/ny,k=first+i*(ny+1)+j;
     points.push(...point(u,v));uvs.push(u,v);tags.push(kind,length,seed,tone);
     if(i<nx&&j<ny)faces.push(k,k+ny+1,k+1,k+1,k+ny+1,k+ny+2);
   }
 };
 const mast=(x:number,z:number,lo:number,hi:number,r:number,brass=1)=>{
   grid(10,1,0,0,0,brass,(u,v)=>[x+r*Math.cos(u*Math.PI*2),lo+(hi-lo)*v,z+r*Math.sin(u*Math.PI*2)]);
   // Close both ends, including the underside seen from the pavement.
   for(const y of [lo,hi]){
     const base=points.length/3;
     for(let j=0;j<10;j++){
       const a=j*Math.PI/5;
       points.push(x+r*Math.cos(a),y,z+r*Math.sin(a));
       uvs.push(0,0);tags.push(0,0,0,brass);
       if(j>=2)faces.push(base,base+j-1,base+j);
     }
   }
 };
 const arm=(x:number,to:number,y:number,z:number,r:number,brass=1)=>
   grid(1,8,0,0,0,brass,(u,v)=>[x+u*(to-x),y+r*Math.sin(v*2*Math.PI),z+r*Math.cos(v*2*Math.PI)]);
 const mount=(face:number,x:number,z:number,beam:boolean)=>{
   const levels=beam?plateLevels.beam:plateLevels.column;
   for(const y of levels){
     // The flange straddles the actual support face; the bar enters the collar.
     arm(face-.021,face+.047,y,z,.086,0);
     arm(face+.044,x,y,z,.027);
     mast(x,z,y-.043,y+.043,.056,0);
     for(const dz of [-.06,.06])arm(face+.04,face+.066,y,z+dz,.013);
   }
 };
 const flag=(x:number,z:number,y:number,i:number,w:number,bottom:number,r=.03)=>{
   mast(x,z,bottom,y+.276,r,0);
   for(const yy of [y,y-.51*w])mast(x,z,yy-.021,yy+.021,r+.015);
   mast(x,z,y+.271,y+.341,.061);
   grid(28,9,1,w,i*2.3,i%3,(_,v)=>[x,y-w*.51*v,z]);
 };
 if(place==='sg_kampong'){
   for(const [i,{z,face,roof}] of streetMounts.entries()){
     const x=-5.506;
     mount(face,x,z,false);
     // Even the calm, hanging edge clears pedestrian head height.
     flag(x,z,3.86,i,1.89,2.31);
     for(let j=0;j<2;j++)grid(24,2,2,1.82+j*.58,i*.6+j,j?0:1,(_,v)=>[x,3.982+j*.102-v*.081,z]);
     if(i%2===0){
       const left=face< -6?-6.2:-5.968,right=6.2;
       for(const u of [left,right]){
         const base=u<0?roof:3.36;
         mast(u,z,base-.056,base+.078,.125,0);
         mast(u,z,base+.038,lineHeight(u)+.081,.037,0);
         mast(u,z,lineHeight(u)-.039,lineHeight(u)+.056,.058);
       }
       grid(48,1,0,0,0,0,(u,v)=>{
         const xx=left+(right-left)*u;
         return [xx,lineHeight(xx)+v*.025,z];
       });
       for(let j=0;j<17;j++){
         const at=(j-8)*.674;
         grid(8,4,3,.561,j+i,(i+j)%3,(u,v)=>{
           const xx=at+.508*(1-.971*u)*(v-.5);
           return [xx,lineHeight(xx)+.009,z];
         });
       }
     }
   }
   for(const {z,face} of eaveMounts){
     mount(face,-5.31,z,true);
     flag(-5.31,z,3.24,Math.abs(z),1.28,2.49);
   }
 }else if(place==='sg_marina'){
   for(const [i,{x,z,base,rail,radius}] of waterfrontMounts.entries()){
     // A two-piece socket seats the vertical pole in stone, not in foliage.
     mast(x,z,base-.055,base+.058,radius,0);
     mast(x,z,base+.053,base+.172,rail?.06:.094);
     if(rail)mast(x,z,1.241,1.36,.082);
     flag(x,z,rail?3.85:3.82,i,rail?2.42:2.06,base+.105,.049);
   }
 }else{
   for(let i=0;i<116;i++)grid(1,1,4,0,i*1.4,i%3,()=>[(i*7.732)%10,.39+(i*3.572)%3.9,-52+i*1.034]);
 }
 const mesh=new Mesh('Squall cloth '+place,scene);
 const data=new VertexData();data.positions=points;data.uvs=uvs;data.indices=faces;data.applyToMesh(mesh);
 mesh.setVerticesData('cloth',tags,false,4);
 const material=new ShaderMaterial('Squall cloth weave',scene,{vertexSource,fragmentSource},
   {attributes:['position','uv','cloth'],uniforms:['worldViewProjection','time','pressure','wet']});
 mesh.material=material;material.backFaceCulling=false;mesh.isPickable=false;mesh.alwaysSelectAsActiveMesh=true;
 let time=0,pressure=0;
 return (frame:LifeWeatherFrame,dt:number,motion:number)=>{
   const target=Math.min(1,(frame.gustStrength??0)*.79+frame.windSpeedMps/42);
   pressure+=(target-pressure)*(1-Math.exp(-Math.min(.1,dt)*6));
   time+=Math.min(.1,dt)*motion*(.23+pressure*1.54);
   mesh.setEnabled(place!=='sg_rainforest'||pressure*motion>.18);
   material.setFloat('time',time);material.setFloat('pressure',pressure*motion);
   material.setFloat('wet',frame.rainIntensity);
 };
}
