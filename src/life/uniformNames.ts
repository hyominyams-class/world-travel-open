import {UniformBuffer} from '@babylonjs/core/Materials/uniformBuffer';
import type {Effect} from '@babylonjs/core/Materials/effect';
import {Color3,type Color4} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {SpotLight} from '@babylonjs/core/Lights/spotLight';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight';

/** 3-11 (`uniformNames`): travel scenes run without uniform buffers, so a light sends each value
 * to the shader by name, and Babylon joins the name and the light's slot ("vLightData" + "2")
 * on every call. Each joined name is a new string that the uniform cache lookup then flattens,
 * and spot and hemispheric lights also make a new direction vector per bind: in the library
 * about 6 MB of garbage in 9 s of walking, which shows up as collector pauses. Here a joined name
 * is made once and reused, and the direction goes through a reused vector. The values sent are
 * the same. Uniform buffers capture these setters when they are created, so this runs before the
 * scene makes its lights; it changes only the no-uniform-buffer path. */

const joined=new Map<string,Map<string,string>>();

/** `name + suffix`, the same string object every time for the same pair. */
export function uniformName(name:string,suffix:string):string{
 if(suffix==='')return name;
 let bySuffix=joined.get(name);
 if(!bySuffix){bySuffix=new Map();joined.set(name,bySuffix);}
 let out=bySuffix.get(suffix);
 if(out===undefined){out=name+suffix;bySuffix.set(suffix,out);}
 return out;
}

/** The no-uniform-buffer setters only read the effect the buffer was last bound to. */
interface Buffer{_currentEffect:Effect}
interface LightInternals{_scene:{floatingOriginOffset:Vector3};_uniformBuffer:UniformBuffer;_cosHalfAngle:number;_inverseSquaredRange:number;_lightAngleScale:number;_lightAngleOffset:number}

let installed=false;
const direction=new Vector3(),ground=new Color3();

/** Install once for the page; the replacements behave exactly like Babylon 9.25's own. */
export function enableUniformNameCache():void{
 if(installed)return;installed=true;
 const proto=UniformBuffer.prototype as unknown as Record<string,unknown>;
 proto._updateFloatForEffect=function(this:Buffer,name:string,x:number,suffix=''){this._currentEffect.setFloat(uniformName(name,suffix),x);};
 proto._updateFloat2ForEffect=function(this:Buffer,name:string,x:number,y:number,suffix=''){this._currentEffect.setFloat2(uniformName(name,suffix),x,y);};
 proto._updateFloat3ForEffect=function(this:Buffer,name:string,x:number,y:number,z:number,suffix=''){this._currentEffect.setFloat3(uniformName(name,suffix),x,y,z);};
 proto._updateFloat4ForEffect=function(this:Buffer,name:string,x:number,y:number,z:number,w:number,suffix=''){this._currentEffect.setFloat4(uniformName(name,suffix),x,y,z,w);};
 proto._updateColor3ForEffect=function(this:Buffer,name:string,color:Color3,suffix=''){this._currentEffect.setColor3(uniformName(name,suffix),color);};
 proto._updateColor4ForEffect=function(this:Buffer,name:string,color:Color3,alpha:number,suffix=''){this._currentEffect.setColor4(uniformName(name,suffix),color,alpha);};
 proto._updateDirectColor4ForEffect=function(this:Buffer,name:string,color:Color4,suffix=''){this._currentEffect.setDirectColor4(uniformName(name,suffix),color);};

 // Same as SpotLight.transferToEffect in 9.25 with the normalized direction written into a reused vector.
 SpotLight.prototype.transferToEffect=function(this:SpotLight,_effect:Effect,lightIndex:string){
  const self=this as unknown as LightInternals,buffer=self._uniformBuffer,offset=self._scene.floatingOriginOffset;
  if(this.computeTransformedInformation()){
   const p=this.transformedPosition;
   buffer.updateFloat4('vLightData',p.x-offset.x,p.y-offset.y,p.z-offset.z,this.exponent,lightIndex);
   this.transformedDirection.normalizeToRef(direction);
  }else{
   const p=this.position;
   buffer.updateFloat4('vLightData',p.x-offset.x,p.y-offset.y,p.z-offset.z,this.exponent,lightIndex);
   this.direction.normalizeToRef(direction);
  }
  buffer.updateFloat4('vLightDirection',direction.x,direction.y,direction.z,self._cosHalfAngle,lightIndex);
  buffer.updateFloat4('vLightFalloff',this.range,self._inverseSquaredRange,self._lightAngleScale,self._lightAngleOffset,lightIndex);
  return this;
 };
 // Same as HemisphericLight.transferToEffect in 9.25 without the two new objects per bind.
 HemisphericLight.prototype.transferToEffect=function(this:HemisphericLight,_effect:Effect,lightIndex:string){
  const buffer=(this as unknown as LightInternals)._uniformBuffer;
  this.direction.normalizeToRef(direction);
  buffer.updateFloat4('vLightData',direction.x,direction.y,direction.z,0,lightIndex);
  this.groundColor.scaleToRef(this.intensity,ground);
  buffer.updateColor3('vLightGround',ground,lightIndex);
  return this;
 };
}
