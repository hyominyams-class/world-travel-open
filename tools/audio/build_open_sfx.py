#!/usr/bin/env python3
"""Builds the interaction sounds, body sounds and city ambience of the open edition.

Everything here is synthesised from noise and tones, or cut from CC0 recordings already in public/audio
(see data/sources/open-sfx-v1.json). The results are released under CC0 1.0.
Needs numpy and ffmpeg:  python3 tools/audio/build_open_sfx.py [name ...]
Timing matters: src/life/LifeSoundscape.ts `assetTrim` skips or cuts parts of some files.
"""
import hashlib, json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

SR = 48000
ROOT = Path(__file__).resolve().parents[2]
AUDIO = ROOT / 'public/audio'
SOUNDS = {}

def sound(path, dur, momentary, integrated=False, sources=()):
    def add(fn):
        SOUNDS[path] = dict(fn=fn, dur=dur, target=momentary, integrated=integrated, sources=list(sources))
        return fn
    return add

# --- building blocks -------------------------------------------------------------------------
def n(sec): return int(round(sec * SR))
def t(sec): return np.arange(n(sec)) / SR
def noise(rng, sec): return rng.standard_normal(n(sec))
def band(x, lo, hi, order=2):
    """Smooth band-pass in the frequency domain; output of noise stays loopable."""
    f = np.fft.rfftfreq(len(x), 1 / SR); f[0] = 1e-3
    g = 1 / np.sqrt(1 + (lo / f) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))
    y = np.fft.irfft(np.fft.rfft(x) * g, len(x)); return y / (np.sqrt(np.mean(y ** 2)) + 1e-12)
def decay(sec, tau, attack=.001): x = t(sec); return np.minimum(1, x / attack) * np.exp(-x / tau)
def bump(sec, centre, width): return np.exp(-.5 * ((t(sec) - centre) / width) ** 2)
def curve(sec, points): return np.interp(t(sec), *zip(*points))
def modes(sec, spec):
    x = t(sec); return sum(a * np.sin(2 * np.pi * f * x + i) * np.exp(-x / d) for i, (f, a, d) in enumerate(spec))
def put(out, at, x, gain=1.):
    i = n(at); m = min(len(x), len(out) - i)
    if m > 0: out[i:i + m] += gain * x[:m]
    return out
def knock(rng, body=130, sec=.22, tau=.035, bright=1800):
    """Soft contact of wood, card or a covered book."""
    return modes(sec, [(body, 1, tau), (body * 1.72, .55, tau * .8), (body * 2.9, .3, tau * .5), (body * 4.6, .14, tau * .3)]) \
        + .5 * band(noise(rng, sec), 150, bright) * decay(sec, tau * .3)
def click(rng, lo=1500, hi=7000, sec=.05, tau=.004): return band(noise(rng, sec), lo, hi) * decay(sec, tau, .0004)
def ceramic(rng, base=1750, sec=.4, tau=.05):
    return modes(sec, [(base, 1, tau), (base * 1.63, .7, tau * .8), (base * 2.42, .45, tau * .6), (base * 3.7, .25, tau * .4)]) + .35 * click(rng, 900, 6000, sec, .005)
def crackle(rng, sec, rate, lo, hi, env):
    """Paper, crust and foil: many tiny random ticks shaped by an envelope."""
    x = np.zeros(n(sec)); hits = rng.random(len(x)) < rate / SR * env
    x[hits] = rng.normal(size=hits.sum()) * rng.random(hits.sum()) ** 2 * 3
    return band(x, lo, hi) if hits.any() else x
def bubbles(rng, sec, rate, lo, hi, env):
    out = np.zeros(n(sec))
    for at in np.sort(rng.random(int(rate * sec)) * sec):
        amp = np.interp(at, t(sec), env)
        if amp < .03: continue
        f, d = rng.uniform(lo, hi), rng.uniform(.012, .04); x = t(d * 4)
        put(out, at, np.sin(2 * np.pi * (f * x + f * .6 * x ** 2 / (d * 4))) * np.exp(-x / d) * np.minimum(1, x / .002), amp * rng.uniform(.3, 1))
    return out
def load(path, start=0., dur=None, speed=1.):
    """CC0 recording from this repository; speed < 1 lowers the pitch."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(AUDIO / path), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, 'f4').astype(float)[n(start):]
    if speed != 1: x = np.interp(np.arange(0, len(x) - 1, speed), np.arange(len(x)), x)
    if dur: x = x[:n(dur)]
    return x / (np.abs(x).max() + 1e-9)
def fade(x, a=.005, b=.03):
    x = x.copy(); i, o = n(a), n(b); x[:i] *= np.linspace(0, 1, i); x[-o:] *= np.linspace(1, 0, o); return x
def fit(x, sec): y = np.zeros(n(sec)); m = min(len(y), len(x)); y[:m] = x[:m]; return y

# --- books and shelf -------------------------------------------------------------------------
@sound('travel/sfx/book_pickup.mp3', .89, -25)
def _(r):
    o = band(noise(r, .89), 500, 4200) * curve(.89, [(0, 0), (.03, .5), (.3, .28), (.55, .35), (.75, .05), (.89, 0)]) * .22
    return put(put(o, .02, knock(r, 170), .45), .74, knock(r, 120), .8)
@sound('travel/sfx/book_place.mp3', 1.2, -26.5)
def _(r): return put(put(np.zeros(n(1.2)), 1.05, knock(r, 105, .15, .04), 1), 1.09, knock(r, 150, .11, .03), .6)
@sound('travel/sfx/book_open.mp3', 1.71, -32.4)
def _(r):
    o = band(noise(r, 1.71), 900, 6500) * (bump(1.71, .22, .09) * .5 + bump(1.71, .8, .2) * .35)
    return put(o + crackle(r, 1.71, 260, 900, 6000, bump(1.71, .6, .3)) * .12, 1.42, knock(r, 140), .9)
@sound('travel/sfx/book_page_turn.mp3', 1.4, -34)
def _(r):
    a = band(noise(r, 1.4), 1800, 9000) * bump(1.4, .22, .05); b = band(noise(r, 1.4), 900, 5000) * bump(1.4, .5, .14) * .6
    return a + b + put(crackle(r, 1.4, 500, 1500, 9000, bump(1.4, .4, .2)) * .25, .72, knock(r, 260, .15, .02, 4000), .5)
@sound('travel/sfx/book_close.mp3', 1.3, -33)
def _(r): return put(np.zeros(n(1.3)), .02, knock(r, 115, .3, .05, 2600)) + band(noise(r, 1.3), 300, 2500) * decay(1.3, .05) * .25
@sound('travel/sfx/product_pickup.mp3', 1.2, -22.5)
def _(r):
    o = crackle(r, 1.2, 900, 1400, 8500, curve(1.2, [(0, .7), (.2, .3), (.7, .25), (1, 1), (1.2, 0)])) * .5
    return put(put(o, .01, knock(r, 230, .2, .02, 3500), .6), .98, knock(r, 260, .18, .022, 3500), .9)
@sound('travel/sfx/paper_bag.mp3', 1.5, -20.6)
def _(r):
    e = bump(1.5, .06, .05) + .7 * bump(1.5, .38, .1) + .55 * bump(1.5, .8, .13) + .25 * bump(1.5, 1.08, .06)
    return crackle(r, 1.5, 1700, 700, 7500, np.minimum(1, e)) + band(noise(r, 1.5), 500, 4500) * e * .3

# --- cups, ice, water ------------------------------------------------------------------------
@sound('travel/sfx/cup_pickup.mp3', 1.1, -23.4)
def _(r):
    o = put(np.zeros(n(1.1)), .01, ceramic(r, 1620, .4, .05)); put(o, .09, ceramic(r, 2050, .3, .035), .4)
    return o + band(noise(r, 1.1), 400, 2600) * bump(1.1, .45, .14) * .05
@sound('travel/sfx/cup_place.mp3', 1.06, -24.1)
def _(r):
    o = put(np.zeros(n(1.06)), 0, ceramic(r, 1480, .5, .055)); put(o, 0, knock(r, 180, .2, .03), .7)
    return put(o, .075, ceramic(r, 1530, .3, .03), .35)
@sound('travel/sfx/ice_rattle.mp3', 1.5, -19.9)
def _(r):
    o = np.zeros(n(1.5))
    for at in np.sort(np.concatenate([r.normal(.25, .12, 9), r.normal(.75, .13, 13), r.normal(1.15, .1, 6)])):
        f = r.uniform(2300, 4300); put(o, float(np.clip(at, .005, 1.4)), modes(.2, [(f, 1, .022), (f * 1.51, .6, .016), (f * 2.13, .35, .01)]) + .25 * click(r, 2500, 9000, .2, .002), r.uniform(.25, 1))
    return o
@sound('travel/sfx/straw_sip.mp3', 1.97, -20.2)
def _(r):
    e = curve(1.97, [(0, 0), (.05, 1), (.9, .8), (1.5, .55), (1.75, .1), (1.97, 0)])
    flutter = .55 + .45 * np.sin(2 * np.pi * (15 * t(1.97) + 2 * np.sin(2 * np.pi * 1.3 * t(1.97))))
    return (band(noise(r, 1.97), 800, 3800) * .5 * flutter + bubbles(r, 1.97, 95, 480, 1500, np.ones(n(1.97)))) * e
@sound('travel/sfx/water_pour.mp3', 2.47, -20.7)
def _(r):
    e = curve(2.47, [(0, 0), (.36, .02), (.46, .8), (1.2, 1), (2.1, .9), (2.47, 0)])
    return (bubbles(r, 2.47, 260, 420, 1900, e) * 1.1 + band(noise(r, 2.47), 700, 6000) * e * .28 + band(noise(r, 2.47), 180, 700) * e * .16)
@sound('travel/sfx/dispenser_start.mp3', 1.78, -22)
def _(r):
    o = put(np.zeros(n(1.78)), .11, click(r, 900, 5000, .08, .006), 1); put(o, .115, knock(r, 210, .2, .02), .8)
    return o + band(noise(r, 1.78), 300, 2400) * curve(1.78, [(0, 0), (.14, 0), (.3, .22), (.55, .2), (.8, .08), (1.78, 0)])
@sound('travel/sfx/dispenser_stop.mp3', 1.4, -20)
def _(r):
    o = put(np.zeros(n(1.4)), .22, click(r, 800, 4500, .08, .007), 1); put(o, .225, knock(r, 190, .2, .025), .9)
    return o + bubbles(r, 1.4, 16, 500, 1200, curve(1.4, [(0, 0), (.3, .5), (1.1, .1), (1.4, 0)])) * .35

# --- shop and doors --------------------------------------------------------------------------
def tone(sec, f, tau=None):
    x = t(sec); y = np.sin(2 * np.pi * f * x) + .18 * np.sin(4 * np.pi * f * x) + .08 * np.sin(6 * np.pi * f * x)
    return fade(y * (np.exp(-x / tau) if tau else 1), .003, .012)
@sound('travel/sfx/barcode_scan.mp3', 1., -21)
def _(r): return put(np.zeros(n(1.)), .02, tone(.11, 2150))
@sound('travel/sfx/card_tap.mp3', 1., -29.3)
def _(r): return put(put(np.zeros(n(1.)), .01, knock(r, 420, .12, .012, 5000), .8), .13, tone(.09, 1760), .22)
@sound('travel/sfx/payment_approved.mp3', .56, -21.6)
def _(r): return put(put(np.zeros(n(.56)), .01, tone(.2, 1318.5, .12)), .14, tone(.38, 1760, .13), 1)
@sound('travel/sfx/cafe_bell.mp3', 1.98, -16)
def _(r):
    bell = lambda f: modes(1.6, [(f, 1, .45), (f * 2.01, .5, .3), (f * 2.76, .4, .2), (f * 5.4, .2, .07)]) * np.minimum(1, t(1.6) / .001)
    return fade(put(put(np.zeros(n(1.98)), .01, bell(2093)), .19, bell(2349), .55), .001, .3)
@sound('travel/sfx/camera_shutter.mp3', 1., -21)
def _(r):
    o = put(np.zeros(n(1.)), .01, click(r, 1200, 8000, .06, .006)); put(o, .012, knock(r, 380, .1, .012, 5000), .7)
    return put(put(o, .085, click(r, 1700, 9000, .06, .005), .75), .13, band(noise(r, .12), 900, 3500) * decay(.12, .03), .12)
@sound('travel/sfx/door_open.mp3', .92, -22.2)
def _(r):
    o = put(np.zeros(n(.92)), .1, click(r, 900, 5500, .08, .008), .6); put(o, .29, knock(r, 150, .25, .035), 1); put(o, .29, click(r, 1100, 5000, .08, .008), .7)
    return o + band(noise(r, .92), 180, 1200) * bump(.92, .48, .09) * .14
@sound('travel/sfx/door_close.mp3', 1.16, -23.4)
def _(r):
    o = band(noise(r, 1.16), 150, 900) * bump(1.16, .12, .04) * .15
    return put(put(o, .19, knock(r, 88, .35, .06, 1500), 1), .25, click(r, 1200, 5200, .08, .007), .5)
@sound('travel/sfx/bungeoppang_bite.mp3', 1.5, -20.2)
def _(r):
    e = bump(1.5, .08, .03) + .35 * bump(1.5, .5, .06) + .3 * bump(1.5, .85, .06) + .22 * bump(1.5, 1.2, .06)
    return crackle(r, 1.5, 2300, 500, 6500, np.minimum(1, e)) + band(noise(r, 1.5), 180, 900) * e * .4

# --- cloth and umbrella (fabric is the CC0 awning and flag recordings) ------------------------
AWNING, FLAG, BREATH, RAIN = 'field-air/awning-v1.mp3', 'field-air/flag-v1.mp3', 'field-air/breath-v1.mp3', 'cc-weather-v1/rain.mp3'
@sound('travel/sfx/cloth_pull_v2.mp3', .56, -23.3, sources=[FLAG])
def _(r): return fit(load(FLAG, .6, .56, 1.2), .56) * curve(.56, [(0, 0), (.06, .2), (.22, 1), (.4, .35), (.5, 0), (.56, 0)])
@sound('travel/sfx/umbrella_unfold.mp3', .44, -23.2, sources=[AWNING])
def _(r): return fit(load(AWNING, .5, .44), .44) * curve(.44, [(0, 0), (.05, .15), (.13, 1), (.28, .35), (.44, 0)]) + band(noise(r, .44), 90, 700) * bump(.44, .14, .035) * .3
@sound('travel/sfx/umbrella_fold.mp3', 1.5, -26.2, sources=[AWNING])
def _(r): return fit(load(AWNING, 1.4, 1.5, .95), 1.5) * curve(1.5, [(0, 0), (.05, 1), (.4, .5), (.8, .7), (1.3, .25), (1.5, 0)])
@sound('travel/sfx/umbrella_slide.mp3', 1.45, -23.4)
def _(r):
    e = curve(1.45, [(0, 0), (.05, .4), (.85, 1), (.95, .2), (1.45, 0)])
    return put(band(noise(r, 1.45), 1300, 5200) * e * .25, .88, click(r, 1300, 7000, .1, .008), 1)
@sound('travel/sfx/umbrella_lock.mp3', .9, -32)
def _(r): return put(put(np.zeros(n(.9)), .02, click(r, 1500, 7500, .08, .006)), .025, knock(r, 520, .12, .012, 5000), .6)
@sound('travel/sfx/umbrella_unlock.mp3', 1., -26.2)
def _(r): return put(put(np.zeros(n(1.)), .26, click(r, 1400, 7000, .08, .006)), .265, knock(r, 460, .12, .013, 5000), .6)
@sound('travel/sfx/rain_umbrella.mp3', 8.49, -27, True, [RAIN])
def _(r):
    base = band(fit(load(RAIN, .5, 8.49), 8.49), 250, 3200); drops = np.zeros(n(8.49))
    for at in r.random(620) * 8.4: put(drops, at, modes(.06, [(r.uniform(260, 620), 1, .009), (r.uniform(900, 1700), .5, .005)]), r.uniform(.15, 1) ** 2)
    return base * .5 + drops * 1.6

# --- running and wet footsteps ----------------------------------------------------------------
STONE = 'cc-weather-v1/stone-1.mp3'
@sound('travel/sfx/contacts-v2/foot_run.mp3', .15, -26.4, sources=[STONE])
def _(r): return fade(fit(load(STONE, .04, .15, 1.08), .15), .001, .04) + put(np.zeros(n(.15)), .004, knock(r, 95, .14, .022, 1200), .35)
@sound('travel/sfx/contacts-v2/foot_wet.mp3', .18, -23.8, sources=[STONE])
def _(r): return fade(fit(load(STONE, .04, .18), .18), .001, .05) * .7 + band(noise(r, .18), 1200, 7500) * decay(.18, .035) * .22 + bubbles(r, .18, 90, 700, 2200, decay(.18, .06)) * .35

# --- body sounds: one CC0 recording of a woman out of breath, re-timed; lower for the man -------
def gasp(dur, speed):
    b = load(BREATH, 0, None, speed); o = put(np.zeros(n(dur)), .07, fade(b, .02, .15))
    if dur - .07 > len(b) / SR + .3: put(o, .07 + len(b) / SR, fade(b[:n(dur)], .05, .2), .5)
    return fade(o, .01, .2)
def shiver(r, dur, speed):
    x = gasp(dur, speed); s = t(dur); wobble = np.sin(2 * np.pi * (8.2 * s + .25 * np.sin(2 * np.pi * .9 * s)))
    return x * (.62 + .38 * wobble)
@sound('travel/body_gasp_woman_02.mp3', 3.55, -13.3, sources=[BREATH])
def _(r): return gasp(3.55, 1)
@sound('travel/body_shiver_woman_01.mp3', 4., -13.2, sources=[BREATH])
def _(r): return shiver(r, 4., 1.04)
@sound('travel/sfx/body_gasp_man.mp3', 2.32, -20.6, sources=[BREATH])
def _(r): return gasp(2.32, .8)
@sound('travel/sfx/body_shiver_man.mp3', 2.95, -18.3, sources=[BREATH])
def _(r): return shiver(r, 2.95, .82)

# --- city ambience: loops seamlessly because every part wraps around ----------------------------
def city(r, dur, cars, far):
    x = band(noise(r, dur), 45, 260, 1) * .9 + band(noise(r, dur), 250, 1100, 1) * .3 + band(noise(r, dur), 1200, 5000, 1) * .05
    for at, width, gain in cars:
        d = np.abs((t(dur) - at + dur / 2) % dur - dur / 2); x += band(noise(r, dur), 220, 1500) * np.exp(-.5 * (d / width) ** 2) * gain
    return x * (1 + far * np.sin(2 * np.pi * 2 * t(dur) / dur))
@sound('travel/amb_city_01.mp3', 8.95, -24, True)
def _(r): return city(r, 8.95, [(1.6, .7, .45), (5.9, .9, .35)], .12)
@sound('travel/amb_city_02.mp3', 9.57, -24, True)
def _(r): return city(r, 9.57, [(2.4, .8, .3), (4.7, .6, .4), (8.0, .9, .35)], .1)

# --- loudness and encoding ---------------------------------------------------------------------
def pcm(x): return np.clip(x, -1, 1).astype('<f4').tobytes()
def loudness(x, integrated):
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'apad=whole_dur=1.5,ebur128', '-f', 'null', '-'], input=pcm(x), capture_output=True, check=True).stderr.decode()
    return float(re.findall(r'I: +(-?[\d.]+) LUFS', log)[-1]) if integrated else max(map(float, re.findall(r' M: *(-?[\d.]+)', log)))
def build(path):
    s = SOUNDS[path]; rng = np.random.default_rng(int(hashlib.sha256(path.encode()).hexdigest()[:8], 16))
    x = s['fn'](rng); x = x - x.mean()
    if not path.startswith('travel/amb_') and 'rain_umbrella' not in path: x = fade(x, .001, .02)
    x *= .5 / np.abs(x).max()
    for _ in range(3):
        x *= 10 ** ((s['target'] - loudness(x, s['integrated'])) / 20)
        peak = np.abs(x).max()
        if peak > .75: x = np.tanh(x / .75) * .75  # soft limit at -2.5 dBFS
    out = AUDIO / path; out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '96k', str(out)], input=pcm(x), check=True)
    return dict(path='public/audio/' + path, sha256=hashlib.sha256(out.read_bytes()).hexdigest(), durationSeconds=round(len(x) / SR, 2),
                madeFrom=['public/audio/' + p for p in s['sources']] or 'synthesised', loudnessLUFS=round(loudness(x, s['integrated']), 1), peakDb=round(20 * float(np.log10(np.abs(x).max())), 1))

if __name__ == '__main__':
    names = [p for p in SOUNDS if len(sys.argv) < 2 or any(a in p for a in sys.argv[1:])]
    with ThreadPoolExecutor(6) as pool: items = list(pool.map(build, names))
    for i in items: print(i['path'], i['durationSeconds'], i['loudnessLUFS'], i['peakDb'])
    if len(sys.argv) < 2:
        (ROOT / 'data/sources/open-sfx-v1.json').write_text(json.dumps(dict(version=1, license='CC0-1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',
            builder='tools/audio/build_open_sfx.py', note='Synthesised, or cut from the CC0 recordings named in madeFrom (credits: data/sources/field-air-v1.json and cc-weather-audio-v1.json).', items=items), indent=1) + '\n')
