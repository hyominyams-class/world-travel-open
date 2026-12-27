#!/usr/bin/env node
/**
 * Per-place background music: raw download -> seamless web loop.
 *
 *   node tools/audio/encode_place_music.mjs [placeId ...]
 *
 * Input:  assets-src/audio/bgm-flowmusic-2026-12-09/raw/<placeId>.(wav|mp3|m4a)  (originals, never modified)
 * Output: public/audio/bgm/v1/<placeId>.m4a (AAC-LC 96 kbps) and .mp3 (VBR ~100 kbps), 44.1 kHz stereo
 *         data/sources/bgm-place-music-v1.json  (loop points, loudness, hashes)
 *         src/life/placeMusic.generated.json    (runtime loop table)
 *
 * Steps: decode -> loudness-normalize to TARGET_LUFS -> choose a loop end whose following
 * audio best matches the audio after the loop start (envelope correlation, then sample
 * alignment) -> equal-power crossfade of the pre-start audio into the loop tail, so the body
 * wraps without a click -> append HEAD_COPY seconds of the body head (runtime crossfades two
 * streaming elements there) -> encode.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RAW = process.env.BGM_RAW ?? join(ROOT, 'assets-src/audio/bgm-flowmusic-2026-12-09/raw');
const OUT = process.env.BGM_OUT ?? join(ROOT, 'public/audio/bgm/v1');
const LEDGER = process.env.BGM_LEDGER ?? join(ROOT, 'data/sources/bgm-place-music-v1.json');
const TABLE = process.env.BGM_TABLE ?? join(ROOT, 'src/life/placeMusic.generated.json');
const RATE = 44100, TARGET_LUFS = -20, TRUE_PEAK = -1.5;
const START = 1.5;          // minimum seconds skipped at the head; also the crossfade source
const XFADE = 1.5;          // seconds of equal-power wrap crossfade
const HEAD_COPY = 5;        // must match HEAD_COPY in src/life/placeMusic.ts
const MIN_LOOP = 36, MAX_LOOP = 75, LONG_BIAS = .08;
/** Relative trims after loudness normalization: quiet rooms sit lower. */
const TRIM = { library: .8, cafe: .9, apartment: .9, ru_tiksi_station: .9 };

function run(cmd, args, input) {
  const result = spawnSync(cmd, args, { input, maxBuffer: 1 << 30 });
  if (result.status !== 0) throw new Error(`${cmd} ${args.join(' ')}\n${result.stderr}`);
  return result;
}
function decode(file, filters = []) {
  const args = ['-v', 'error', '-i', file, ...(filters.length ? ['-af', filters.join(',')] : []), '-ac', '2', '-ar', String(RATE), '-f', 'f32le', '-'];
  const bytes = run('ffmpeg', args).stdout;
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4).slice();
}
function loudness(file) {
  const out = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', `loudnorm=I=${TARGET_LUFS}:TP=${TRUE_PEAK}:print_format=json`, '-f', 'null', '-']).stderr.toString();
  const json = out.match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!json) throw new Error('loudnorm analysis missing');
  return JSON.parse(json[0]);
}
function envelope(stereo, hop = 441) {
  const frames = Math.floor(stereo.length / 2 / hop), env = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { let sum = 0; for (let i = f * hop; i < (f + 1) * hop; i++) { const m = (stereo[i * 2] + stereo[i * 2 + 1]) * .5; sum += m * m; } env[f] = Math.sqrt(sum / hop); }
  // Onset-weighted: positive first difference emphasises beats over sustained level.
  const onset = new Float32Array(frames); for (let f = 1; f < frames; f++) onset[f] = Math.max(0, env[f] - env[f - 1]) + env[f] * .25;
  return onset;
}
function correlation(a, ai, b, bi, n) {
  let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { const x = a[ai + i], y = b[bi + i]; ab += x * y; aa += x * x; bb += y * y; }
  return ab / Math.sqrt(aa * bb + 1e-12);
}
/** Skip a quiet intro and stop before a fade-out: both would repeat audibly in a loop. */
function bodyRange(stereo) {
  const hop = RATE / 2, frames = Math.floor(stereo.length / 2 / hop), rms = [];
  for (let f = 0; f < frames; f++) { let sum = 0; for (let i = f * hop; i < (f + 1) * hop; i++) { const m = (stereo[i * 2] + stereo[i * 2 + 1]) * .5; sum += m * m; } rms.push(Math.sqrt(sum / hop)); }
  const sorted = [...rms].sort((a, b) => a - b), median = sorted[Math.floor(sorted.length / 2)], floor = median * .5;
  let first = rms.findIndex(v => v >= floor); if (first < 0) first = 0;
  let last = rms.length - 1; while (last > first && rms[last] < floor) last--;
  return { start: Math.min(15, Math.max(START, first * .5)), end: (last + 1) * .5 };
}
function chooseLoop(stereo, startSeconds, endSeconds) {
  const hop = 441, env = envelope(stereo, hop), fps = RATE / hop;
  const start = Math.round(startSeconds * fps), window = Math.round(6 * fps);
  const maxLoop = Math.min(MAX_LOOP, endSeconds - startSeconds - 6.5);
  if (maxLoop < MIN_LOOP) throw new Error(`usable body too short (${(endSeconds - startSeconds).toFixed(1)} s) for a ${MIN_LOOP} s loop`);
  let best = { score: -2, frames: 0 };
  for (let frames = Math.round(MIN_LOOP * fps); frames <= Math.round(maxLoop * fps); frames++) {
    // Mild preference for longer loops: repetition is less noticeable.
    const score = correlation(env, start, env, start + frames, window) + frames / fps / maxLoop * LONG_BIAS;
    if (score > best.score) best = { score, frames };
  }
  // Sample-level alignment within +-12 ms on the mono waveform.
  const coarse = (start + best.frames) * hop, ref = Math.round(startSeconds * RATE), span = Math.round(.08 * RATE), reach = Math.round(.012 * RATE);
  let bestShift = 0, bestScore = -2;
  const mono = (i) => (stereo[i * 2] + stereo[i * 2 + 1]) * .5;
  for (let shift = -reach; shift <= reach; shift++) {
    let ab = 0, aa = 0, bb = 0; for (let i = 0; i < span; i++) { const x = mono(ref + i), y = mono(coarse + shift + i); ab += x * y; aa += x * x; bb += y * y; }
    const score = ab / Math.sqrt(aa * bb + 1e-12); if (score > bestScore) { bestScore = score; bestShift = shift; }
  }
  return { loopSamples: coarse + bestShift - ref, envelopeScore: best.score, waveScore: bestScore };
}
function buildLoop(stereo, loopSamples, startSeconds) {
  const s = Math.round(startSeconds * RATE), x = Math.round(XFADE * RATE), head = Math.round(HEAD_COPY * RATE);
  const body = stereo.slice(s * 2, (s + loopSamples) * 2);
  // Wrap: the last XFADE seconds fade into the audio that precedes the loop start.
  for (let i = 0; i < x; i++) {
    const t = (i + .5) / x, fadeOut = Math.cos(t * Math.PI / 2), fadeIn = Math.sin(t * Math.PI / 2);
    const dst = (loopSamples - x + i) * 2, src = (s - x + i) * 2;
    for (let c = 0; c < 2; c++) body[dst + c] = body[dst + c] * fadeOut + stereo[src + c] * fadeIn;
  }
  const out = new Float32Array((loopSamples + head) * 2);
  out.set(body, 0); out.set(body.subarray(0, head * 2), loopSamples * 2);
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  const ceiling = 10 ** (TRUE_PEAK / 20); if (peak > ceiling) for (let i = 0; i < out.length; i++) out[i] *= ceiling / peak;
  return { out, peak: Math.min(peak, ceiling) };
}
function encode(pcm, place) {
  mkdirSync(OUT, { recursive: true });
  const input = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength), raw = ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-'];
  const m4a = join(OUT, `${place}.m4a`), mp3 = join(OUT, `${place}.mp3`);
  const aac = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout.includes('aac_at') ? 'aac_at' : 'aac';
  run('ffmpeg', [...raw, '-c:a', aac, '-b:a', '96k', '-movflags', '+faststart', m4a], input);
  run('ffmpeg', [...raw, '-c:a', 'libmp3lame', '-q:a', '6', mp3], input);
  return { m4a, mp3 };
}
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

const briefs = JSON.parse(readFileSync(join(ROOT, 'assets-src/audio/bgm-flowmusic-2026-12-09/briefs.json'), 'utf8')).places;
const wanted = new Set(process.argv.slice(2));
const ledger = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : { version: 1, tracks: {} };
const table = existsSync(TABLE) ? JSON.parse(readFileSync(TABLE, 'utf8')) : {};
const rawFiles = existsSync(RAW) ? readdirSync(RAW) : [];
for (const brief of briefs) {
  if (wanted.size && !wanted.has(brief.id)) continue;
  const name = rawFiles.find(file => file.replace(/\.(wav|mp3|m4a|flac)$/i, '') === brief.id);
  if (!name) { console.log(`skip ${brief.id}: no raw file`); continue; }
  const source = join(RAW, name), measured = loudness(source);
  const gainDb = TARGET_LUFS - Number(measured.input_i);
  const stereo = decode(source, [`volume=${gainDb.toFixed(2)}dB`]);
  const range = bodyRange(stereo), loop = chooseLoop(stereo, range.start, range.end), built = buildLoop(stereo, loop.loopSamples, range.start), files = encode(built.out, brief.id);
  const loopEnd = +(loop.loopSamples / RATE).toFixed(4);
  table[brief.id] = { id: brief.id, loopEnd, gain: TRIM[brief.id] ?? 1 };
  ledger.tracks[brief.id] = {
    place: brief.id, source: `assets-src/audio/bgm-flowmusic-2026-12-09/raw/${name}`, sourceSha256: sha(source),
    inputLufs: Number(measured.input_i), normalizedTo: TARGET_LUFS, appliedGainDb: +gainDb.toFixed(2),
    loopStartInSource: range.start, usableEndInSource: range.end, loopSeconds: loopEnd, headCopySeconds: HEAD_COPY, wrapCrossfadeSeconds: XFADE,
    loopMatch: { envelope: +loop.envelopeScore.toFixed(3), waveform: +loop.waveScore.toFixed(3) },
    outputs: Object.fromEntries(Object.entries(files).map(([kind, file]) => [kind, { url: '/audio/bgm/v1/' + file.split('/').pop(), bytes: readFileSync(file).length, sha256: sha(file) }])),
    encoding: { sampleRate: RATE, channels: 2, m4a: 'AAC-LC 96 kbps', mp3: 'LAME VBR q6' },
  };
  console.log(`${brief.id}: start ${range.start}s end ${range.end}/${(stereo.length / 2 / RATE).toFixed(1)}s loop ${loopEnd}s match env ${loop.envelopeScore.toFixed(2)} wave ${loop.waveScore.toFixed(2)} gain ${gainDb.toFixed(1)}dB`);
}
writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + '\n');
writeFileSync(TABLE, JSON.stringify(table, null, 1) + '\n');
