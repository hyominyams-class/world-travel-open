import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {readGlb,writeGlb} from '../architecture/glb_geometry.mjs';
import validator from 'gltf-validator';

const cli=(...args)=>execFileSync('npx',['--yes','--package=@gltf-transform/cli@4.5.0','gltf-transform',...args],{stdio:'inherit'});
for(const [id,source,out]of (process.argv.includes('--cafe-v4')?[
 ['cafe','assets-src/blender/cafe-street-v4/uncompressed.glb','public/assets/life/cafe-street-v4/cafe.glb'],
]:[
 ['myeongdong','assets-src/blender/myeongdong-frontage-v2/baked.glb','public/assets/life/myeongdong-frontage-v2/myeongdong.glb'],
 ['cafe','assets-src/blender/cafe-street-v3/uncompressed.glb','public/assets/life/cafe-street-v3/cafe.glb'],
])){
 const dir=source.slice(0,source.lastIndexOf('/'));
 cli('optimize',source,`${dir}/optimized.glb`,'--compress','meshopt','--flatten','false','--join','false','--instance','false','--palette','false','--prune','false','--simplify','false','--texture-compress','webp','--texture-size','1024');
 cli('tangents',`${dir}/optimized.glb`,`${dir}/tangents.glb`);
 const g=await readGlb(`${dir}/tangents.glb`);
 for(const m of g.json.meshes)for(const p of m.primitives)if(!g.json.materials[p.material]?.normalTexture)delete p.attributes.TANGENT;
 await writeGlb(`${dir}/tangent-clean.glb`,g.json,g.binary);
 cli('meshopt',`${dir}/tangent-clean.glb`,`${dir}/delivery.glb`);
 const bytes=await fs.readFile(`${dir}/delivery.glb`),result=await validator.validateBytes(new Uint8Array(bytes));
 if(result.issues.numErrors||result.issues.numWarnings)throw Error(`${id}: glTF validation failed`);
 await fs.copyFile(`${dir}/delivery.glb`,out);
 const path=`public/assets/life/${id}.json`,meta=JSON.parse(await fs.readFile(path,'utf8'));
 if(id==='cafe'){
  const next=JSON.parse(await fs.readFile(`${dir}/cafe.json`,'utf8'));
  for(const key of ['glb','signs','frontageBake','streetFrontageRevision'])meta[key]=next[key];
 }else{
  const bake=JSON.parse(await fs.readFile('public/assets/life/myeongdong-frontage-v2/bake.json','utf8'));
  meta.frontageBake={texture:'/assets/life/myeongdong-frontage-v2/irradiance-clean.png',scale:bake.scale};
 }
 await fs.writeFile(path,JSON.stringify(meta,null,2));
}
