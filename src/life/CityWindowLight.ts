import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';

/** A distant, screen-scaled facade glow on the existing north-city geometry. */
export class CityWindowLight extends MaterialPluginBase {
  amount = 0;
  constructor(material: PBRMaterial) { super(material, 'CityWindowLight', 235, {}); this._enable(true); }
  getUniforms() { return { ubo: [{ name: 'cityWindowNight', size: 1, type: 'float' }], fragment: 'uniform float cityWindowNight;' }; }
  bindForSubMesh(buffer: UniformBuffer) { buffer.updateFloat('cityWindowNight', this.amount); }
  getCustomCode(type: string) {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `float cityWindowHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        if(cityWindowNight > .01 && abs(normalW.y) < .34){
          float cityDistance=length(vPositionW.xz);
          if(cityDistance > 420. && cityDistance < 2600.){
            float farWindow=smoothstep(900.,2200.,cityDistance);
            float facadeAxis=abs(normalW.x)>abs(normalW.z)?vPositionW.z:vPositionW.x;
            vec2 grid=vec2(facadeAxis/mix(4.3,7.2,farWindow),vPositionW.y/mix(3.3,5.1,farWindow));
            vec2 cell=floor(grid),pane=fract(grid),district=floor(vPositionW.xz/90.);
            float districtActive=smoothstep(.28,.48,cityWindowHash(district));
            float density=mix(.10,.43,cityWindowHash(district+13.))*districtActive;
            float occupied=1.-step(density,cityWindowHash(cell+district*11.));
            float windowShape=smoothstep(.11,.22,pane.x)*(1.-smoothstep(.72,.84,pane.x))
              *smoothstep(.16,.27,pane.y)*(1.-smoothstep(.69,.81,pane.y));
            float variation=mix(.82,1.55,cityWindowHash(cell*3.7+district));
            vec3 windowHue=mix(vec3(1.85,.91,.34),vec3(1.45,1.23,.82),
              step(.72,cityWindowHash(cell*1.7+district*3.)));
            float detailFade=(1.-smoothstep(1900.,2600.,cityDistance))*districtActive*cityWindowNight;
            finalColor.rgb*=1.-windowShape*detailFade*.38;
            vec2 spillDelta=(pane-vec2(.48,.47))*vec2(1.,1.3);
            float spill=max(0.,1.-dot(spillDelta,spillDelta)*5.);
            finalColor.rgb+=windowHue*occupied*variation*detailFade*spill*.15;
            finalColor.rgb+=windowHue*occupied*windowShape*variation*detailFade;
          }
        }
      `,
    };
  }
}
