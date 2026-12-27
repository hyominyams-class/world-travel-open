import {it,expect} from 'vitest';
import {crossingStart,crossingEnd,mustYieldAtCrossing,vehicleOnCrossing,inCrossing} from '../src/travel/crossing';
const midpoint={x:(crossingStart.x+crossingEnd.x)/2,z:(crossingStart.z+crossingEnd.z)/2};
const dx=crossingEnd.x-crossingStart.x,dz=crossingEnd.z-crossingStart.z,l=Math.hypot(dx,dz),nx=-dz/l,nz=dx/l;
it('holds approaching cars but lets a car already in the crossing clear it',()=>{const approaching={x:midpoint.x-nx*9,z:midpoint.z-nz*9,yaw:Math.atan2(nx,nz)};expect(mustYieldAtCrossing(approaching,4.6)).toBe(true);expect(mustYieldAtCrossing({...midpoint,yaw:approaching.yaw},4.6)).toBe(false);expect(vehicleOnCrossing(midpoint,4.6)).toBe(true);expect(vehicleOnCrossing(approaching,4.6)).toBe(false);});
it('does not block cars beyond the crossing or unrelated roads',()=>{expect(mustYieldAtCrossing({x:midpoint.x+nx*9,z:midpoint.z+nz*9,yaw:Math.atan2(nx,nz)},4.6)).toBe(false);expect(inCrossing(crossingStart)).toBe(false);expect(inCrossing(crossingEnd)).toBe(false);expect(inCrossing(midpoint)).toBe(true);});
