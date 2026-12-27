interface TextureDimensions {
 width:number;height:number;format:number;type:number;generateMipMaps:boolean;
}

interface CachedTexture extends TextureDimensions {
 source:number;isReady:boolean;isCube:boolean;
 isRenderTarget?:boolean;is3D?:boolean;is2DArray?:boolean;isMultiview?:boolean;
}

/** Payload size of a WebGL 2D texture. Enum values are shared by Babylon and GL for compressed formats. */
export function texturePayloadBytes(texture:TextureDimensions):number|null{
 let {width,height}=texture;
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1)return null;
 const {format,type,generateMipMaps}=texture;
 let blockWidth=1,blockHeight=1,bytesPerBlock:number|undefined;
 const astcIndex=format>=37808&&format<=37821?format-37808:format>=37840&&format<=37853?format-37840:-1;
 if(astcIndex>=0){
  const dimensions=[[4,4],[5,4],[5,5],[6,5],[6,6],[8,5],[8,6],[8,8],[10,5],[10,6],[10,8],[10,10],[12,10],[12,12]];
  [blockWidth,blockHeight]=dimensions[astcIndex];
  bytesPerBlock=16;
 }else if([33776,33777,35916,35917,36196,37488,37489,37492,37493,37494,37495].includes(format)){
  // BC1, ETC1, ETC2 RGB/punchthrough and single-channel EAC.
  blockWidth=blockHeight=4;bytesPerBlock=8;
 }else if([33778,33779,35918,35919,36492,36493,36494,36495,37490,37491,37496,37497].includes(format)){
  // BC2/BC3, BPTC, two-channel EAC and ETC2 RGBA.
  blockWidth=blockHeight=4;bytesPerBlock=16;
 }else{
  const channels:Record<number,number>={0:1,1:1,2:2,4:3,5:4,6:1,7:2};
  const elementBytes:Record<number,number>={0:1,1:4,2:2};
  if(channels[format]&&elementBytes[type])bytesPerBlock=channels[format]*elementBytes[type];
 }
 if(bytesPerBlock===undefined)return null;
 let bytes=0;
 while(true){
  bytes+=Math.ceil(width/blockWidth)*Math.ceil(height/blockHeight)*bytesPerBlock;
  if(!generateMipMaps||(width===1&&height===1))break;
  width=Math.max(1,Math.floor(width/2));height=Math.max(1,Math.floor(height/2));
 }
 return Number.isSafeInteger(bytes)?bytes:null;
}

/** Count ready URL-backed 2D allocations once. Unknown formats are explicit. */
export function summarizeUrlTextureMemory(textures:readonly CachedTexture[],estimate=texturePayloadBytes){
 let bytes=0,known=0,unknown=0,notReady=0;
 const byFormat:Record<string,{count:number;bytes:number;unknown:number}>={};
 for(const texture of new Set(textures)){
  if(texture.source!==1||texture.isCube||texture.isRenderTarget||texture.is3D||texture.is2DArray||texture.isMultiview)continue;
  if(!texture.isReady){notReady++;continue;}
  const format=String(texture.format),row=byFormat[format]??={count:0,bytes:0,unknown:0};
  row.count++;
  const payload=estimate(texture);
  if(payload===null){unknown++;row.unknown++;continue;}
  known++;bytes+=payload;row.bytes+=payload;
 }
 return {bytes,known,unknown,notReady,byFormat};
}
