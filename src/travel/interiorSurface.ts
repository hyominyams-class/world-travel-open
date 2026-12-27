import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import '@babylonjs/core/Shaders/ShadersInclude/logDepthDeclaration';
import '@babylonjs/core/Shaders/ShadersInclude/logDepthVertex';
import '@babylonjs/core/Shaders/ShadersInclude/logDepthFragment';
import type {Scene} from '@babylonjs/core/scene';

// One metre per unit. Blender packs the material family in UV.x, and stores
// baked illumination and furniture contact. The packer stores display tint.
// Flat faces have no normal map. Only the unsigned normal is used here.
const vertexSource=`
precision highp float;
#include<logDepthDeclaration>
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec3 p,tint;
varying float kind;
void main(){
  p=position;
  tint=color.rgb;
  kind=uv.x;
  gl_Position=worldViewProjection*vec4(position,1.);
#include<logDepthVertex>
}`;
const fragmentSource=`
precision highp float;
#include<logDepthDeclaration>
varying vec3 p,tint;
varying float kind;
uniform vec3 eye;
float hash(vec2 a){
  vec3 q=fract(a.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 v){
  vec2 i=floor(v),f=fract(v);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
  vec3 N=normalize(cross(dFdx(p),dFdy(p))),a=abs(N),V=normalize(eye-p);
  vec2 st=a.y>.65?p.xz:(a.x>.65?p.zy:p.xy);
  float d=length(eye-p);
  float detail=1.-smoothstep(3.,10.,d);
  vec3 c=tint;
  float grain=noise(st*77.)-.5;
  if(kind>.5 && kind<2.5){
    vec2 f=st;
    float board=0.;
    if(kind>1.5){
      vec2 q=f/vec2(1.67,.181);
      q.x+=hash(vec2(floor(q.y),6.));
      board=hash(floor(q));
      vec2 edge=min(fract(q),1.-fract(q))*vec2(1.67,.181);
      float seam=min(edge.x,edge.y);
      c*=.884+.205*board;
      c*=1.-(.29-.12*(1.-detail))*(1.-smoothstep(.0,.009,seam));
    }
    f.y+=.013*noise(f*vec2(2.,5.))+board;
    c*=.89+.19*noise(f*vec2(3.,52.))+.105*detail*(noise(f*vec2(11.,226.))-.5);
  }else if(kind>2.5 && kind<3.5){
    float rim=1.-abs(dot(V,N));
    c+=vec3(.23,.19,.135)*pow(rim,3.)+.18*pow(max(0.,dot(reflect(-V,N),normalize(vec3(.25,1.,.38)))),16.);
    c*=.89+.18*noise(vec2(st.y*73.,1.2));
  }else if(kind>3.5 && kind<4.5){
    c*=.96+detail*.064*(sin(st.x*481.)+sin(st.y*449.))+.085*grain;
  }else if(kind>4.5 && kind<5.5){
    c*=1.23;
  }else if(kind>5.5){
    vec2 q=fract(st*1.55);
    vec2 edge=min(q,1.-q);
    c*=.95+.07*noise(st*8.)-.24*(1.-smoothstep(.001,.012,min(edge.x,edge.y)));
  }
  c+=.032*grain*detail;
  gl_FragColor=vec4(c,1.);
#include<logDepthFragment>
}`;

export function interiorSurface(scene:Scene){
  const material=new ShaderMaterial('Interior finishes',scene,{vertexSource,fragmentSource},{
    attributes:['position','uv','color'],uniforms:['worldViewProjection','eye'],
  });
  material.backFaceCulling=false;
  material.transparencyMode=ShaderMaterial.MATERIAL_OPAQUE;
  material.onBindObservable.add(()=>{
    if(scene.activeCamera)material.setVector3('eye',scene.activeCamera.globalPosition);
  });
  return material;
}
