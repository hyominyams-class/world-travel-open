import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type {UniformBuffer} from '@babylonjs/core/Materials/uniformBuffer';
import type {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {ThirdPersonPlayer} from '../../life/ThirdPersonPlayer';

const sleeveUniforms=['egyptLeftArm','egyptLeftForeArm','egyptLeftWrist','egyptRightArm','egyptRightForeArm','egyptRightWrist'];
const wristUniforms=['egyptLeftForeWorld','egyptLeftWristWorld','egyptRightForeWorld','egyptRightWristWorld'];
const sleeveDeclarations='uniform float egyptOutfitWorn; uniform float egyptFirstPersonHands;'+[...sleeveUniforms,...wristUniforms].map(name=>'uniform vec3 '+name+';').join('');

/** Hide the covered source garments while retaining its original face/hand atlas.
 * Select in the authored rest pose so coverage stays attached during animation.
 */
export class EgyptOutfitCoverage extends MaterialPluginBase {
 worn=false;firstPersonHands=false;
 constructor(material:PBRMaterial,private sleeveJoints:Vector3[],private player:ThirdPersonPlayer){super(material,'EgyptOutfitCoverage',210,{},true,true);}
 getUniforms(){return {ubo:[{name:'egyptOutfitWorn',size:1,type:'float'},{name:'egyptFirstPersonHands',size:1,type:'float'},...[...sleeveUniforms,...wristUniforms].map(name=>({name,size:3,type:'vec3'}))],vertex:sleeveDeclarations,fragment:sleeveDeclarations};}
 bindForSubMesh(buffer:UniformBuffer){
  buffer.updateFloat('egyptOutfitWorn',this.worn?1:0);buffer.updateFloat('egyptFirstPersonHands',this.firstPersonHands?1:0);for(let i=0;i<sleeveUniforms.length;i++)buffer.updateVector3(sleeveUniforms[i],this.sleeveJoints[i]);
  if(this.worn&&this.firstPersonHands)for(const [i,name]of ['LeftForeArm','LeftHand','RightForeArm','RightHand'].entries()){const node=this.player.rigNodes.get(name);if(node){node.computeWorldMatrix(true);buffer.updateVector3(wristUniforms[i],node.getAbsolutePosition());}}
 }
 getCustomCode(shaderType:string):Record<string,string>|null{
  if(shaderType==='vertex')return {
   CUSTOM_VERTEX_DEFINITIONS:'varying vec3 vEgyptOutfitRestPosition;',
   CUSTOM_VERTEX_MAIN_BEGIN:'vEgyptOutfitRestPosition = position;',
   CUSTOM_VERTEX_UPDATE_POSITION:`
    vec3 p = vEgyptOutfitRestPosition;
    bool hand = abs(p.x) > 0.174 && p.y < 0.953 && p.y > 0.70;
    if (egyptOutfitWorn > 0.5 && egyptFirstPersonHands > 0.5 && !hand) {
     vec3 shoulder = p.x > 0.0 ? egyptLeftArm : egyptRightArm;
     vec3 elbow = p.x > 0.0 ? egyptLeftForeArm : egyptRightForeArm;
     vec3 wrist = p.x > 0.0 ? egyptLeftWrist : egyptRightWrist;
     vec3 a = p.y > elbow.y ? shoulder : elbow;
     vec3 b = p.y > elbow.y ? elbow : wrist;
     vec3 axis = b - a;
     vec3 centre = a + axis * clamp(dot(p - a, axis) / max(dot(axis, axis), 0.000001), 0.0, 1.0);
     vec3 radial = p - centre;
     // A fitted 3.5 cm radius keeps the cuff behind the hand, including open-palm touches.
     positionUpdated = centre + radial * min(1.0, 0.035 / max(length(radial), 0.000001));
    }
   `,
  };
  if(shaderType==='fragment')return {
   CUSTOM_FRAGMENT_DEFINITIONS:'varying vec3 vEgyptOutfitRestPosition;',
   CUSTOM_FRAGMENT_MAIN_BEGIN:`
    if (egyptOutfitWorn > 0.5) {
     vec3 p = vEgyptOutfitRestPosition;
     bool hand = abs(p.x) > 0.174 && p.y < 0.953 && p.y > 0.70;
     bool coveredClothes = p.y > 0.148 && p.y < 1.445 && !hand;
     bool coveredHair = p.y > 1.445 && (p.z < -0.035 || (abs(p.x) > 0.095 && p.y < 1.57));
     // First-person arms use the fitted avatar sleeve; the loose tunic sleeve stays hidden.
     if (egyptFirstPersonHands > 0.5) {
      vec3 fore = p.x > 0.0 ? egyptLeftForeWorld : egyptRightForeWorld;
      vec3 wrist = p.x > 0.0 ? egyptLeftWristWorld : egyptRightWristWorld;
      vec3 along = (wrist - fore) / max(length(wrist - fore), 0.000001);
      vec3 leftAxis = egyptLeftWristWorld - egyptLeftForeWorld;
      vec3 rightAxis = egyptRightWristWorld - egyptRightForeWorld;
      vec3 leftClosest = egyptLeftForeWorld + leftAxis * clamp(dot(vPositionW - egyptLeftForeWorld, leftAxis) / max(dot(leftAxis, leftAxis), 0.000001), 0.0, 1.0);
      vec3 rightClosest = egyptRightForeWorld + rightAxis * clamp(dot(vPositionW - egyptRightForeWorld, rightAxis) / max(dot(rightAxis, rightAxis), 0.000001), 0.0, 1.0);
      if (!hand && (min(distance(vPositionW, leftClosest), distance(vPositionW, rightClosest)) > 0.10 || distance(vPositionW, vEyePosition.xyz) < 0.25 || dot(vPositionW - wrist, along) > 0.00)) discard;
     } else if (coveredClothes || coveredHair) discard;
    }
   `,
   CUSTOM_FRAGMENT_UPDATE_ALBEDO:`
    if (egyptOutfitWorn > 0.5 && egyptFirstPersonHands > 0.5) {
     vec3 p = vEgyptOutfitRestPosition;
     bool hand = abs(p.x) > 0.174 && p.y < 0.953 && p.y > 0.70;
     if (!hand) surfaceAlbedo = vec3(0.83, 0.78, 0.66);
    }
    if (egyptOutfitWorn > 0.5 && vEgyptOutfitRestPosition.y > 0.10 && vEgyptOutfitRestPosition.y < 0.17
      && surfaceAlbedo.b > surfaceAlbedo.r * 1.15) discard;
   `,
  };
  return null;
 }
}
