/** Deterministic cloud layers evaluated only on the sky dome, behind world geometry. */
export const atmosphereFragment = `
precision highp float;
varying vec3 direction;
uniform vec3 horizon;
uniform vec3 zenith;
uniform vec3 sunDirection;
uniform float sunlight;
uniform float sunset;
uniform float cloudCover;
uniform float cloudTime;
uniform float night;
uniform float stormStrength;
uniform float urbanNight;
uniform float cityGlow;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float cloudNoise(vec2 p){float n=0.0;float weight=.53;for(int i=0;i<4;i++){n+=noise(p)*weight;p=mat2(1.6,1.2,-1.2,1.6)*p+vec2(13.7,9.2);weight*=.5;}return n;}
void main(){
 vec3 ray=normalize(direction);
 float air=1.0-exp(-max(ray.y,0.0)*3.0);
 vec3 color=mix(horizon,zenith,air);
 float alignment=max(dot(ray,normalize(sunDirection)),0.0);
 vec2 p=ray.xz/(max(ray.y,.03)+.17)*1.8+vec2(cloudTime*.003,cloudTime*.001);
 float body=cloudNoise(p);
 float veil=cloudNoise(p*.48+vec2(57.0,cloudTime*.0007));
 float threshold=mix(.71,.23,cloudCover)-stormStrength*.08;
 float cloud=smoothstep(threshold,threshold+.18,body+veil*.08);
 cloud*=smoothstep(-.025,mix(.17,.065,stormStrength),ray.y);
 float shade=clamp((body-threshold)*2.5,0.0,1.0);
 vec3 cloudColor=mix(vec3(.73,.78,.80),vec3(.96,.96,.92),shade)*(1.0-night*.86);
 vec3 stormCloud=mix(vec3(.38,.43,.46),vec3(.16,.20,.24),shade)*(1.0-night*.80);
 cloudColor=mix(cloudColor,stormCloud,stormStrength);
 cloudColor=mix(cloudColor,vec3(.98,.69,.47),sunset*(1.0-air)*.48*(1.0-stormStrength));
 cloudColor=mix(cloudColor,horizon,cloudCover*.16+(1.0-air)*.18);
 color+=vec3(1.0,.81,.59)*(pow(alignment,280.0)*.10+pow(alignment,2400.0)*.28)*sunlight*(1.0-cloud*.95);
 color=mix(color,cloudColor,cloud*.91);
 float horizonGlow=1.0-smoothstep(.0,.22,max(ray.y,0.0));
 color+=vec3(.15,.065,.021)*horizonGlow*cityGlow;
 float urbanAir=smoothstep(0.0,.85,max(ray.y,0.0));
 float glow=exp(-max(ray.y,0.0)*7.0);
 vec3 urban=mix(vec3(.014,.024,.055),vec3(.003,.006,.018),urbanAir)+vec3(.037,.018,.012)*glow;
 urban=mix(urban,vec3(.028,.039,.066)+vec3(.020,.009,.002)*glow,cloud*.30);
 color=mix(color,urban,urbanNight);
 gl_FragColor=vec4(color,1.0);
}`;
