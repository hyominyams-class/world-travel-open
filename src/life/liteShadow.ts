import {Vector3} from '@babylonjs/core/Maths/math.vector';

/** 2-3 (`shadowLite`, plan decision 2): the Performance tier draws one shadow map that
 * follows the camera instead of two cascades out to 120m. The 70m square is shifted
 * ahead of the camera, so shadows reach about 50m forward. At 1536 texels its texel
 * (4.6cm) matches the former near cascade. Babylon's cascaded generator needs at
 * least two cascades, so this is a plain directional shadow map. */
export const LITE_SHADOW={span:35,ahead:17,size:1536,edgeFalloff:.15} as const;

const up=Vector3.Up(),axisX=new Vector3(),axisY=new Vector3(),axisZ=new Vector3(),flat=new Vector3();

/** Centre of the lite shadow box, snapped to whole texels in light space so shadow
 * edges stay still while the camera moves (the light keeps a fixed direction). */
export function liteShadowCenter(camera:Vector3,forward:Vector3,direction:Vector3,mapSize:number,out:Vector3,shape:{span:number;ahead:number}=LITE_SHADOW):Vector3{
 flat.set(forward.x,0,forward.z);
 const length=flat.length();
 if(length>1e-6)flat.scaleInPlace(shape.ahead/length);else flat.setAll(0);
 camera.addToRef(flat,out);
 // Same basis as Babylon's LookAtLH shadow view: z along the light, x = up × z.
 axisZ.copyFrom(direction).normalize();
 Vector3.CrossToRef(up,axisZ,axisX);
 if(axisX.lengthSquared()<1e-12)axisX.set(1,0,0);else axisX.normalize();
 Vector3.CrossToRef(axisZ,axisX,axisY);
 const texel=2*shape.span/mapSize;
 const x=Math.round(Vector3.Dot(out,axisX)/texel)*texel,y=Math.round(Vector3.Dot(out,axisY)/texel)*texel,z=Vector3.Dot(out,axisZ);
 out.copyFrom(axisX).scaleInPlace(x);
 out.addInPlace(axisY.scale(y)).addInPlace(axisZ.scale(z));
 return out;
}
