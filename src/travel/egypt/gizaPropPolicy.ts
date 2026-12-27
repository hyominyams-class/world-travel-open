import type {GraphicsQuality} from '../../life/graphicsQuality';
export type GizaPropKind='rubble'|'basket'|'canopy';
export type GizaPropTextureLod={
 models:{url:string;sha256:string;sourceSha256:string}[];material:string;
 textureUrl:string;textureSha256:string;
 originalUrl:string;originalSha256:string;
};
export interface GizaPropAsset{kind:GizaPropKind;urls:[string,string,string];textureLod?:GizaPropTextureLod}
export interface GizaPropPlacement{id:string;kind:GizaPropKind;at:number[];yaw:number;scale:number}
export function gizaPropWantsOriginal(kind:GizaPropKind,distance:number,fov:number,height:number,alreadyNear:boolean){
 const referenceDistance=distance*Math.tan(fov/2)*1080/(Math.tan(.78/2)*height);
 const near=kind==='rubble'?14:7;
 return height>0&&Number.isFinite(referenceDistance)&&referenceDistance<near*(alreadyNear?1.25:1);
}
/** Static prop groups share one source per LOD; only nearby small props cast shadows. */
export function gizaPropLod(kind:GizaPropKind,distance:number):0|1|2{
 const near=kind==='canopy'?20:kind==='rubble'?22:12,medium=kind==='canopy'?65:kind==='rubble'?65:32;
 return distance<near?0:distance<medium?1:2;
}
export function selectGizaProps(rows:readonly{id:string;kind:GizaPropKind;distance:number;visible:boolean}[],quality:GraphicsQuality){
 const rocks=quality==='high'?16:12;
 return [...rows].filter(r=>r.distance<(r.kind==='canopy'?180:r.kind==='rubble'?r.visible?170:160:r.visible?66:60)).sort((a,b)=>(a.distance-(a.visible?2:0))-(b.distance-(b.visible?2:0))||a.id.localeCompare(b.id)).reduce<{ids:string[];rocks:number}>((a,r)=>{if(r.kind!=='rubble'||a.rocks++<rocks)a.ids.push(r.id);return a;},{ids:[],rocks:0}).ids;
}
