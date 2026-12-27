import {mkdtemp,readdir,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {Readable} from 'node:stream';
import {afterEach,describe,expect,it} from 'vitest';
import {perfReports} from '../tools/qa/perfReportPlugin';

type Handler=(req:Readable&{method:string},res:{statusCode:number;end():void})=>void;
function handler(root:string,hook:'configureServer'|'configurePreviewServer'='configureServer'):Handler{
 let captured:Handler|undefined;
 const plugin=perfReports(root) as unknown as Record<typeof hook,(server:unknown)=>void>;
 plugin[hook]({middlewares:{use:(_path:string,fn:Handler)=>{captured=fn;}}});
 return captured!;
}
function send(fn:Handler,method:string,body:string){
 return new Promise<number>(resolve=>{
  const req=Object.assign(Readable.from([Buffer.from(body)]),{method});
  const res={statusCode:200,end(){resolve(res.statusCode);}};
  fn(req,res);
 });
}

let root:string|undefined;
afterEach(async()=>{if(root)await rm(root,{recursive:true,force:true});root=undefined;});

describe('device frame-log endpoint',()=>{
 it('stores a posted report under output/perf-device with a generated name',async()=>{
  root=await mkdtemp(path.join(os.tmpdir(),'perf-report-'));
  const status=await send(handler(root),'POST',JSON.stringify({place:'../../myeongdong',device:{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)'}}));
  expect(status).toBe(204);
  const files=await readdir(path.join(root,'output','perf-device'));
  expect(files).toHaveLength(1);
  expect(files[0]).toMatch(/-iPhone-myeongdong\.json$/);
  expect(JSON.parse(await readFile(path.join(root,'output','perf-device',files[0]),'utf8')).place).toBe('../../myeongdong');
 });
 it('rejects other methods and malformed bodies',async()=>{
  root=await mkdtemp(path.join(os.tmpdir(),'perf-report-'));
  expect(await send(handler(root),'GET','')).toBe(405);
  expect(await send(handler(root),'POST','{not json')).toBe(400);
 });
 it('serves the same endpoint from the perf build preview server',async()=>{
  root=await mkdtemp(path.join(os.tmpdir(),'perf-report-'));
  expect(await send(handler(root,'configurePreviewServer'),'POST',JSON.stringify({place:'namsan',device:{userAgent:'Android'}}))).toBe(204);
  expect(await readdir(path.join(root,'output','perf-device'))).toHaveLength(1);
 });
});
