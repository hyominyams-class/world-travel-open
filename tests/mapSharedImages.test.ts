import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {describe,it,expect} from 'vitest';

const places={rwanda:['kigali','musanze','kinigi'],russia:['tiksi_town','tiksi_station','tiksi_tundra']};
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
describe('new-map exact shared-image dependencies',()=>{
 for(const [country,ids]of Object.entries(places))for(const id of ids)it(`${country}/${id} resolves all hashed images and its current manifest`,()=>{
  const metadata=JSON.parse(readFileSync(`public/assets/${country}/${id}.json`,'utf8'));
  const model=JSON.parse(readFileSync(`public/assets/${country}/models/manifest.json`,'utf8')).models[id];
  expect(model.url).toBe(metadata.glb);
  const file=resolve('public'+metadata.glb),bytes=readFileSync(file),g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  expect(bytes.length).toBe(model.bytes);expect(sha(bytes)).toBe(model.sha256);expect(model.sha256).toBe(metadata.contentSha256);
  expect(metadata.ktx2?.version===1).toBe(!!g.extensionsUsed?.includes('KHR_texture_basisu'));
  const resources=g.images.filter((i:{uri?:string})=>i.uri).map((i:{uri:string})=>resolve(dirname(file),i.uri));
  expect(resources.length).toBeGreaterThan(0);
  for(const resource of resources){
   expect(existsSync(resource)).toBe(true);
   expect(resource).toMatch(/\/assets\/map-render-v1\/[a-f0-9]{64}\.(png|jpg|webp|ktx2)$/);
   expect(resource.split('/').pop()!.split('.')[0]).toBe(sha(readFileSync(resource)));
  }
  expect(new Set(metadata.sharedTextures.map((url:string)=>resolve('public'+url)))).toEqual(new Set(resources));
 });
});
