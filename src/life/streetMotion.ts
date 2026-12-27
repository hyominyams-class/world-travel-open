export type StreetPath = {sourceWays:string[];points:number[][]};
export function streetLengths(points:number[][]) {
 const lengths=[0];
 for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][2]-points[i-1][2]));
 return lengths;
}
/** Sample mapped street geometry at a travelled distance. */
export function streetPose(points:number[][],lengths:number[],distance:number) {
 const d=Math.max(0,Math.min(distance,lengths.at(-1)!));let i=1;
 while(i<lengths.length-1&&lengths[i]<d)i++;
 const a=points[i-1],b=points[i],t=(d-lengths[i-1])/Math.max(.001,lengths[i]-lengths[i-1]);
 return {x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t,z:a[2]+(b[2]-a[2])*t,yaw:Math.atan2(b[0]-a[0],b[2]-a[2])};
}
/** Keep a visible footway populated without collecting everyone at its endpoint. */
export function reflectWalker(distance:number,total:number,step:number,speed:number,direction:1|-1):{distance:number;direction:1|-1}{
 if(step<=0||speed<=0||total<=0)return {distance,direction};
 const period=total*2;
 const phase=direction===1?distance:period-distance;
 const next=((phase+step*speed)%period+period)%period;
 return next<=total?{distance:next,direction:1}:{distance:period-next,direction:-1};
}
export function playerInVehiclePath(p:{x:number;z:number;yaw:number},player:{x:number;z:number}) {
 const dx=player.x-p.x,dz=player.z-p.z;
 const forward=dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw),side=dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw);
 return forward> -2 && forward<10 && Math.abs(side)<2;
}

/** An open traffic route has an exit, then an off-screen entry queue. */
export function advanceTraffic(distance:number,total:number,active:boolean,step:number,speed:number,canEnter:boolean) {
 if(step<=0)return {distance,active};
 if(!active)return canEnter?{distance:0,active:true}:{distance,active:false};
 const next=Math.min(total,distance+Math.max(0,speed)*step);
 return {distance:next,active:next<total};
}

export function trafficEntryClear(points:number[][],camera:{x:number;z:number},radius:number,length:number,others:{distance:number;length:number;active:boolean}[]) {
 const start=points[0];
 return Math.hypot(start[0]-camera.x,start[2]-camera.z)>radius+15&&
  others.every(other=>!other.active||other.distance>(length+other.length)/2+5);
}
