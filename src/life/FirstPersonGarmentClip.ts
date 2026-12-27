import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {UniformBuffer} from '@babylonjs/core/Materials/uniformBuffer';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {TransformNode} from '@babylonjs/core/Meshes/transformNode';

const joints=['LeftForeArm','LeftHand','RightForeArm','RightHand'] as const;
const uniforms=joints.map(name=>'garment'+name);
const declarations='uniform float fpClip; uniform float sleeveReveal; uniform float fpBaseSleeve;'+uniforms.map(name=>'uniform vec3 '+name+';').join('');
const handRegion='abs(vGarmentRestPosition.x) > 0.174 && vGarmentRestPosition.y < 0.953 && vGarmentRestPosition.y > 0.70';
const forearmCoordinates=`
    vec3 leftAxis = garmentLeftHand - garmentLeftForeArm;
    vec3 rightAxis = garmentRightHand - garmentRightForeArm;
    float leftT = dot(vPositionW - garmentLeftForeArm, leftAxis) / max(dot(leftAxis, leftAxis), 0.000001);
    float rightT = dot(vPositionW - garmentRightForeArm, rightAxis) / max(dot(rightAxis, rightAxis), 0.000001);
    vec3 leftClosest = garmentLeftForeArm + leftAxis * clamp(leftT, 0.0, 1.0);
    vec3 rightClosest = garmentRightForeArm + rightAxis * clamp(rightT, 0.0, 1.0);
    float leftDistance = distance(vPositionW, leftClosest);
    float rightDistance = distance(vPositionW, rightClosest);
    float along = leftDistance < rightDistance ? leftT : rightT;
`;

/** Keep only the forearm sleeves of the skin in the first-person view. */
export class FirstPersonGarmentClip extends MaterialPluginBase {
 fpClip=false;
 sleeveReveal=1;
 baseSleeve=false;
 constructor(material:PBRMaterial,private nodes:ReadonlyMap<string,TransformNode>,private glove=false,private retainHands=false,private sleeveRadius=.10,private fitted=false){super(material,'FirstPersonGarmentClip',215,{},true,true);}
 getUniforms(){return {ubo:[{name:'fpClip',size:1,type:'float'},{name:'sleeveReveal',size:1,type:'float'},{name:'fpBaseSleeve',size:1,type:'float'},...uniforms.map(name=>({name,size:3,type:'vec3'}))],vertex:declarations,fragment:declarations};}
 bindForSubMesh(buffer:UniformBuffer){
  buffer.updateFloat('fpClip',this.fpClip?1:0);buffer.updateFloat('sleeveReveal',this.sleeveReveal);
  const tint=this._material.pluginManager?.getPlugin('FirstPersonGloveTint') as FirstPersonGloveTint|undefined;
  const summer=this.fitted&&this.baseSleeve&&this.sleeveReveal>=1&&!tint?.coat&&!tint?.visible;
  buffer.updateFloat('fpBaseSleeve',summer?1:0);
  for(const [i,name] of joints.entries()){const node=this.nodes.get(name);if(node){node.computeWorldMatrix(true);buffer.updateVector3(uniforms[i],node.getAbsolutePosition());}}
 }
 getCustomCode(shaderType:string):Record<string,string>|null {
  // Babylon collects injection points inside super(), before the options are assigned.
  if(shaderType==='vertex')return {
   CUSTOM_VERTEX_DEFINITIONS:'varying vec3 vGarmentRestPosition;',
   CUSTOM_VERTEX_MAIN_BEGIN:'vGarmentRestPosition = position;',
   CUSTOM_VERTEX_UPDATE_WORLDPOS:`
    if (fpClip > 0.5 && fpBaseSleeve > 0.5 && !(${handRegion})) {
     vec3 p = worldPos.xyz;
     vec3 leftAxis = garmentLeftHand - garmentLeftForeArm;
     vec3 rightAxis = garmentRightHand - garmentRightForeArm;
     float leftT = dot(p - garmentLeftForeArm, leftAxis) / max(dot(leftAxis, leftAxis), 0.000001);
     float rightT = dot(p - garmentRightForeArm, rightAxis) / max(dot(rightAxis, rightAxis), 0.000001);
     float leftDistance = distance(p, garmentLeftForeArm + leftAxis * clamp(leftT, 0.0, 1.0));
     float rightDistance = distance(p, garmentRightForeArm + rightAxis * clamp(rightT, 0.0, 1.0));
     float t = leftDistance < rightDistance ? leftT : rightT;
     vec3 c = leftDistance < rightDistance ? garmentLeftForeArm + leftAxis * t : garmentRightForeArm + rightAxis * t;
     float rmax = mix(0.044, 0.032, clamp(t, 0.0, 1.0));
     float w = t >= 1.0 ? 0.0 : smoothstep(-0.35, -0.10, t);
     vec3 radial = p - c;
     float len = length(radial);
     if (len > rmax) worldPos.xyz = c + radial / len * mix(len, rmax, w);
    }
   `,
  };
  if(shaderType!=='fragment')return null;
  const radius=(this.sleeveRadius??.10).toFixed(2);
  // Equipping a coat retains the previous sleeve outline as well as its tint.
  const clipRadius=this.fitted?`(fpBaseSleeve > 0.5 ? 0.060 : ${radius})`:radius;
  return {CUSTOM_FRAGMENT_DEFINITIONS:'varying vec3 vGarmentRestPosition;',CUSTOM_FRAGMENT_MAIN_BEGIN:`
   if (fpClip > 0.5 ${this.retainHands?`&& !(${handRegion})`:''}) {
    if (distance(vPositionW, vEyePosition.xyz) < 0.25) discard;
    ${this.glove?'':`
    ${forearmCoordinates}
    if (min(leftDistance, rightDistance) > ${clipRadius} || along > 1.0 ${this.retainHands?'':'|| along > sleeveReveal'}) discard;
    ${this.fitted?`
    if (fpBaseSleeve > 0.5 && !(${handRegion})) {
     float vis = gl_FrontFacing ? smoothstep(0.10, 0.32, along) : smoothstep(0.38, 0.46, along);
     vec2 q = mod(floor(gl_FragCoord.xy), 4.0);
     float m[16] = float[16](0.0,8.0,2.0,10.0,12.0,4.0,14.0,6.0,3.0,11.0,1.0,9.0,15.0,7.0,13.0,5.0);
     float th = (m[int(q.y * 4.0 + q.x)] + 0.5) / 16.0;
     if (vis < th) discard;
    }`:''}
    `}
   }
  `,CUSTOM_FRAGMENT_UPDATE_ALBEDO:`
   if (fpClip > 0.5 && fpBaseSleeve > 0.5 && !(${handRegion}) && !gl_FrontFacing) surfaceAlbedo *= 0.15;
  `};
 }
}

/** The existing glove skin has no intact first-person fingers; retain the avatar hand surface. */
export class FirstPersonGloveTint extends MaterialPluginBase {
 visible=false;coat=false;
 sleeveColor=new Vector3(.15,.19,.19);gloveColor=new Vector3(.10,.13,.15);
 constructor(material:PBRMaterial){super(material,'FirstPersonGloveTint',216,{},true,true);}
 getUniforms(){return {ubo:[{name:'fpGloves',size:1,type:'float'},{name:'fpCoat',size:1,type:'float'},{name:'fpSleeveColor',size:3,type:'vec3'},{name:'fpGloveColor',size:3,type:'vec3'}],fragment:'uniform float fpGloves; uniform float fpCoat; uniform vec3 fpSleeveColor; uniform vec3 fpGloveColor;'};}
 bindForSubMesh(buffer:UniformBuffer){buffer.updateFloat('fpGloves',this.visible?1:0);buffer.updateFloat('fpCoat',this.coat?1:0);buffer.updateVector3('fpSleeveColor',this.sleeveColor);buffer.updateVector3('fpGloveColor',this.gloveColor);}
 getCustomCode(shaderType:string):Record<string,string>|null {
  if(shaderType==='vertex')return {CUSTOM_VERTEX_DEFINITIONS:'varying vec3 vGloveRestPosition;',CUSTOM_VERTEX_MAIN_BEGIN:'vGloveRestPosition = position;'};
  if(shaderType==='fragment')return {CUSTOM_FRAGMENT_DEFINITIONS:'varying vec3 vGloveRestPosition;',CUSTOM_FRAGMENT_UPDATE_ALBEDO:`
   bool gloveHand = abs(vGloveRestPosition.x) > 0.174 && vGloveRestPosition.y < 0.953 && vGloveRestPosition.y > 0.70;
   if (fpGloves > 0.5 && gloveHand) surfaceAlbedo = fpGloveColor;
   if (fpCoat > 0.5 && !gloveHand) {
    vec3 lAxis = garmentLeftHand - garmentLeftForeArm;
    vec3 rAxis = garmentRightHand - garmentRightForeArm;
    float lT = dot(vPositionW - garmentLeftForeArm, lAxis) / max(dot(lAxis, lAxis), 0.000001);
    float rT = dot(vPositionW - garmentRightForeArm, rAxis) / max(dot(rAxis, rAxis), 0.000001);
    vec3 lPoint = garmentLeftForeArm + lAxis * clamp(lT, 0.0, 1.0);
    vec3 rPoint = garmentRightForeArm + rAxis * clamp(rT, 0.0, 1.0);
    float along = distance(vPositionW, lPoint) < distance(vPositionW, rPoint) ? lT : rT;
    if (along <= sleeveReveal) surfaceAlbedo = fpSleeveColor;
   }
  `};
  return null;
 }
}
