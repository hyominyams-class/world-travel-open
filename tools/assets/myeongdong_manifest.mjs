/** Rebuild the sidecar after an export resumed from the editable .blend.
 * Positions follow the authored cases in build_myeongdong_street_v3.py.
 */
import fs from 'node:fs/promises';
const src='assets-src/blender/myeongdong-street-v3',out='public/assets/life/myeongdong-street-v3';
const design=JSON.parse(await fs.readFile(src+'/design.json','utf8'));
const base=JSON.parse(await fs.readFile('public/assets/life/myeongdong.json','utf8'));
const report=JSON.parse(await fs.readFile('public/assets/life/myeongdong-frontage-v2/production.json','utf8'));
const colors={olive:'#17392d',wine:'#642530',navy:'#1f344c',ivory:'#ded5ba',charcoal:'#20272b',ochre:'#8b622a',cobalt:'#244b7a',rose:'#88565c',terracotta:'#914a32'};
const signs=[];
for(const r of report.rooms){
 const d=design.shops[r.id],i=r.id,w=r.width,z=r.z,side=r.side,front=r.front,key=d.key??'life.md.shop.'+String(i).padStart(2,'0');
 const font=['bakery','books'].includes(r.kind)?'serif':'sans',weight=d.sign==='letters'?500:650;
 const sh={letters:.76,framed:.90,slim:.53}[d.sign],sy=3.35+(d.sign==='letters'?.08:-.04);
 const color=d.accent==='ivory'?'#26302f':'#f4ebd6';
 signs.push({position:[side*(front-.329),sy,z],key,side,width:w-.52,height:sh-.20,color,background:colors[d.accent],font,weight});
 if(d.blade){
  const bh=1.65+(i%4)*.30,bw=.64+(i%3)*.10,by=4.5+bh*.35,u=i%2?-w*.37:w*.37;
  signs.push({position:[side*(front-.96),by,z-u-.103],side:0,key,width:bw-.10,height:bh-.16,color:d.accent==='ivory'?'#27382f':'#f1e6d3',background:colors[d.accent],font:r.kind==='bakery'?'serif':'sans'});
 }
 for(const t of design.tenants.filter(t=>t.shop===i)){
  const tk='life.md.tenant.'+t.id;
  signs.push({position:[side*(front-1.06),t.y,z-w*.35-.112],side:0,key:tk,width:.67,height:2.34,color:t.accent==='ivory'?'#303d35':'#f6eddb',background:colors[t.accent],font:'sans'});
  signs.push({position:[side*(front-.226),4.20,z],side,key:tk,width:w-.45,height:.35,color:t.accent==='ivory'?'#26302f':'#f4ebd6',background:colors[t.accent],font,weight});
 }
 Object.assign(r,{name:d.name[0],messageKey:key,design:d});
}
// The opaque blade case separates its two faces: place readable surfaces outside both.
for(const sign of [...signs].filter(s=>s.side===0)){
 const halfDepth=sign.key.startsWith('life.md.tenant.')?.112:.103;
 signs.push({...sign,position:[sign.position[0],sign.position[1],sign.position[2]+2*halfDepth]});
}
Object.assign(base,{glb:'/assets/life/myeongdong-street-v3/myeongdong.glb',architectureAssets:[],signs,frontageRevision:'myeongdong-street-v3'});
base.facadeTextures={stone:'/assets/life/myeongdong-street-v3/facade-stone.jpg',plaster:'/assets/life/myeongdong-street-v3/facade-plaster.jpg'};
base.colliders=[...(base.colliders??[]).filter(c=>c.tag!=='v3-cart'),...[[-4.10,30.8],[4.12,-9.0],[-4.08,-19.6]].map(([x,z])=>({x,z,width:.94,depth:1.72,tag:'v3-cart'}))];
await fs.writeFile(src+'/candidate.json',JSON.stringify(base,null,2));
await fs.writeFile(out+'/production.json',JSON.stringify({...report,signs:signs.length,uniqueShopNames:30,upperTenants:design.tenants,scope:'Photo-informed authored street, not surveyed reconstruction',target:'assets-src/references/myeongdong-2026-09-20/target-v1.png',source:'assets-src/blender/myeongdong-frontage-v2/myeongdong-frontages.blend'},null,2));
console.log('MANIFEST_READY',signs.length);
if(process.argv.includes('--activate')){
 await fs.access('public'+base.glb);
 await fs.access('public'+base.frontageBake.texture);
 await fs.writeFile('public/assets/life/myeongdong.json',JSON.stringify(base,null,2));
 console.log('MANIFEST_ACTIVE');
}
