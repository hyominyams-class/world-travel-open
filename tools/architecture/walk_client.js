// Test driver: steer the real player with movement input; never assign player positions.
export async function walkTo(goal,{radius=.4,running=true}={}){
 const d=window.lifeDebug,{findRoute,groundHeight}=await import('/src/life/navigation.ts');
 const path=findRoute(d.world,d.player.position.asArray(),goal),startStage=d.getState().stage;
 if(!path.length)throw Error('No walking route to '+goal);
 const result={status:'walking',from:d.player.position.asArray(),goal,pathPoints:path.length,distanceM:0,trace:[],started:performance.now(),errors:[]};window.architectureWalk=result;
 const key=(type,key)=>window.dispatchEvent(new KeyboardEvent(type,{key,bubbles:true}));const canvas=d.scene.getEngine().getRenderingCanvas();canvas.focus();key('keydown','w');if(running)key('keydown','Shift');
 let index=1,last=d.player.position.clone(),lastTrace=0,observer,timer;
 const finish=(status)=>{result.status=status;result.durationMs=performance.now()-result.started;result.to=d.player.position.asArray();key('keyup','w');key('keyup','Shift');d.scene.onBeforeRenderObservable.remove(observer);clearInterval(timer);};
 observer=d.scene.onBeforeRenderObservable.add(()=>{
  const p=d.player.position,dist=Math.hypot(goal[0]-p.x,goal[2]-p.z);
  if(dist<radius){finish('arrived');return;}
  while(index<path.length-1&&Math.hypot(path[index][0]-p.x,path[index][2]-p.z)<.14)index++;
  const q=path[index];d.player.yaw=Math.atan2(q[0]-p.x,-(q[2]-p.z));
  const step=Math.hypot(p.x-last.x,p.z-last.z);if(step>1)result.errors.push('Position jump');else result.distanceM+=step;last.copyFrom(p);
  if(Math.abs(p.y-groundHeight(d.world,p.z,p.x))>.01)result.errors.push('Wrong ground height');
  if(performance.now()-lastTrace>500){lastTrace=performance.now();result.trace.push({position:p.asArray(),camera:d.camera.position.asArray()});}
 });
 timer=setInterval(()=>{if(d.getState().stage!==startStage||window.lifeDebug?.scene!==d.scene)finish('entered');else if(performance.now()-result.started>180000)finish('timeout');},250);
 return {pathPoints:path.length,from:result.from,goal};
}
