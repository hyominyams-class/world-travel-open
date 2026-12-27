import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import type {Connect,Plugin} from 'vite';

const MAX_BYTES=8*1024*1024;

type Handler=Connect.SimpleHandleFunction;

/** Accept frame logs from the in-game QA recorder (?perf=1&perfHud) on the perf dev
 * server and the perf build's preview server, and store them under output/perf-device/.
 * The file name is generated here; nothing from the request selects the path.
 * Only vite.perf.config.ts loads this plugin; release builds never include it. */
export function perfReports(root=process.cwd()):Plugin{
 const handler:Handler=(req,res)=>{
  if(req.method!=='POST'){res.statusCode=405;res.end();return;}
  const chunks:Buffer[]=[];let size=0,rejected=false;
  req.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>MAX_BYTES){rejected=true;req.destroy();return;}chunks.push(chunk);});
  req.on('end',()=>{
   if(rejected)return;
   void (async()=>{
    try{
     const report=JSON.parse(Buffer.concat(chunks).toString('utf8')) as {place?:unknown;device?:{userAgent?:unknown}};
     const place=typeof report.place==='string'?report.place.replace(/[^a-z_]/g,'').slice(0,24):'unknown';
     const agent=typeof report.device?.userAgent==='string'?(/iPhone|iPad|Android|Macintosh|Windows/.exec(report.device.userAgent)?.[0]??'device'):'device';
     const dir=path.join(root,'output','perf-device');await mkdir(dir,{recursive:true});
     const file=path.join(dir,`${new Date().toISOString().replace(/[:.]/g,'-')}-${agent}-${place}.json`);
     await writeFile(file,JSON.stringify(report,null,1));
     res.statusCode=204;res.end();
    }catch{res.statusCode=400;res.end();}
   })();
  });
 };
 return {
  name:'perf-reports',
  configureServer(server){server.middlewares.use('/__perf-report',handler);},
  configurePreviewServer(server){server.middlewares.use('/__perf-report',handler);},
 };
}
