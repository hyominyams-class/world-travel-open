import type {RoomVolume} from '../../life/roomVolumes';
import type {NavWorld} from '../../life/navigation';
import type {GraphicsQuality} from '../../life/graphicsQuality';
import {validHeightField,type HeightField} from '../../life/heightField';

export const DRIFT_PARTICLES=1200;
export const DRIFT_PHASE_SECONDS=64;
const random=(i:number,k:number)=>{const n=Math.sin(i*127.1+k*311.7)*43758.5453;return n-Math.floor(n);};
export const driftParticles=Array.from({length:DRIFT_PARTICLES},(_,i)=>({x:random(i,1)*36,z:random(i,2)*36-18,y:.06+random(i,3)**2*1.89,speed:5+random(i,4)*4,width:.06+random(i,5)*.22,height:.008+random(i,6)*.025}));
export function driftCount(amount:number,quality:GraphicsQuality):number{return Math.max(0,Math.min(DRIFT_PARTICLES,Math.round((quality==='standard'?700:1200)*amount)));}
export function phaseAt(index:number,seconds:number):number{const p=driftParticles[index];return (p.x+seconds*p.speed)%36;}
export const wrapDrift=(value:number,center:number)=>center+((value-center+18)%36+36)%36-18;
export function driftPosition(index:number,seconds:number,centerX:number,centerZ:number){
 const p=driftParticles[index];
 return {x:wrapDrift(phaseAt(index,seconds),centerX),z:wrapDrift(p.z+Math.sin(seconds*.7+p.x)*.18,centerZ),lift:p.y+.035*Math.sin(seconds*2+p.z)};
}
const glsl=(n:number)=>{if(!Number.isFinite(n))throw Error('Non-finite weather geometry');return Number.isInteger(n)?`${n}.0`:n.toPrecision(12);};

/** Exact authored polygon tests, including edges and vertical limits. Roof and
 * interior have higher priority than windbreaks, so their union blocks snow. */
export function driftRoomShader(rooms:readonly RoomVolume[]):string{
 const blockers=rooms.filter(r=>r.kind!=='windbreak');
 return blockers.map((r,index)=>`bool room${index}(vec3 p){
  if(p.y<${glsl(r.minY)}||p.y>${glsl(r.maxY)})return false;bool inside=false;
  ${r.polygon.map((b,i)=>{const a=r.polygon[(i+r.polygon.length-1)%r.polygon.length];return `{vec2 a=vec2(${glsl(a[0])},${glsl(a[1])}),b=vec2(${glsl(b[0])},${glsl(b[1])}),e=b-a,d=p.xz-a;float denominator=dot(e,e);float t=clamp(dot(d,e)/(denominator==0.0?1.0:denominator),0.0,1.0);if(length(d-e*t)<=0.0000001)return true;if((a.y>p.z)!=(b.y>p.z)){if(p.x<(b.x-a.x)*(p.z-a.y)/(b.y-a.y)+a.x)inside=!inside;}}`;}).join('\n')}
  return inside;
 }`).join('\n')+`\nbool blocksSnow(vec3 p){return ${blockers.length?blockers.map((_,i)=>`room${i}(p)`).join('||'):'false'};}`;
}
export function driftHeightCells(field:HeightField):Float32Array{
 if(!validHeightField(field))throw Error('Invalid drift height field');
 const data=new Float32Array((field.columns-1)*(field.rows-1)*4);
 for(let z=0;z<field.rows-1;z++)for(let x=0;x<field.columns-1;x++){const i=z*field.columns+x,k=(z*(field.columns-1)+x)*4;data.set([field.heights[i],field.heights[i+1],field.heights[i+field.columns],field.heights[i+field.columns+1]],k);}
 return data;
}
export function driftSurfaceShader(world:NavWorld,floatCells=false):string{
 const raised=(world.surfaceLevels??[]).map(s=>`if(p.x>=${glsl(s.minX)}&&p.x<=${glsl(s.maxX)}&&p.y>=${glsl(s.minZ)}&&p.y<=${glsl(s.maxZ)})h=max(h,${glsl(s.height)});`).join('\n');
 return `float heightSample(vec2 cell){vec4 v=texture2D(terrainHeights,(cell+0.5)/terrainDecode.zw);return terrainDecode.x+(v.r*65280.0+v.g*255.0)/65535.0*terrainDecode.y;}
 float surfaceY(vec2 p){float h=floorY;
  if(terrainGrid.w>0.5){vec2 cell=clamp((p-terrainGrid.xy)/terrainGrid.z,vec2(0.0),terrainDecode.zw-1.0),origin=min(floor(cell),terrainDecode.zw-2.0),f=cell-origin;${floatCells?'vec4 heights=texture2D(terrainHeights,(origin+0.5)/(terrainDecode.zw-1.0));float a=heights.x,b=heights.y,c=heights.z,d=heights.w;':'float a=heightSample(origin),b=heightSample(origin+vec2(1.0,0.0)),c=heightSample(origin+vec2(0.0,1.0)),d=heightSample(origin+vec2(1.0,1.0));'}h+=(f.x>=f.y?a+(b-a)*f.x+(d-b)*f.y:a+(d-c)*f.x+(c-a)*f.y);}
  else h+=clamp((terrainRamp.x-p.y)*terrainRamp.y,0.0,terrainRamp.z);
  ${raised}return h;
 }`;
}
