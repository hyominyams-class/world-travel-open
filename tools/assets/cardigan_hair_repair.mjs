import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { readGlb, writeGlb } from '../architecture/glb_geometry.mjs';

// Image codec only; the repair artwork is supplied separately by imagegen.
const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP_PATH || 'sharp');
const dir = 'assets-src/characters/cardigan-protagonist-v1/hair-repair';
await fs.mkdir(dir, { recursive: true });
const source = await readGlb('public/assets/characters/player-cardigan-v1.glb');
const primitive = source.json.meshes[0].primitives[0];
const pos = source.accessor(primitive.attributes.POSITION), uv = source.accessor(primitive.attributes.TEXCOORD_0), indices = source.accessor(primitive.indices);
const imageView = source.json.bufferViews[source.json.images[0].bufferView];
const originalPng = source.binary.subarray(imageView.byteOffset, imageView.byteOffset + imageView.byteLength);
assert.equal(crypto.createHash('sha256').update(originalPng).digest('hex'), '3477ca06521c5abc59e3045522d4ad5c8fd437ae42342338ecbd07270f9c04f6', 'Repair selection is specific to the inspected original atlas');
const { data: pixels, info } = await sharp(originalPng).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const size = info.width;
assert.equal(size, 4096); assert.equal(info.height, size);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function raster(a,b,c,w,h,visit) {
  const area=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
  if(Math.abs(area)<1e-8)return;
  const x0=clamp(Math.floor(Math.min(a[0],b[0],c[0])),0,w-1),x1=clamp(Math.ceil(Math.max(a[0],b[0],c[0])),0,w-1);
  const y0=clamp(Math.floor(Math.min(a[1],b[1],c[1])),0,h-1),y1=clamp(Math.ceil(Math.max(a[1],b[1],c[1])),0,h-1);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const p=((b[1]-c[1])*(x+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/area;
    const q=((c[1]-a[1])*(x+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/area;
    if(p>=-1e-5&&q>=-1e-5&&p+q<=1.00001)visit(x,y,p,q,1-p-q);
  }
}
// Deliberately conservative, model-space volumes; no global brown/color mask.
// Front/ears/neck and clothing must stay outside the repair volume.
function hairRegion(x,y,z) {
  // Protect the forehead/face/ears, neck and the shoulder clothing explicitly.
  if(y<1.34 && !(Math.abs(x)<.045 && z<-.12 && y>1.25))return false;
  if(z>-.025 && y>1.445 && y<1.605 && Math.abs(x)<.088)return false;
  return y>1.605 || (y>1.41 && z<-.040) || (y>1.34 && z<-.092)
    || (y>1.38 && y<1.57 && Math.abs(x)>.098 && z<.015)
    || (y>1.345 && y<1.465 && Math.abs(x)>.075 && Math.abs(x)<.15 && z>.01)
    || (Math.abs(x)<.045 && z<-.12 && y>1.25);
}
const mask = new Uint8Array(size*size);
for(let t=0;t<indices.length;t+=3){
  const ids=indices.slice(t,t+3);
  if(Math.max(...ids.map(i=>pos[3*i+1]))<1.22)continue;
  raster(...ids.map(i=>[uv[2*i]*size,uv[2*i+1]*size]),size,size,(x,y,a,b,c)=>{
    const weights=[a,b,c],p=[0,0,0];
    for(let k=0;k<3;k++)for(let axis=0;axis<3;axis++)p[axis]+=weights[k]*pos[ids[k]*3+axis];
    if(hairRegion(...p))mask[y*size+x]=255;
  });
}
await sharp(mask,{raw:{width:size,height:size,channels:1}}).png().toFile(`${dir}/surface-mask.png`);
await fs.writeFile(`${dir}/original-atlas.png`,originalPng);
const candidatePath=process.argv[2];
let edited = pixels;
if(candidatePath){
  const candidate=await sharp(candidatePath).resize(size,size).removeAlpha().raw().toBuffer();
  edited=Buffer.from(pixels);
  let changed=0;const changedMask=new Uint8Array(mask.length);
  for(let i=0;i<mask.length;i++)if(mask[i]){
    const j=i*3;
    // Only the chalky/skin-colored loss, not intact brown strand shading.
    const light=Math.min(pixels[j],pixels[j+1],pixels[j+2]);
    const alpha=clamp((light-85)/55,0,1);
    if(!alpha)continue;
    // Reject generated pixels which are not plausible chestnut hair.
    const [r,g,b]=candidate.subarray(j,j+3);
    if(r>155||g>120||b>110||r<g||g<b-5)continue;
    for(let k=0;k<3;k++)edited[j+k]=Math.round(pixels[j+k]*(1-alpha)+candidate[j+k]*alpha);
    if(!edited.subarray(j,j+3).equals(pixels.subarray(j,j+3))){changed++;changedMask[i]=255;}
  }
  await sharp(edited,{raw:{width:size,height:size,channels:3}}).png().toFile(`${dir}/restored-atlas.png`);
  await sharp(changedMask,{raw:{width:size,height:size,channels:1}}).png().toFile(`${dir}/changed-pixels.png`);
  const texture=await fs.readFile(`${dir}/restored-atlas.png`);
  const json=structuredClone(source.json), chunks=[];let byteLength=0;
  const append=bytes=>{const pad=Buffer.alloc((4-byteLength%4)%4);chunks.push(pad);byteLength+=pad.length;const offset=byteLength;chunks.push(Buffer.from(bytes));byteLength+=bytes.length;return offset;};
  for(let i=0;i<json.bufferViews.length;i++){
    const v=json.bufferViews[i],comp=v.extensions?.EXT_meshopt_compression;
    if(i===json.images[0].bufferView){v.byteOffset=append(texture);v.byteLength=texture.length;}
    else if(comp){const start=comp.byteOffset??0;comp.byteOffset=append(source.binary.subarray(start,start+comp.byteLength));}
    else if(v.buffer===0){const start=v.byteOffset??0;v.byteOffset=append(source.binary.subarray(start,start+v.byteLength));}
  }
  const binary=Buffer.concat(chunks);
  json.buffers[0].byteLength=binary.length;
  const output='public/assets/characters/player-cardigan-hair-v2.glb';
  await writeGlb(output,json,binary);
  const check=await readGlb(output);
  for(let i=0;i<json.accessors.length;i++)assert.deepEqual(check.accessor(i),source.accessor(i));
  for(const key of ['nodes','skins','meshes','animations','materials'])assert.deepEqual(check.json[key],source.json[key]);
  let outside=0;for(let i=0;i<mask.length;i++)if(!mask[i]&&!edited.subarray(i*3,i*3+3).equals(pixels.subarray(i*3,i*3+3)))outside++;
  assert.equal(outside,0);
  await fs.writeFile(`${dir}/verification.json`,JSON.stringify({output,changedPixels:changed,outsideMaskChangedPixels:outside,allAccessorsExact:true,nodesSkinsMeshesAnimationsMaterialsExact:true,originalPngSha256:crypto.createHash('sha256').update(originalPng).digest('hex'),textureSize:[size,size]},null,2)+'\n');
  console.log({changed,outside,output});
}
// Orthographic diagnostic renders from original geometry/UV, no model changes.
for(const [name,axis,sign] of [['front',0,1],['back',0,-1],['side',2,1]]){
  const w=800,h=1000,zbuf=new Float32Array(w*h).fill(-Infinity),out=Buffer.alloc(w*h*3,36),overlay=Buffer.alloc(w*h*3,36);
  for(let t=0;t<indices.length;t+=3){
    const ids=indices.slice(t,t+3);if(Math.max(...ids.map(i=>pos[i*3+1]))<1.18)continue;
    const verts=ids.map(i=>[(pos[i*3+axis]*sign+.21)/.42*w,(1.70-pos[i*3+1])/.525*h]);
    raster(...verts,w,h,(x,y,a,b,c)=>{
      const weights=[a,b,c],p=[0,0,0];let u=0,v=0;
      for(let k=0;k<3;k++){for(let k2=0;k2<3;k2++)p[k2]+=weights[k]*pos[ids[k]*3+k2];u+=weights[k]*uv[ids[k]*2];v+=weights[k]*uv[ids[k]*2+1];}
      const d=p[axis===0?2:0]*sign,idx=y*w+x;if(d<zbuf[idx])return;zbuf[idx]=d;
      const tx=clamp(Math.floor(u*size),0,size-1),ty=clamp(Math.floor(v*size),0,size-1),ti=(ty*size+tx)*3;
      const rgb=edited.subarray(ti,ti+3);rgb.copy(out,idx*3);rgb.copy(overlay,idx*3);
      if(hairRegion(...p)){overlay[idx*3]=Math.round(rgb[0]*.4);overlay[idx*3+1]=Math.round(rgb[1]*.4+150);overlay[idx*3+2]=Math.round(rgb[2]*.4+40);}
    });
  }
  await sharp(out,{raw:{width:w,height:h,channels:3}}).png().toFile(`${dir}/${name}-${candidatePath?'after':'before'}.png`);
  await sharp(overlay,{raw:{width:w,height:h,channels:3}}).png().toFile(`${dir}/${name}-selection.png`);
}
