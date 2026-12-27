export type ShadeTree={bounds:number[];edge:number;left?:ShadeTree;right?:ShadeTree;faces?:number[]};
/** The same tree in three flat arrays, so a worker can transfer it without the
 * main thread deserializing one object per node (1-0, large places). Node n has
 * bounds and edge at nodes[n*7..], and at links[n*4..] its children (-1 for a
 * leaf) and its face run in faces. Float64 keeps traversal identical to ShadeTree. */
export type PackedShadeTree={packed:true;nodes:Float64Array;links:Int32Array;faces:Uint32Array};
export type ShadeSurface={positions:ArrayLike<number>;indices:ArrayLike<number>;tree:ShadeTree|PackedShadeTree};
type RayCoordinates={x:number;y:number;z:number};
type ShadeRay={origin:RayCoordinates;direction:RayCoordinates;length:number;epsilon:number};

export function buildShadeTree(positions:ArrayLike<number>,indices:ArrayLike<number>):ShadeTree{
 const centers=new Float32Array(indices.length),count=Math.floor(indices.length/3);
 const faces=Uint32Array.from({length:count},(_,face)=>face);
 for(let f=0;f<count;f++)for(let axis=0;axis<3;axis++)centers[f*3+axis]=(positions[indices[f*3]*3+axis]+positions[indices[f*3+1]*3+axis]+positions[indices[f*3+2]*3+axis])/3;
 const swap=(a:number,b:number)=>{const value=faces[a];faces[a]=faces[b];faces[b]=value;};
 const splitAt=(start:number,end:number,median:number,axis:number)=>{
  while(end-start>1){
   const pivot=centers[faces[start+Math.floor((end-start)/2)]*3+axis];
   let left=start,scan=start,right=end;
   // Partition equal centroids together so coincident faces still split evenly.
   while(scan<right){
    const value=centers[faces[scan]*3+axis];
    if(value<pivot)swap(left++,scan++);
    else if(value>pivot)swap(scan,--right);
    else scan++;
   }
   if(median<left)end=left;
   else if(median>=right)start=right;
   else return;
  }
 };
 const build=(start:number,end:number):ShadeTree=>{
  const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];let edge=0;
  for(let cursor=start;cursor<end;cursor++){
   const offset=faces[cursor]*3,ai=indices[offset]*3,bi=indices[offset+1]*3,ci=indices[offset+2]*3;
   for(let axis=0;axis<3;axis++){
    const a=positions[ai+axis],b=positions[bi+axis],c=positions[ci+axis];
    bounds[axis]=Math.min(bounds[axis],a,b,c);bounds[axis+3]=Math.max(bounds[axis+3],a,b,c);edge=Math.max(edge,Math.abs(a-b),Math.abs(a-c),Math.abs(b-c));
   }
  }
  if(end-start<=12)return {bounds,edge,faces:Array.from(faces.subarray(start,end))};
  let axis=bounds[4]-bounds[1]>bounds[3]-bounds[0]?1:0;
  if(bounds[5]-bounds[2]>bounds[axis+3]-bounds[axis])axis=2;
  const median=start+Math.floor((end-start)/2);
  splitAt(start,end,median,axis);
  return {bounds,edge,left:build(start,median),right:build(median,end)};
 };
 return build(0,count);
}

export function packShadeTree(tree:ShadeTree):PackedShadeTree{
 let count=0,faceCount=0;
 const measure=(node:ShadeTree)=>{count++;faceCount+=node.faces?.length??0;if(node.left)measure(node.left);if(node.right)measure(node.right);};
 measure(tree);
 const nodes=new Float64Array(count*7),links=new Int32Array(count*4),faces=new Uint32Array(faceCount);
 let nextNode=0,nextFace=0;
 const write=(node:ShadeTree):number=>{
  const n=nextNode++;
  for(let k=0;k<6;k++)nodes[n*7+k]=node.bounds[k];nodes[n*7+6]=node.edge;
  links[n*4]=links[n*4+1]=-1;links[n*4+2]=nextFace;links[n*4+3]=0;
  if(node.faces){faces.set(node.faces,nextFace);links[n*4+3]=node.faces.length;nextFace+=node.faces.length;}
  if(node.left&&node.right){links[n*4]=write(node.left);links[n*4+1]=write(node.right);}
  return n;
 };
 write(tree);
 return {packed:true,nodes,links,faces};
}

export function distanceToShadeSurface(ray:ShadeRay,s:ShadeSurface,fast:boolean):number{
 if('packed' in s.tree)return distanceToPackedSurface(ray,s.positions,s.indices,s.tree,fast);
 const {x:ox,y:oy,z:oz}=ray.origin,{x:dx,y:dy,z:dz}=ray.direction;
 const origin=[ox,oy,oz],direction=[dx,dy,dz];
 const {length,epsilon}=ray,p=s.positions,i=s.indices;
 const visit=(node:ShadeTree,limit:number):number=>{
  let near=0,far=Math.min(length,limit);
  const padding=epsilon*node.edge*2;
  for(let axis=0;axis<3;axis++){
   const lo=node.bounds[axis]-padding,hi=node.bounds[axis+3]+padding,d=direction[axis],o=origin[axis];
   if(Math.abs(d)<1e-12){if(o<lo||o>hi)return Infinity;continue;}
   const a=(lo-o)/d,b=(hi-o)/d;near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));if(near>far)return Infinity;
  }
  if(node.left&&node.right){
   const left=visit(node.left,limit);
   if(fast&&Number.isFinite(left))return left;
   return Math.min(left,visit(node.right,Math.min(limit,left)));
  }
  let best=limit;
  if(node.faces)for(const f of node.faces){
   const a=i[f*3]*3,b=i[f*3+1]*3,c=i[f*3+2]*3;
   const e1x=p[b]-p[a],e1y=p[b+1]-p[a+1],e1z=p[b+2]-p[a+2],e2x=p[c]-p[a],e2y=p[c+1]-p[a+1],e2z=p[c+2]-p[a+2];
   const px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz;
   if(det===0)continue;
   const inverse=1/det,tx=ox-p[a],ty=oy-p[a+1],tz=oz-p[a+2],v=(tx*px+ty*py+tz*pz)*inverse;
   if(v< -epsilon||v>1+epsilon)continue;
   const qx=ty*e1z-tz*e1y,qy=tz*e1x-tx*e1z,qz=tx*e1y-ty*e1x,w=(dx*qx+dy*qy+dz*qz)*inverse;
   if(w< -epsilon||v+w>1+epsilon)continue;
   const distance=(e2x*qx+e2y*qy+e2z*qz)*inverse;
   if(distance>=0&&distance<=length&&distance<best){if(fast)return distance;best=distance;}
  }
  return best;
 };
 return visit(s.tree,Infinity);
}


/** distanceToShadeSurface over a PackedShadeTree: the same visit order and arithmetic. */
function distanceToPackedSurface(ray:ShadeRay,p:ArrayLike<number>,i:ArrayLike<number>,tree:PackedShadeTree,fast:boolean):number{
 const {x:ox,y:oy,z:oz}=ray.origin,{x:dx,y:dy,z:dz}=ray.direction;
 const origin=[ox,oy,oz],direction=[dx,dy,dz];
 const {length,epsilon}=ray,{nodes,links,faces}=tree;
 const visit=(n:number,limit:number):number=>{
  let near=0,far=Math.min(length,limit);
  const padding=epsilon*nodes[n*7+6]*2;
  for(let axis=0;axis<3;axis++){
   const lo=nodes[n*7+axis]-padding,hi=nodes[n*7+axis+3]+padding,d=direction[axis],o=origin[axis];
   if(Math.abs(d)<1e-12){if(o<lo||o>hi)return Infinity;continue;}
   const a=(lo-o)/d,b=(hi-o)/d;near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));if(near>far)return Infinity;
  }
  const leftNode=links[n*4],rightNode=links[n*4+1];
  if(leftNode>=0&&rightNode>=0){
   const left=visit(leftNode,limit);
   if(fast&&Number.isFinite(left))return left;
   return Math.min(left,visit(rightNode,Math.min(limit,left)));
  }
  let best=limit;
  for(let cursor=links[n*4+2],end=cursor+links[n*4+3];cursor<end;cursor++){
   const f=faces[cursor];
   const a=i[f*3]*3,b=i[f*3+1]*3,c=i[f*3+2]*3;
   const e1x=p[b]-p[a],e1y=p[b+1]-p[a+1],e1z=p[b+2]-p[a+2],e2x=p[c]-p[a],e2y=p[c+1]-p[a+1],e2z=p[c+2]-p[a+2];
   const px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz;
   if(det===0)continue;
   const inverse=1/det,tx=ox-p[a],ty=oy-p[a+1],tz=oz-p[a+2],v=(tx*px+ty*py+tz*pz)*inverse;
   if(v< -epsilon||v>1+epsilon)continue;
   const qx=ty*e1z-tz*e1y,qy=tz*e1x-tx*e1z,qz=tx*e1y-ty*e1x,w=(dx*qx+dy*qy+dz*qz)*inverse;
   if(w< -epsilon||v+w>1+epsilon)continue;
   const distance=(e2x*qx+e2y*qy+e2z*qz)*inverse;
   if(distance>=0&&distance<=length&&distance<best){if(fast)return distance;best=distance;}
  }
  return best;
 };
 return visit(0,Infinity);
}
