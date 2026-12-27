import type {Matrix} from '@babylonjs/core/Maths/math.vector';

/** Only reject boxes wholly outside orthographic shadow X/Y clip. Depth-clamped casters can still cast across Z. */
export function overlapsShadowXY(min:{x:number;y:number;z:number},max:{x:number;y:number;z:number},matrix:Matrix,guard=0):boolean{
 const m=matrix.m;
 if(m[3]!==0||m[7]!==0||m[11]!==0||m[15]<=0)return true;
 const x=(min.x+max.x)*.5,y=(min.y+max.y)*.5,z=(min.z+max.z)*.5,ex=(max.x-min.x)*.5,ey=(max.y-min.y)*.5,ez=(max.z-min.z)*.5;
 const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13];
 const rx=Math.abs(m[0])*ex+Math.abs(m[4])*ey+Math.abs(m[8])*ez,ry=Math.abs(m[1])*ex+Math.abs(m[5])*ey+Math.abs(m[9])*ez,limit=m[15]+guard;
 return !(cx-rx>limit||cx+rx<-limit||cy-ry>limit||cy+ry<-limit);
}
