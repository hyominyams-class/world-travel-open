export type RoomKind='roof'|'windbreak'|'interior';
export interface RoomVolume {
  id:string;
  polygon:readonly (readonly [number,number])[];
  minY:number;
  maxY:number;
  kind:RoomKind;
  ceilingY:number;
  windAttenuation:number;
  audioZone:string;
  entryAnchors:readonly (readonly [number,number,number])[];
}
/** Inclusive polygon boundary, with optional margin only for a retained audio/lighting zone. */
export function roomContains(room:RoomVolume,position:readonly number[],margin=0):boolean {
  if(position.length!==3||!position.every(Number.isFinite)||position[1]<room.minY-margin||position[1]>room.maxY+margin)return false;
  const [x,,z]=position;let inside=false;
  for(let i=0,j=room.polygon.length-1;i<room.polygon.length;j=i++){
    const a=room.polygon[j],b=room.polygon[i],dx=b[0]-a[0],dz=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    if(Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<=margin+1e-7)return true;
    if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
}
const priority:Record<RoomKind,number>={windbreak:1,roof:2,interior:3};
export function roomAt(rooms:readonly RoomVolume[],position:readonly number[]):RoomVolume|undefined {
  return rooms.filter(r=>roomContains(r,position)).sort((a,b)=>priority[b.kind]-priority[a.kind])[0];
}
/** Physical protection never uses the hysteresis margin: rain cannot be blocked outside a roof. */
export function protectionAt(rooms:readonly RoomVolume[],position:readonly number[]) {
  const room=roomAt(rooms,position);
  return {room,indoors:room?.kind==='interior',blocksRain:room?.kind==='roof'||room?.kind==='interior',windMultiplier:room?1-room.windAttenuation:1};
}
export function retainedRoom(rooms:readonly RoomVolume[],position:readonly number[],previousId?:string):RoomVolume|undefined {
  const current=roomAt(rooms,position),previous=rooms.find(r=>r.id===previousId);
  if(current&&(!previous||priority[current.kind]>=priority[previous.kind]))return current;
  return previous&&roomContains(previous,position,.15)?previous:current;
}
