const distance=(a:readonly number[],b:readonly number[])=>Math.hypot(a[0]-b[0],a[2]-b[2]);

/** Routes are sampled at sub-metre intervals. Use the same nearest sample as the ground ribbon. */
export function closestRoutePoint(route:readonly number[][],position:readonly number[]){
 let closest=0,best=Infinity;
 for(let i=0;i<route.length;i++){
  const d=distance(route[i],position);
  if(d<best){best=d;closest=i;}
 }
 return closest;
}

/** Keep the arrow on the approach side of the next turn. Distance still covers the whole trip. */
export function routeProgress(route:readonly number[][],position:readonly number[],target:number[]){
 if(route.length<2||distance(route[route.length-1],target)>.05)return {distance:distance(position,target),aim:target};
 const start=closestRoutePoint(route,position);
 let remaining=distance(position,route[start]),aim=target,locked=false;
 for(let i=start+1;i<route.length;i++){
  const p=route[i];
  remaining+=distance(p,route[i-1]);
  if(!locked&&remaining>1.2&&i+1<route.length){
   const q=route[i+1],dx=p[0]-position[0],dz=p[2]-position[2];
   const dot=dx*(q[0]-p[0])+dz*(q[2]-p[2]);
   if(dot<.965*Math.hypot(dx,dz)*distance(p,q)){aim=p;locked=true;}
  }
 }
 return {distance:remaining,aim};
}

/** The authored camel trail is static. Reuse it until the rider leaves the sampled corridor. */
export function onGuidedTrail(route:readonly number[][],position:readonly number[]){
 return route.length>=2&&distance(position,route[closestRoutePoint(route,position)])<.75;
}
