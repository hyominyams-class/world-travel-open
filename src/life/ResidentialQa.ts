import {findRoute} from './navigation';
import {resolvePlayerSpawn} from './thirdPersonWorld';
/** Explicit opt-in dev harness; uses the game's ordinary W movement and collision route. */
export function startResidentialQa(d:any,canvas:HTMLCanvasElement){
 const mode=new URLSearchParams(location.search).get('residentialQa');
 if(!import.meta.env.DEV||!['baseline','candidate'].includes(mode??''))return;
 const engine=d.scene.getEngine(),scene=d.scene;engine.setHardwareScalingLevel(1);engine.setSize(1280,720,true);
 const abort=new AbortController();
 const started=performance.now(),result:any={mode,status:'running',phase:'approach',started:new Date().toISOString(),runs:[],trace:[],errors:[],environment:{gpu:engine.getGlInfo(),render:[1280,720],quality:'standard',glb:d.meta.glb},distance:0};
 const points=[[0,-50],[15,-15],[0,30],[-20,-15]].map(([x,z])=>resolvePlayerSpawn(d.world,[x,0,z],d.player.position.asArray()));
 const key=(down:boolean)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{key:'w',code:'KeyW',bubbles:true}));
 let route:number[][]=[],index=0,goal=0,loop=false,done:(()=>void)|undefined,last=d.player.position.clone(),lastTrace=0;
 function go(p:number[]){route=findRoute(d.world,d.player.position.asArray(),p);if(!route.length)throw Error('QA route blocked');index=route.length>1?1:0;canvas.focus();key(true);}
 const move=scene.onBeforeRenderObservable.add(()=>{
  if(!route.length)return;const p=d.player.position,q=route[index],dx=q[0]-p.x,dz=q[2]-p.z;
  if(Math.hypot(dx,dz)<.35){index++;if(index>=route.length){route=[];key(false);if(done){const cb=done;done=undefined;cb();}else if(loop){goal=(goal+1)%points.length;go(points[goal]);}}}
  else d.player.yaw=Math.atan2(dx,-dz);
 });
 let samples:number[]=[],previous:number|undefined;const audit=scene.onAfterRenderObservable.add(()=>{
  const now=performance.now(),p=d.player.position,step=Math.hypot(p.x-last.x,p.z-last.z);if(step<2)result.distance+=step;else result.errors.push('position jump');last.copyFrom(p);
  if(previous!==undefined&&result.phase.startsWith('run'))samples.push(now-previous);previous=now;
  if(now-lastTrace>1000){lastTrace=now;result.elapsedSeconds=(now-started)/1000;result.trace.push({s:result.elapsedSeconds,position:p.asArray(),meshes:scene.meshes.length,materials:scene.materials.length,textures:scene.textures.length,lods:d.architecture?.stats});canvas.dataset.residentialQa=JSON.stringify(result);}
 });
 const delay=(ms:number)=>new Promise<void>((resolve,reject)=>{const stop=()=>{clearTimeout(timer);reject(Error('scene disposed'));};const timer=setTimeout(()=>{abort.signal.removeEventListener('abort',stop);resolve();},ms);abort.signal.addEventListener('abort',stop,{once:true});});
 const walkTo=()=>new Promise<void>((resolve,reject)=>{const stop=()=>{clearTimeout(timer);reject(Error('scene disposed'));};const timer=setTimeout(()=>{abort.signal.removeEventListener('abort',stop);reject(Error('QA movement stalled'));},120000);abort.signal.addEventListener('abort',stop,{once:true});done=()=>{clearTimeout(timer);abort.signal.removeEventListener('abort',stop);resolve();};go(points[0]);});
 let cancelled=false;scene.onDisposeObservable.add(()=>{cancelled=true;abort.abort();key(false);});
 void(async()=>{try{
  await walkTo();result.phase='warmup';await delay(30000);
  for(let r=0;r<3;r++){
   if(cancelled)throw Error('scene disposed');await walkTo();goal=0;loop=true;go(points[1]);goal=1;result.phase='run '+(r+1);samples=[];const distance=result.distance;await delay(180000);loop=false;route=[];key(false);
   const sorted=[...samples].sort((a,b)=>a-b),mean=samples.reduce((a,b)=>a+b,0)/samples.length;result.runs.push({run:r+1,frames:samples.length,meanFps:1000/mean,p95ms:sorted[Math.floor(sorted.length*.95)],distance:result.distance-distance});result.phase='return';
  }
  if(mode==='candidate'){result.phase='endurance';loop=true;go(points[(goal+1)%points.length]);await delay(Math.max(0,1200000-(performance.now()-started)));}
  result.status='complete';result.phase='complete';result.elapsedSeconds=(performance.now()-started)/1000;
 }catch(e){result.status='failed';result.errors.push(String(e));}
 finally{loop=false;route=[];key(false);scene.onBeforeRenderObservable.remove(move);scene.onAfterRenderObservable.remove(audit);canvas.dataset.residentialQa=JSON.stringify(result);sessionStorage.setItem('residential.qa.'+mode,JSON.stringify(result));}})();
}
