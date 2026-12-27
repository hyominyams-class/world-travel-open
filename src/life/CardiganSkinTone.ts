import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';

/** Color grading for the cardigan model's exposed skin, in its authored rest pose.
 * Keep the shared clothing atlas neutral and the selection attached during animation.
 */
export class CardiganSkinTone extends MaterialPluginBase {
  constructor(material: PBRMaterial) {
    super(material, 'CardiganSkinTone', 200, {}, true, true);
  }

  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'varying vec3 vCardiganRestPosition;',
      CUSTOM_VERTEX_MAIN_BEGIN: 'vCardiganRestPosition = position;',
    };
    if (shaderType === 'fragment') return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying vec3 vCardiganRestPosition;',
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
        vec3 skinPosition = vCardiganRestPosition;
        float skinHead = smoothstep(1.39, 1.44, skinPosition.y);
        float skinNeck = smoothstep(1.36, 1.38, skinPosition.y)
          * (1.0 - smoothstep(0.065, 0.095, abs(skinPosition.x)));
        float skinHands = (1.0 - smoothstep(1.015, 1.04, skinPosition.y))
          * smoothstep(0.70, 0.75, skinPosition.y)
          * smoothstep(0.17, 0.20, abs(skinPosition.x))
          * smoothstep(0.005, 0.025, surfaceAlbedo.r - surfaceAlbedo.b);
        // Exclude dark hair, brows, pupils and strongly colored lip details.
        float skinLight = smoothstep(0.20, 0.42, min(surfaceAlbedo.r, min(surfaceAlbedo.g, surfaceAlbedo.b)));
        float skinMask = max(skinHead, max(skinNeck, skinHands)) * skinLight;
        surfaceAlbedo *= mix(vec3(1.0), vec3(0.96, 0.76, 0.66), skinMask);
      `,
    };
    return null;
  }
}
