import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';

/** Sparse, slow atmospheric glints. All four corners share a phase; pools stay steady. */
export class ObservatoryLightShimmer extends MaterialPluginBase {
  seconds = 0;
  strength = 1;
  constructor(material: StandardMaterial) { super(material, 'ObservatoryLightShimmer', 240, {}); this._enable(true); }
  getAttributes(attributes: string[]) { attributes.push('nightPulse'); }
  getUniforms() {
    return { ubo: [{ name: 'observatoryShimmer', size: 2, type: 'vec2' }],
      vertex: 'uniform vec2 observatoryShimmer;' };
  }
  bindForSubMesh(buffer: UniformBuffer) { buffer.updateFloat2('observatoryShimmer', this.seconds, this.strength); }
  getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'attribute vec2 nightPulse; varying float vNightShimmer;',
      CUSTOM_VERTEX_MAIN_END: `
        float phase=nightPulse.x*62.83;
        float drift=sin(observatoryShimmer.x*(.65+nightPulse.x*.43)+phase);
        float glint=pow(max(0.,sin(observatoryShimmer.x*(.27+nightPulse.x*.12)+phase)),18.);
        vNightShimmer=1.+observatoryShimmer.y*nightPulse.y*(drift*.16+glint*1.8);
      `,
    };
    if (type === 'fragment') return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying float vNightShimmer;',
      CUSTOM_FRAGMENT_BEFORE_FOG: 'color.rgb*=vNightShimmer;',
    };
    return null;
  }
}
