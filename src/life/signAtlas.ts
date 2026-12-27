import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Material} from '@babylonjs/core/Materials/material';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {Scene} from '@babylonjs/core/scene';
import type {ICanvasRenderingContext} from '@babylonjs/core/Engines/ICanvas';
import {createReadableSign} from './readableSign';

/** How one localized sign is painted. `key` picks the text and, for a few shops, the type. */
export interface SignStyle{key:string;width:number;height:number;color:string;background:string;font?:'serif'|'sans';weight?:number}
export interface PlacedSign extends Partial<Omit<SignStyle,'key'>>{key:string;position:number[];side:number}
export interface AtlasRect{x:number;y:number;width:number;height:number}

export const SIGN_DEFAULTS={width:2.9,height:.42,color:'#f3efe3',background:'#263e3d'} as const;
/** 3-2 (`signAtlas`): texel density in the shared sign texture. Landscape boards keep
 * about their former density (1024 px over 3.7–5.7 m); upright blades, whose stacked
 * glyphs are narrow, get more. The atlas shrinks uniformly if it would pass maxHeight. */
export const SIGN_ATLAS={width:4096,maxHeight:4096,pixelsPerMetre:256,portraitPixelsPerMetre:320,padding:2} as const;

/** Canvas size a sign was drawn at on its own texture: 1024 along the long side. */
export function signTextureSize(width:number,height:number):{width:number;height:number}{
 return height>width?{width:Math.max(192,Math.round(1024*width/height)),height:1024}:{width:1024,height:Math.max(96,Math.round(1024*height/width))};
}

/** Paint a sign's background and centred text into a tw×th canvas region. The atlas
 * scales this region into its own rectangle, so both paths lay text out identically. */
export function paintSign(ctx:ICanvasRenderingContext,tw:number,th:number,style:SignStyle,label:string,korean:boolean):void{
 const portrait=style.height>style.width;
 const family=style.font==='serif'||(!style.font&&(style.key==='life.shop.books'||style.key==='life.street.bakery'))?'Georgia, AppleMyungjo, serif':'Arial, Apple SD Gothic Neo, sans-serif';
 const weight=style.weight??(style.key==='life.shop.beauty'?400:style.key==='life.shop.fashion'?700:family.startsWith('Georgia')?500:600);
 const lines=portrait?(korean?Array.from(label.replace(/\s/g,'')):label.split(' ')):[label];
 ctx.fillStyle=style.background;ctx.fillRect(0,0,tw,th);ctx.font=`${weight} 144px ${family}`;
 const measured=Math.max(...lines.map(line=>ctx.measureText(line).width),1);
 const size=Math.min(144,144*(tw-48)/measured,(th-40)/(lines.length*1.18));ctx.font=`${weight} ${size}px ${family}`;ctx.fillStyle=style.color;
 lines.forEach((line,i)=>ctx.fillText(line,(tw-ctx.measureText(line).width)/2,th/2+size*.35+(i-(lines.length-1)/2)*size*1.18));
}

/** Shelf packing, tallest first: each item goes into the first shelf column it fits
 * under, else a new column on the first shelf with room, else a new shelf. Each rectangle
 * keeps `padding` texels of its own background around it so bilinear sampling never
 * reaches a neighbour. */
export function layoutSignAtlas(sizes:readonly {width:number;height:number}[],atlasWidth:number=SIGN_ATLAS.width,padding:number=SIGN_ATLAS.padding):{width:number;height:number;rects:AtlasRect[]}{
 const rects:AtlasRect[]=new Array(sizes.length);
 const order=sizes.map((_,i)=>i).sort((a,b)=>sizes[b].height-sizes[a].height||sizes[b].width-sizes[a].width);
 const shelves:{y:number;height:number;used:number;columns:{x:number;width:number;used:number}[]}[]=[];
 let bottom=0;
 for(const i of order){
  const width=Math.min(sizes[i].width,atlasWidth-2*padding),height=sizes[i].height,w=width+2*padding,h=height+2*padding;
  let at:{x:number;y:number}|undefined;
  for(const shelf of shelves){
   const column=shelf.columns.find(c=>w<=c.width&&c.used+h<=shelf.height);
   if(column){at={x:column.x,y:shelf.y+column.used};column.used+=h;break;}
   if(shelf.used+w<=atlasWidth){at={x:shelf.used,y:shelf.y};shelf.columns.push({x:shelf.used,width:w,used:h});shelf.used+=w;break;}
  }
  if(!at){at={x:0,y:bottom};shelves.push({y:bottom,height:h,used:w,columns:[{x:0,width:w,used:h}]});bottom+=h;}
  rects[i]={x:at.x+padding,y:at.y+padding,width,height};
 }
 return {width:atlasWidth,height:Math.max(4,Math.ceil(bottom/4)*4),rects};
}

/** Texel size of each style in the atlas, scaled down together until the layout fits.
 * Of the widths (64-texel steps up to SIGN_ATLAS.width) that hold the widest sign, the
 * one giving the smallest texture wins; WebGL2 samples such non-power-of-two textures
 * without mipmaps, as every sign texture already did. */
export function planSignAtlas(styles:readonly SignStyle[]):{width:number;height:number;rects:AtlasRect[];scale:number}{
 for(let scale=1;;scale*=.9){
  const sizes=styles.map(s=>{const ppm=(s.height>s.width?SIGN_ATLAS.portraitPixelsPerMetre:SIGN_ATLAS.pixelsPerMetre)*scale;return {width:Math.max(8,Math.round(s.width*ppm)),height:Math.max(8,Math.round(s.height*ppm))};});
  const widest=Math.max(...sizes.map(s=>s.width))+2*SIGN_ATLAS.padding;
  let best:ReturnType<typeof layoutSignAtlas>|undefined;
  for(let width=Math.min(SIGN_ATLAS.width,Math.ceil(widest/64)*64);width<=SIGN_ATLAS.width;width+=64){
   const layout=layoutSignAtlas(sizes,width);
   if(layout.height<=SIGN_ATLAS.maxHeight&&(!best||layout.width*layout.height<best.width*best.height))best=layout;
  }
  if(best)return {...best,scale};
  if(scale<.2)return {...layoutSignAtlas(sizes),scale};
 }
}

/** Map a sign quad's 0–1 UVs into its atlas rectangle. The texture uploads with Y
 * inverted, so canvas row y sits at v = 1 - y / height. */
export function atlasUvs(uvs:ArrayLike<number>,rect:AtlasRect,atlasWidth:number,atlasHeight:number):number[]{
 const out:number[]=[],bottom=1-(rect.y+rect.height)/atlasHeight;
 for(let i=0;i<uvs.length;i+=2)out.push((rect.x+uvs[i]*rect.width)/atlasWidth,bottom+uvs[i+1]*rect.height/atlasHeight);
 return out;
}

export const signStyleKey=(s:SignStyle)=>JSON.stringify([s.key,s.width,s.height,s.color,s.background,s.font,s.weight]);
export function signStyle(sign:PlacedSign):SignStyle{
 return {key:sign.key,width:sign.width??SIGN_DEFAULTS.width,height:sign.height??SIGN_DEFAULTS.height,color:sign.color??SIGN_DEFAULTS.color,background:sign.background??SIGN_DEFAULTS.background,font:sign.font,weight:sign.weight};
}

/** All of a place's authored signs as one mesh and one material over one texture,
 * instead of one draw, material and texture per sign. `render` repaints every label,
 * for a language change. */
export class SignAtlas{
 private constructor(readonly mesh:Mesh,readonly texture:DynamicTexture,readonly material:StandardMaterial,private styles:SignStyle[],private rects:AtlasRect[],private scale:number,
  private label:(key:string)=>string,private korean:()=>boolean){}
 static create(scene:Scene,signs:readonly PlacedSign[],label:(key:string)=>string,korean:()=>boolean):SignAtlas|undefined{
  if(!signs.length)return undefined;
  const styles:SignStyle[]=[],index=new Map<string,number>();
  const styleOf=signs.map(sign=>{const style=signStyle(sign),key=signStyleKey(style);let i=index.get(key);if(i===undefined){i=styles.length;styles.push(style);index.set(key,i);}return i;});
  const plan=planSignAtlas(styles);
  const texture=new DynamicTexture('Localized sign atlas',{width:plan.width,height:plan.height},scene,false);
  const planes=signs.map((sign,i)=>{
   const style=styles[styleOf[i]],normal=sign.side?new Vector3(-sign.side,0,0):new Vector3(0,0,1);
   const plane=createReadableSign(scene,Vector3.FromArray(sign.position),normal,style.width,style.height);
   plane.setVerticesData('uv',atlasUvs(plane.getVerticesData('uv')!,plan.rects[styleOf[i]],plan.width,plan.height));
   return plane;
  });
  const mesh=Mesh.MergeMeshes(planes,true,true);
  if(!mesh){for(const p of planes)p.dispose();texture.dispose();return undefined;}
  // Keep the name the storefront reflection probe and QA tools look for.
  mesh.name='Readable world sign';mesh.sideOrientation=Material.CounterClockWiseSideOrientation;mesh.isPickable=false;
  mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();
  const material=new StandardMaterial('Sign paint',scene);material.diffuseTexture=texture;material.emissiveTexture=texture;
  material.emissiveColor=new Color3(.45,.45,.45);material.backFaceCulling=false;mesh.material=material;
  const atlas=new SignAtlas(mesh,texture,material,styles,plan.rects,plan.scale,label,korean);atlas.render();return atlas;
 }
 get stats(){return {signs:this.mesh.getTotalVertices()/8,styles:this.styles.length,width:this.texture.getSize().width,height:this.texture.getSize().height,scale:this.scale};}
 render():void{
  const ctx=this.texture.getContext(),korean=this.korean();
  this.styles.forEach((style,i)=>{
   const rect=this.rects[i],p=SIGN_ATLAS.padding,size=signTextureSize(style.width,style.height);
   ctx.fillStyle=style.background;ctx.fillRect(rect.x-p,rect.y-p,rect.width+2*p,rect.height+2*p);
   ctx.save();ctx.beginPath();ctx.rect(rect.x,rect.y,rect.width,rect.height);ctx.clip();
   ctx.translate(rect.x,rect.y);ctx.scale(rect.width/size.width,rect.height/size.height);
   paintSign(ctx,size.width,size.height,style,this.label(style.key),korean);ctx.restore();
  });
  this.texture.update(true);
 }
}
