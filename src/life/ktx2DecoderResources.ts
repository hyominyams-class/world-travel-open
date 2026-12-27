import decoder from '../../public/assets/decoders/ktx2-9.25.0/manifest.json';

export const ktx2DecoderRoot='/assets/decoders/ktx2-9.25.0/';
// The shipped UASTC files use Zstandard and the ASTC/BC7 GPU paths. The pinned
// optional transcoders remain at their same-origin URLs for other formats.
const startupNames=new Set(['babylon.ktx2Decoder.js','zstddec.wasm','uastc_astc.wasm','uastc_bc7.wasm']);
export const ktx2StartupDecoderFiles=decoder.files.filter(entry=>startupNames.has(entry.file));
