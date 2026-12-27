/** Higher detail immediately when necessary; coarsening needs a 15% margin. */
export function selectSceneryLod(errors:readonly number[],distance:number,current:number,pinned=false):number{
 if(pinned||!Number.isFinite(distance))return 0;
 let selected=0;
 for(let i=0;i<errors.length;i++){
  const level=i+1,coarsening=level>current;
  const minimum=(level===1?8:18)*(coarsening?1.15:1);
  if(Number.isFinite(errors[i])&&errors[i]<=(coarsening?.85:1)&&distance>=minimum)selected=level;
 }
 return selected;
}
