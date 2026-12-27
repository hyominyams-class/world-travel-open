import {readGlb} from '../architecture/glb_geometry.mjs';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {Matrix,Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
function worlds(g){const parents=new Map(g.nodes.flatMap((n,i)=>(n.children??[]).map(c=>[c,i]))),cache=new Map();function w(i){if(cache.has(i))return cache.get(i);const n=g.nodes[i];const m=n.matrix?Matrix.FromArray(n.matrix):Matrix.Compose(Vector3.FromArray(n.scale??[1,1,1]),Quaternion.FromArray(n.rotation??[0,0,0,1]),Vector3.FromArray(n.translation??[0,0,0]));const r=parents.has(i)?m.multiply(w(parents.get(i))):m;cache.set(i,r);return r;}g.nodes.forEach((_,i)=>w(i));return cache;}
const original=await readGlb('public/assets/characters/player-cardigan-hair-v2.glb'),ow=worlds(original.json),byName=new Map(original.json.nodes.map((n,i)=>[n.name,ow.get(i)]));
const results=[];
for(const file of ['public/assets/travel/clothing/woman-coat.glb','public/assets/travel/clothing/woman-gloves.glb','public/assets/egypt/clothing/woman-outfit-v2.glb']){
 const c=await readGlb(file),g=c.json,w=worlds(g);const diffs=[],missing=[];
 for(const skin of g.skins){for(const j of skin.joints){const name=g.nodes[j].name,target=byName.get(name);if(!target){missing.push(name);continue;}const a=Quaternion.Identity(),b=Quaternion.Identity();target.decompose(undefined,a);w.get(j).decompose(undefined,b);a.normalize();b.normalize();diffs.push({name,position:Vector3.Distance(target.getTranslation(),w.get(j).getTranslation()),rotationDeg:2*Math.acos(Math.min(1,Math.abs(Quaternion.Dot(a,b))))*180/Math.PI});}}
 const maxPosition=Math.max(...diffs.map(d=>d.position)),maxAngle=Math.max(...diffs.map(d=>d.rotationDeg));
 results.push({file,sha256:crypto.createHash('sha256').update(c.bytes).digest('hex'),joints:diffs.length,missing,maxPositionErrorM:maxPosition,maxRotationErrorDegrees:maxAngle,bindCompatible:missing.length===0&&maxPosition<.0001&&maxAngle<.1,visualApproval:false});
}
const report={avatar:'woman',source:'public/assets/characters/player-cardigan-hair-v2.glb',sourceSha256:crypto.createHash('sha256').update(original.bytes).digest('hex'),purpose:'Bind compatibility only; visual clipping is assessed separately.',results};
await fs.writeFile('reports/WOMAN_CLOTHING_BIND_AUDIT.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
