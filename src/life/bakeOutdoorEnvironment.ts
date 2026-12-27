/** Offline developer baker. Generates authored skies; never runs during gameplay. */
import { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe';
import { HDRFiltering } from '@babylonjs/core/Materials/Textures/Filtering/hdrFiltering';
import { Constants } from '@babylonjs/core/Engines/constants';
import { CreateEnvTextureAsync } from '@babylonjs/core/Misc/environmentTextureTools';
import { atmosphereFragment } from './atmosphere';

export interface EnvironmentBakePalette {horizon:string;zenith:string;ground:string;sunDirection:readonly[number,number,number];cloudCover?:number}
export async function bakeOutdoorEnvironment(engine:Engine, kind:'clear'|'overcast'|'night',palette?:EnvironmentBakePalette) {
  if(!import.meta.env.DEV)throw Error('Offline development bake only');
  const scene=new Scene(engine);scene.useRightHandedSystem=true;
  const camera=new UniversalCamera('Bake camera',Vector3.Zero(),scene);camera.minZ=.1;camera.maxZ=2000;scene.activeCamera=camera;
  Effect.ShadersStore.architectureBakeVertexShader=`precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 direction;void main(){direction=position;gl_Position=worldViewProjection*vec4(position,1.0);}`;
  // Visible sky values are display RGB; reflection radiance is stored linearly.
  // A neutral ground hemisphere avoids reflecting blue sky from below the ground.
  const ground=palette?Color3.FromHexString(palette.ground):new Color3(.26,.25,.23);
  Effect.ShadersStore.architectureBakeFragmentShader=atmosphereFragment.replace('gl_FragColor=vec4(color,1.0);',
    `color=mix(vec3(${ground.r},${ground.g},${ground.b})*(1.0-night*.94),color,smoothstep(-.14,.015,ray.y));gl_FragColor=vec4(pow(max(color,vec3(0.0)),vec3(2.2)),1.0);`);
  const sphere=MeshBuilder.CreateSphere('Authored reflection sky',{diameter:2400,segments:24},scene);
  const material=new ShaderMaterial('Authored sky radiance',scene,'architectureBake',{
    attributes:['position'],uniforms:['worldViewProjection','horizon','zenith','sunDirection','sunlight','cloudCover','cloudTime','night']});
  material.backFaceCulling=false;sphere.material=material;
  const dark=kind==='night',cloud=kind==='overcast';
  material.setColor3('horizon',Color3.FromHexString(palette?.horizon??(dark?'#182c43':cloud?'#8596a8':'#a9c9dd')));
  material.setColor3('zenith',Color3.FromHexString(palette?.zenith??(dark?'#0d1c33':cloud?'#7a929f':'#8eb9d4')));
  material.setVector3('sunDirection',palette?Vector3.FromArray([...palette.sunDirection]).scale(-1).normalize():new Vector3(-.58,dark?.13:.72,.4).normalize());
  material.setFloat('sunlight',dark?0:cloud?.12:1);material.setFloat('cloudCover',palette?.cloudCover??(cloud?.95:.3));
  material.setFloat('cloudTime',30);material.setFloat('night',dark?1:0);
  const probe=new ReflectionProbe('Offline sky',256,scene,true,true,true);probe.renderList=[sphere];probe.refreshRate=0;
  try {
    await material.forceCompilationAsync(sphere);
    probe.cubeTexture.render();
    await new HDRFiltering(engine,{quality:Constants.TEXTURE_FILTERING_QUALITY_OFFLINE}).prefilter(probe.cubeTexture);
    const data=await CreateEnvTextureAsync(probe.cubeTexture,{imageType:'image/png'});
    let binary='';for(const byte of new Uint8Array(data))binary+=String.fromCharCode(byte);
    return {base64:btoa(binary),kind,bytes:data.byteLength,size:256,filterSamples:4096,
      linear:true,invertZ:true,source:'Authored project atmosphere shader, frozen at 30 seconds; neutral lower hemisphere. No external HDR image.'};
  } finally {probe.dispose();scene.dispose();}
}
