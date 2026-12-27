/** Development-only, preview-only comparison cameras. Never a saved player pose. */
export const architectureCameras = {
  C1: { position: [42, 2.806, 86], target: [32, 18, -5] },
  C2: { position: [42, 2.806, 67], target: [104, 23, -14] },
  C3: { position: [59, 2.806, 18], target: [96, 5, -2] },
  C4: { position: [-28, 2.806, 23], target: [-20, 5, 10] },
  C5: { position: [-2, 2.806, 21], target: [-2, 2.7, 14.3] },
} as const;
export type ArchitectureCamera = keyof typeof architectureCameras;

export function architectureReview(search: string, development: boolean, preview: boolean, place: string) {
  if (!development || !preview || place !== 'cityhall') return undefined;
  const params = new URLSearchParams(search);
  const id = params.get('architecture');
  if (!id || !Object.hasOwn(architectureCameras, id)) return undefined;
  const value=params.get('lighting');
  const lighting: 'A'|'B'|'C'|'D'=value==='A'||value==='B'||value==='D'?value:'C';
  const quality:'standard'|'high'|undefined=params.get('quality')==='high'?'high':params.get('quality')==='standard'?'standard':undefined;
  return { quality, lighting, camera: id as ArchitectureCamera, fixedSeconds: 30, width: 1600, height: 900, fov: .82 };
}
