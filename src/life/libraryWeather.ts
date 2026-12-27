/** Metres in the library vista coordinate system. No samples can enter the room. */
export function libraryRainSample(index:number,seconds:number,exteriorShot:boolean){
  const entrance=!exteriorShot&&index%4===0;
  const x=entrance?Math.sin(index*3.17)*2.7:-6.05-(.5+.5*Math.sin(index*7.77))*(exteriorShot?60:25);
  const z=entrance?4.8+(Math.sin(index*2.19)*.5+.5)*3:Math.sin(index*3.97)*(exteriorShot?65:24)+ (exteriorShot?12:0);
  const floor=entrance?0:-2.98;
  const y=floor+((index*.827-seconds*6.6)%13+13)%13;
  return {x,y,z,floor};
}
