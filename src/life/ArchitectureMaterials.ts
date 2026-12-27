import {Color3} from '@babylonjs/core/Maths/math.color';
import type {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
export const architectureRoles=['wall','frame','glass','farInterior','nearInterior','screen','fixture'] as const;
export type ArchitectureRole=typeof architectureRoles[number];
export interface ArchitectureMaterialBinding {material:PBRMaterial;role:ArchitectureRole;buildingId:string;emission:Color3;nightScale:number}
export function isArchitectureRole(value:unknown):value is ArchitectureRole{return architectureRoles.includes(value as ArchitectureRole);}
/** Explicit roles apply only to opted-in assets; old assets retain their existing lighting. */
export function applyArchitectureNight(bindings:ArchitectureMaterialBinding[],night:number){
 const n=Math.max(0,Math.min(1,night));
 for(const b of bindings){
  const lit=b.role==='farInterior'||b.role==='nearInterior'||b.role==='fixture'||b.role==='screen';
  b.material.emissiveColor=lit?b.emission.scale((b.role==='screen'?.3+.7*n:n)*b.nightScale):Color3.Black();
  b.material.environmentIntensity=b.role==='glass'?.9:.65+.35*(1-n);
 }
}
export function architectureLod(distance:number,current:number,thresholds:readonly[number,number]){
 const [near,far]=thresholds;let next=distance<near?0:distance<far?1:2;
 if(next>current&&distance<(current===0?near:far)+2)next=current;
 if(next<current&&distance>(current===2?far:near)-2)next=current;
 return next;
}
