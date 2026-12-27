// Browser-side measurement harness. Uses normal movement input and collision/path code.
export async function startBenchmark({runs=3,durationMs=180000,warmupMs=60000,longRunMs=1200000}={}) {
 const d=window.lifeDebug,scene=d.scene,engine=scene.getEngine(),canvas=engine.getRenderingCanvas();
 if(d.review)throw Error('Fixed review camera is forbidden for moving benchmarks');
 const {findRoute}=await import('/src/life/navigation.ts');
 const {sampleArchitecture}=await import('/src/life/architectureMetrics.ts');
 const initialScene=scene.uid;const result={status:'running',phase:'initializing',started:new Date().toISOString(),startMs:performance.now(),runs:[],trace:[],errors:[],distanceM:0,route:[[43,70],[39,79],[34,76],[46,60]],environment:{url:location.href,userAgent:navigator.userAgent,gpu:engine.getGlInfo(),viewport:[engine.getRenderWidth(),engine.getRenderHeight()],quality:d.graphicsQuality(),crowd:d.crowd?.stats},loads:performance.getEntriesByType('resource').filter(e=>/assets\//.test(e.name)).map(e=>({url:e.name,bytes:e.transferSize,encodedBytes:e.encodedBodySize,ms:e.duration}))};
 window.architectureBenchmark=result;
 const key=(type,key)=>window.dispatchEvent(new KeyboardEvent(type,{key,code:key==='Shift'?'ShiftLeft':'KeyW',bubbles:true}));
 let route=[],index=0,goalIndex=0,loop=false,pending=null,lastPos=d.player.position.clone(),lastTrace=0;
 const observer=scene.onBeforeRenderObservable.add(()=>{
  if(window.lifeDebug?.scene.uid!==initialScene){result.errors.push('Scene replaced');return;}
  if(!route.length)return;
  const player=d.player,goal=route[index],dx=goal[0]-player.position.x,dz=goal[2]-player.position.z;
  if(Math.hypot(dx,dz)<.14){index++;if(index>=route.length){route=[];key('keyup','w');if(pending){pending.resolve();pending=null;}if(loop)nextGoal();return;}}
  else player.yaw=Math.atan2(dx,-dz);
 });
 const audit=scene.onAfterRenderObservable.add(()=>{
  const p=d.player.position,step=Math.hypot(p.x-lastPos.x,p.z-lastPos.z);if(step<1)result.distanceM+=step;else result.errors.push('Unexpected position jump '+step);lastPos.copyFrom(p);
  const now=performance.now();if(now-lastTrace>1000){lastTrace=now;result.trace.push({seconds:(now-result.startMs)/1000,position:p.asArray(),camera:d.camera.position.asArray(),lods:d.architecture?.stats,meshes:scene.meshes.length,materials:scene.materials.length,textures:scene.textures.length,heapBytes:performance.memory?.usedJSHeapSize??null});}
 });
 function setRoute(goal){const p=d.player.position;route=findRoute(d.world,p.asArray(),[goal[0],p.y,goal[1]]);if(!route.length)throw Error('No valid route to '+goal);index=route.length>1?1:0;canvas.focus();key('keydown','w');}
 const legs=result.route.map((goal,i)=>{const prev=result.route[(i+result.route.length-1)%result.route.length];const leg=findRoute(d.world,[prev[0],d.world.floorY,prev[1]],[goal[0],d.world.floorY,goal[1]]);if(!leg.length)throw Error('Benchmark preflight route is blocked: '+goal);return leg;});
 result.routeLoops=0;result.routePreflight=legs.map(leg=>leg.length);
 function nextGoal(){goalIndex=(goalIndex+1)%result.route.length;if(goalIndex===0)result.routeLoops++;route=legs[goalIndex];index=1;canvas.focus();key('keydown','w');}
 function walkTo(goal){loop=false;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{key('keyup','w');route=[];reject(Error('Walking stalled'));},90000);pending={resolve:()=>{clearTimeout(timer);resolve();}};setRoute(goal);});}
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 result.task=(async()=>{
  try{
   await walkTo(result.route[0]);result.phase='warming';await delay(warmupMs);
   for(let run=0;run<runs;run++){
    await walkTo(result.route[0]);goalIndex=0;loop=true;nextGoal();key('keydown','Shift');result.phase='measuring '+(run+1);const before=result.distanceM;
    const sample=await sampleArchitecture(scene,durationMs);sample.note='Normal WASD/Shift movement through the collision/path system on a fixed repeated plaza route; includes HUD, crowd and all scene passes.';sample.distanceM=result.distanceM-before;sample.run=run+1;result.runs.push(sample);loop=false;route=[];key('keyup','w');key('keyup','Shift');
   }
   result.phase='endurance';loop=true;nextGoal();await delay(Math.max(0,longRunMs-(performance.now()-result.startMs)));loop=false;route=[];key('keyup','w');
   result.status='complete';result.durationMs=performance.now()-result.startMs;result.finished=new Date().toISOString();
  }catch(error){result.status='failed';result.errors.push(String(error));}
  finally{key('keyup','w');key('keyup','Shift');scene.onBeforeRenderObservable.remove(observer);scene.onAfterRenderObservable.remove(audit);result.phase='finished';}
 })();return {status:result.status,route:result.route};
}
