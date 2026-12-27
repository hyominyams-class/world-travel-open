import {it,expect} from 'vitest';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import validator from 'gltf-validator';
import fullBody from '../src/life/playerAvatarRender.generated.json';
import firstPerson from '../src/life/playerAvatarFirstPersonRender.generated.json';
import {playerAvatars} from '../src/life/playerAvatar';
import {canUseKtx2Image} from '../src/life/ktx2';
// @ts-expect-error asset tooling is intentionally JavaScript
import {readGlb} from '../tools/architecture/glb_geometry.mjs';
const hash=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex');
it('selects the original model before requesting a texture variant that the GPU cannot use',()=>{
 expect(canUseKtx2Image({astc:{},maxTextureSize:2048},playerAvatars.woman.firstPersonTextureVariant!.textureUrl)).toBe(true);
 const uri=playerAvatars.woman.textureVariant!.textureUrl;
 expect(canUseKtx2Image({astc:{},maxTextureSize:4096},uri)).toBe(true);
 expect(canUseKtx2Image({astc:{},maxTextureSize:2048},uri)).toBe(false);
 expect(canUseKtx2Image({maxTextureSize:4096},uri)).toBe(false);
});
for(const [render,size,property]of [[fullBody,4096,'textureVariant'],[firstPerson,2048,'firstPersonTextureVariant']] as const){
it(`preserves ${size}px texture variant`+' the approved woman rig, all motions and every decoded accessor',async()=>{
 const source=await readGlb('public'+playerAvatars.woman.url),candidate=await readGlb('public'+render.glb);
 expect(hash(source.bytes)).toBe(render.ktx2.sourceSha256);expect(hash(candidate.bytes)).toBe(render.contentSha256);
 expect(playerAvatars.woman[property]?.url).toBe(render.glb);
 for(const field of ['nodes','meshes','materials','skins','animations','scenes','samplers'])expect(candidate.json[field]).toEqual(source.json[field]);
 expect(candidate.json.accessors.length).toBe(source.json.accessors.length);
 for(let i=0;i<source.json.accessors.length;i++)expect(candidate.accessor(i),`accessor ${i}`).toEqual(source.accessor(i));
 const g=source.json,image=g.images[0],view=g.bufferViews[image.bufferView];const originalBytes=source.binary.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
 expect(hash(readFileSync('public/assets/map-render-v1/'+candidate.json.images[0].uri))).toBe(hash(originalBytes));
 expect(new Set(candidate.json.textures.map((t:{extensions:{KHR_texture_basisu:{source:number}}})=>candidate.json.images[t.extensions.KHR_texture_basisu.source].uri)).size).toBe(1);
 const ktx=readFileSync('public/assets/map-render-v1/'+candidate.json.images[1].uri);expect(ktx.readUInt32LE(20)).toBe(size);expect(ktx.readUInt32LE(24)).toBe(size);expect(ktx.readUInt32LE(40)).toBe(Math.log2(size)+1);expect(ktx[ktx.readUInt32LE(48)+14]).toBe(2);
},30000);
it('introduces no core errors or new rig warnings beyond unsupported KTX2 images',async()=>{
 const before=await validator.validateBytes(new Uint8Array(readFileSync('public'+playerAvatars.woman.url)),{maxIssues:1000});
 const after=await validator.validateBytes(new Uint8Array(readFileSync('public'+render.glb)),{maxIssues:1000,externalResourceFunction:async(uri:string)=>new Uint8Array(readFileSync('public/assets/map-render-v1/'+uri))});
 const key=(m:{code:string;pointer?:string;message:string})=>JSON.stringify([m.code,m.pointer,m.message]);const old=new Set(before.issues.messages.filter(m=>m.severity===1).map(key));
 expect(before.issues.numErrors).toBe(0);expect(after.issues.numErrors).toBe(0);
 expect(after.issues.messages.filter(m=>m.severity===1&&!old.has(key(m))&&!(['VALUE_NOT_IN_LIST','IMAGE_UNRECOGNIZED_FORMAT'].includes(m.code)&&/^\/images\/[12](?:\/|$)/.test(m.pointer??'')))).toEqual([]);
},30000);

}
