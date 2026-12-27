import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';

const compress=bytes=>gzipSync(bytes,{level:6});

/** Compose two byte-identical GLB responses from private and shared gzip members. */
export function sharedGlbGzip(first,second,minimum=1_000_000){
 const physical=model=>model.json.bufferViews.flatMap(view=>{
  const stored=view.extensions?.EXT_meshopt_compression??view;
  if(stored.buffer!==0)return [];
  const offset=stored.byteOffset??0,length=stored.byteLength;
  assert(offset>=0&&length>0&&offset+length<=model.binary.length);
  const id=createHash('sha256').update(model.binary.subarray(offset,offset+length)).digest('hex');
  return [{id,offset,length}];
 });
 const firstByHash=new Map(physical(first).map(range=>[range.id,range]));
 const matching=physical(second).flatMap(b=>{
  const a=firstByHash.get(b.id);return a?[{a:a.offset,b:b.offset,length:b.length}]:[];
 }).sort((x,y)=>x.a-y.a||x.b-y.b);
 const ranges=[];
 let endA=0,endB=0;
 for(const span of matching){
  if(span.a<endA||span.b<endB)continue;
  const gapA=span.a-endA,gapB=span.b-endB,last=ranges.at(-1);
  if(last&&gapA===gapB&&gapA<=3&&first.binary.subarray(endA,span.a).equals(second.binary.subarray(endB,span.b))){
   last.length+=gapA+span.length;
  }else ranges.push({...span});
  endA=span.a+span.length;endB=span.b+span.length;
 }
 const useful=ranges.filter(range=>range.length>=minimum);
 if(!useful.length)return {sharedRuns:[],responses:[],uniqueStoredBytes:0};
 const common=useful.map(({a,length})=>compress(first.binary.subarray(a,a+length)));
 const responses=[['a',first],['b',second]].map(([side,model])=>{
  const base=28+model.bytes.readUInt32LE(12),members=[];
  let cursor=0,privateStoredBytes=0;
  const addPrivate=end=>{
   if(end===cursor)return;
   const member=compress(model.bytes.subarray(cursor,end));
   members.push(member);privateStoredBytes+=member.length;
  };
  for(const [i,range] of useful.entries()){
   const start=base+range[side];
   addPrivate(start);members.push(common[i]);cursor=start+range.length;
  }
  addPrivate(model.bytes.length);
  const body=Buffer.concat(members);
  assert(gunzipSync(body).equals(model.bytes),'Reassembled GLB does not match the source bytes');
  return {members,gzipBytes:body.length,privateStoredBytes};
 });
 const sharedRuns=useful.map((range,i)=>({...range,storedBytes:common[i].length}));
 const uniqueStoredBytes=responses.reduce((sum,response)=>sum+response.privateStoredBytes,0)+common.reduce((sum,bytes)=>sum+bytes.length,0);
 return {sharedRuns,responses,uniqueStoredBytes};
}
