/** Read-only inventory of byte-identical embedded images in shipped GLBs. */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const destination=path.resolve(process.argv[2]??'output/playwright/seoul-active-image-duplicates.json');
const files=JSON.parse(await fs.readFile('dist/asset-manifest.json','utf8')).files.filter(name=>name.endsWith('.glb'));
const byHash=new Map();let glbs=0,images=0;
for(const name of files){
  const bytes=await fs.readFile(path.join('dist',name));
  if(bytes.readUInt32LE(0)!==0x46546c67)continue;
  const jsonLength=bytes.readUInt32LE(12),document=JSON.parse(bytes.subarray(20,20+jsonLength));
  const start=28+jsonLength;
  glbs++;
  for(const image of document.images??[]){
    if(image.bufferView===undefined)continue;
    const view=document.bufferViews[image.bufferView];if(view.buffer!==0)continue;
    const data=bytes.subarray(start+(view.byteOffset??0),start+(view.byteOffset??0)+view.byteLength);
    const hash=crypto.createHash('sha256').update(data).digest('hex');
    const rows=byHash.get(hash)??[];
    rows.push({file:name,image:image.name??null,mimeType:image.mimeType??null,bytes:data.length});
    byHash.set(hash,rows);images++;
  }
}
const duplicates=[...byHash.entries()].filter(([,rows])=>rows.length>1).map(([hash,rows])=>({hash,
  count:rows.length,bytesEach:rows[0].bytes,potentialSavedBytes:(rows.length-1)*rows[0].bytes,assets:rows})).sort((a,b)=>b.potentialSavedBytes-a.potentialSavedBytes);
const report={glbs,images,groups:duplicates.length,potentialSavedBytes:duplicates.reduce((sum,row)=>sum+row.potentialSavedBytes,0),duplicates};
await fs.mkdir(path.dirname(destination),{recursive:true});
await fs.writeFile(destination,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({glbs,images,groups:duplicates.length,potentialSavedMB:Math.round(report.potentialSavedBytes/1e6*10)/10,
  top:duplicates.slice(0,10).map(row=>({count:row.count,mb:Math.round(row.potentialSavedBytes/1e6*10)/10,assets:row.assets.map(a=>a.file).slice(0,4)}))}));
