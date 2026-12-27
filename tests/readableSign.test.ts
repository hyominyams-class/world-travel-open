import {expect,it} from 'vitest';
import {missing} from './localSources';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {readableSignGeometry,createReadableSign} from '../src/life/readableSign';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Material} from '@babylonjs/core/Materials/material';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {messages} from '../src/i18n/catalog';

it('culls the inner mirrored faces in both scene handedness conventions',()=>{
 for(const rightHanded of [false,true]){
  const engine=new NullEngine(),scene=new Scene(engine);scene.useRightHandedSystem=rightHanded;
  const mesh=createReadableSign(scene,Vector3.Zero(),new Vector3(0,0,1),4,.6),p=mesh.getVerticesData('position')!,indices=mesh.getIndices()!,normals=mesh.getVerticesData('normal')!;
  for(const offset of [0,6]){const [a,b,c]=[indices[offset],indices[offset+1],indices[offset+2]].map(i=>Vector3.FromArray(p,i*3)),outward=Vector3.FromArray(normals,indices[offset]*3);expect(Vector3.Dot(Vector3.Cross(b.subtract(a),c.subtract(a)),outward)).toBeGreaterThan(0);}
  expect(mesh.sideOrientation).toBe(Material.CounterClockWiseSideOrientation);scene.dispose();engine.dispose();
 }
});

it('maps text left-to-right from either side of all four street orientations',()=>{
 for(const normal of [new Vector3(1,0,0),new Vector3(-1,0,0),new Vector3(0,0,1),new Vector3(0,0,-1)]){
  const data=readableSignGeometry(normal,4,.6);
  for(let face=0;face<2;face++){
   const offset=face*12,a=Vector3.FromArray(data.positions,offset),b=Vector3.FromArray(data.positions,offset+3);
   const outward=normal.scale(face?-1:1),viewerRight=Vector3.Cross(Vector3.Up(),outward);
   expect(Vector3.Dot(b.subtract(a),viewerRight)).toBeCloseTo(4);
   expect(data.uvs.slice(face*8,face*8+4)).toEqual([0,0,1,0]);
   expect(Vector3.Dot(a,outward)).toBeGreaterThan(0);
  }
 }
});

it.skipIf(missing('public/assets/life/myeongdong-street-v3/production.json'))('ships real display volumes and valid localized signs without overlapping old facade assets',()=>{
 const meta=JSON.parse(readFileSync('public/assets/life/myeongdong.json','utf8'));
 // Render derivatives keep the authored geometry but use content-hashed URLs.
 // Resolve the production report from the recorded source, not the render URL.
 const source=meta.ktx2?.originalPackedPath??'public'+meta.glb;
 if(meta.ktx2)expect(createHash('sha256').update(readFileSync(source)).digest('hex')).toBe(meta.ktx2.sourceSha256);
 const reportPath=source.replace(/myeongdong\.glb$/,'production.json');
 expect(reportPath).not.toBe(source);
 const report=JSON.parse(readFileSync(reportPath,'utf8'));
 expect(report.rooms).toHaveLength(30);expect(new Set(report.rooms.map((r:{kind:string})=>r.kind)).size).toBe(6);
 expect(report.rooms.every((r:{depth:number})=>r.depth>=2.5)).toBe(true);
 expect(meta.architectureAssets).toEqual([]);
 for(const sign of meta.signs)expect(messages).toHaveProperty(sign.key);
 expect(meta.signs.some((s:{side:number})=>s.side===1)).toBe(true);
 expect(meta.signs.some((s:{side:number})=>s.side===-1)).toBe(true);
});

it('preserves both surface and baked irradiance UV channels in delivered frontages',()=>{
 const meta=JSON.parse(readFileSync('public/assets/life/myeongdong.json','utf8'));
 const cafe=JSON.parse(readFileSync('public/assets/life/cafe.json','utf8'));
 for(const path of ['public'+meta.glb,'public'+cafe.glb]){
  const buffer=readFileSync(path),g=JSON.parse(buffer.subarray(20,20+buffer.readUInt32LE(12)).toString());let count=0;
  for(const mesh of g.meshes)for(const primitive of mesh.primitives)if(g.materials[primitive.material]?.name.startsWith('FrontageBaked ')){
   expect(primitive.attributes.TEXCOORD_0).toBeDefined();expect(primitive.attributes.TEXCOORD_1).toBeDefined();count++;
  }
  expect(count).toBeGreaterThan(8);
 }
});

it.skipIf(missing('assets-src/blender/myeongdong-street-v3/design.json'))('gives every Myeongdong property its own localized identity and one journey cafe',()=>{
 const design=JSON.parse(readFileSync('assets-src/blender/myeongdong-street-v3/design.json','utf8'));
 const keys=design.shops.map((s:{id:number;key?:string})=>s.key??`life.md.shop.${String(s.id).padStart(2,'0')}`);
 expect(new Set(keys).size).toBe(30);
 expect(keys.filter((k:string)=>k==='life.place.cafe')).toHaveLength(1);
 for(let locale=0;locale<3;locale++){
  expect(new Set(design.shops.map((s:{name:string[]})=>s.name[locale])).size).toBe(30);
  for(const key of [...keys,...design.tenants.map((t:{id:string})=>'life.md.tenant.'+t.id)]){
   expect((messages as Record<string,readonly string[]>)[key]?.[locale]?.length).toBeGreaterThan(0);
  }
 }
});

it('places text on both outside faces of every opaque projecting sign case',()=>{
 const meta=JSON.parse(readFileSync('public/assets/life/myeongdong.json','utf8'));
 const blades=meta.signs.filter((s:{side:number})=>s.side===0);
 for(const key of new Set(blades.map((s:{key:string})=>s.key))){
  const pair=blades.filter((s:{key:string})=>s.key===key);
  expect(pair).toHaveLength(2);
  expect(pair[0].position.slice(0,2)).toEqual(pair[1].position.slice(0,2));
  expect(Math.abs(pair[0].position[2]-pair[1].position[2])).toBeCloseTo(String(key).startsWith('life.md.tenant.')?.224:.206);
 }
});
