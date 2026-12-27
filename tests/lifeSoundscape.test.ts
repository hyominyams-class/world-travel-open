import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionCuePlan, ambienceLevels, assetTrim, audioAssetCount, bodyCuePlan, bodyCueTrim, LifeSoundscape, recordingLevels } from '../src/life/LifeSoundscape';

function fakeAudio() {
  const parameter = () => ({ value: 0, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), setTargetAtTime: vi.fn() });
  const node = () => ({ connect: vi.fn((next: unknown) => next), disconnect: vi.fn() });
  const gains: ReturnType<typeof gain>[] = [];
  function gain() { return { ...node(), gain: parameter() }; }
  const sources: ReturnType<typeof source>[] = [];
  function source() { let buffer:unknown=null;return { ...node(), get buffer(){return buffer;},set buffer(value:unknown){if(buffer!==null&&value!==null)throw new Error('AudioBufferSource accepts a non-null buffer only once');buffer=value;}, loop: false, start: vi.fn(), stop: vi.fn() }; }
  const context = {
    state: 'suspended', sampleRate: 16, currentTime: 2, destination: node(),
    createGain: vi.fn(() => { const value = gain(); gains.push(value); return value; }),
    createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(64) })),
    createBufferSource: vi.fn(() => { const value = source(); sources.push(value); return value; }),
    createBiquadFilter: vi.fn(() => ({ ...node(), type: '', frequency: parameter(), Q: parameter() })),
    resume: vi.fn(async () => { context.state = 'running'; }),
    suspend: vi.fn(async () => { context.state = 'suspended'; }),
    close: vi.fn(async () => { context.state = 'closed'; }),
  };
  return { context, gains, sources, factory: vi.fn(() => context as unknown as AudioContext) };
}
const rainOutside = { outdoors: true, raining: true, umbrella: false, muted: false };
afterEach(() => vi.unstubAllGlobals());

describe('life soundscape opt-in and lifecycle', () => {
  it('does not repopulate audio or start pending requests when disposed during decoding',async()=>{
    const fake=fakeAudio(),finish:((buffer:AudioBuffer)=>void)[]=[];
    (fake.context as unknown as {decodeAudioData(data:ArrayBuffer):Promise<AudioBuffer>}).decodeAudioData=vi.fn(()=>new Promise<AudioBuffer>(resolve=>finish.push(resolve)));
    const fetchMock=vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}));vi.stubGlobal('fetch',fetchMock);
    const sound=new LifeSoundscape(fake.factory);sound.prepare('library');await vi.waitFor(()=>expect(finish).toHaveLength(2));
    expect(fetchMock).toHaveBeenCalledTimes(2);sound.dispose();for(const resolve of finish)resolve({duration:1,length:48000,numberOfChannels:1} as AudioBuffer);
    await vi.waitFor(()=>expect(sound.loadingStats.active).toBe(0));expect(sound.loadingStats.actions).toBe(0);expect(sound.loadingStats.recordings).toBe(0);expect(fetchMock).toHaveBeenCalledTimes(2);expect(fake.sources).toHaveLength(0);
  });
  it('prepares a silent context during loading and reuses it after the first gesture', async () => {
    const fake = fakeAudio(); const sound = new LifeSoundscape(fake.factory);
    expect(sound.prepare()).toBe(true);
    expect(fake.factory).toHaveBeenCalledTimes(1);
    expect(fake.sources).toHaveLength(0);
    expect(sound.enabled).toBe(false);
    expect(await sound.enable()).toBe(true);
    expect(fake.factory).toHaveBeenCalledTimes(1);
    expect(fake.sources).toHaveLength(3);
    sound.dispose();
    expect(fake.context.close).toHaveBeenCalledTimes(1);
  });

  it('does not create audio until opt-in and disposes every started source once', async () => {
    const fake = fakeAudio(); const sound = new LifeSoundscape(fake.factory);
    sound.update(rainOutside);
    expect(fake.factory).not.toHaveBeenCalled();
    expect(await sound.enable()).toBe(true);
    expect(fake.factory).toHaveBeenCalledTimes(1);
    expect(fake.sources).toHaveLength(3);
    fake.sources.forEach(source => expect(source.start).toHaveBeenCalledTimes(1));
    sound.dispose(); sound.dispose();
    fake.sources.forEach(source => { expect(source.stop).toHaveBeenCalledTimes(1); expect(source.disconnect).toHaveBeenCalledTimes(1); });
    expect(fake.context.close).toHaveBeenCalledTimes(1);
    expect(sound.enabled).toBe(false);
  });

  it('mutes immediately while paused/hidden and restores ambience with a fade', async () => {
    const fake = fakeAudio(); const sound = new LifeSoundscape(fake.factory);
    await sound.enable(); sound.update(rainOutside);
    expect(fake.gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 2, .18);
    sound.update({ ...rainOutside, muted: true });
    expect(fake.gains[0].gain.setValueAtTime).toHaveBeenLastCalledWith(0, 2);
    sound.update(rainOutside);
    expect(fake.gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 2, .18);
    sound.disable();
    expect(fake.context.suspend).toHaveBeenCalledTimes(1);
    expect(fake.gains[0].gain.setValueAtTime).toHaveBeenLastCalledWith(0, 2);
    sound.dispose();
  });

  it('keeps a rejected browser resume silent and allows another user gesture to retry', async () => {
    const fake = fakeAudio(); fake.context.resume.mockRejectedValueOnce(new Error('NotAllowedError'));
    const sound = new LifeSoundscape(fake.factory); sound.update(rainOutside);
    await expect(sound.enable()).rejects.toThrow('NotAllowedError');
    expect(sound.enabled).toBe(false);
    expect(fake.gains[0].gain.setValueAtTime).toHaveBeenLastCalledWith(0, 2);
    expect(await sound.enable()).toBe(true);
    expect(fake.factory).toHaveBeenCalledTimes(1);
    sound.dispose();
  });

  it('does not reactivate a disposed page when an earlier resume finishes', async () => {
    const fake = fakeAudio(); let finish!: () => void;
    fake.context.resume.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const sound = new LifeSoundscape(fake.factory); const enabling = sound.enable();
    sound.dispose(); finish();
    expect(await enabling).toBe(false);
    expect(sound.enabled).toBe(false);
    expect(fake.context.close).toHaveBeenCalledTimes(1);
  });

  it('makes rain quieter indoors and under an umbrella, while clear weather has no rain', () => {
    const outside = ambienceLevels(rainOutside);
    const umbrella = ambienceLevels({ ...rainOutside, umbrella: true });
    const inside = ambienceLevels({ ...rainOutside, outdoors: false });
    expect(umbrella.rain).toBeLessThan(outside.rain);
    expect(umbrella.rainCutoff).toBeLessThan(outside.rainCutoff);
    expect(inside.rain).toBeLessThan(umbrella.rain);
    expect(inside.room).toBeGreaterThan(0);
    expect(ambienceLevels({ ...rainOutside, raining: false }).rain).toBe(0);
  });

  it('routes supplied city and rain recordings without stacking both city variants', () => {
    const outside=recordingLevels(rainOutside),umbrella=recordingLevels({...rainOutside,cityVariant:2,umbrella:true}),inside=recordingLevels({...rainOutside,outdoors:false});
    expect(outside.city1).toBeGreaterThan(0);expect(outside.city2).toBe(0);
    expect(umbrella.city1).toBe(0);expect(umbrella.city2).toBeGreaterThan(0);
    expect(outside.rain).toBeGreaterThan(umbrella.rain);expect(umbrella.rain).toBeGreaterThan(inside.rain);
    expect(umbrella.rainCanopy).toBeGreaterThan(0);
    expect(recordingLevels({...rainOutside,muted:true})).toEqual({city1:0,city2:0,rain:0,rainCanopy:0,wind:0,stormWind:0});
  });

  it('uses one cause-specific body cue and honors reduced or disabled sensory effects', () => {
    expect(bodyCuePlan('cold', 1, 'full')).toEqual({ asset: 'shiver', gain: .30, cooldown: 8 });
    expect(bodyCuePlan('heat', 1, 'full')).toEqual({ asset: 'gasp', gain: .30, cooldown: 6 });
    expect(bodyCuePlan('tired', .5, 'reduced')).toEqual({ asset: 'gasp', gain: .0525, cooldown: 7.5 });
    expect(bodyCuePlan('heat', 1, 'off')).toBeNull();
    expect(bodyCuePlan('cold',1,'full',true)).toEqual({asset:'gasp',gain:.38,cooldown:3.6});
    expect(bodyCuePlan('tired',1,'reduced',true)?.gain).toBe(.095);
    expect(bodyCuePlan('tired',1,'off',true)).toBeNull();
    expect(bodyCuePlan(null, 1, 'full')).toBeNull();
  });

  it('makes the squall louder than a shower, including under an outdoor roof',()=>{
    const light={...rainOutside,rainIntensity:.25,gustStrength:.1},squall={...rainOutside,rainIntensity:1,gustStrength:.9};
    expect(recordingLevels(squall).rain).toBeGreaterThan(recordingLevels(light).rain*3);
    expect(ambienceLevels(squall).wind).toBeGreaterThan(ambienceLevels(light).wind*3);
    expect(recordingLevels({...squall,sheltered:true}).rain).toBeGreaterThan(recordingLevels({...squall,outdoors:false}).rain);
    expect(recordingLevels({...squall,forest:true}).city1).toBe(0);
  });

  it('composes selected material sounds for footsteps, umbrellas and payment', () => {
    expect(actionCuePlan('foot:cafe:1:wood')).toEqual([{ asset: 'footWood', gain: .24 }]);
    expect(actionCuePlan('foot:myeongdong:2:wet')).toEqual([{ asset: 'footWet', gain: .24 }]);
    expect(actionCuePlan('umbrella_open')).toEqual([
      { asset: 'umbrellaUnfold', gain: .60 },
      { asset: 'umbrellaSlide', delay: .16, gain: .48 },
      { asset: 'umbrellaLock', delay: 1.03, gain: .66 },
    ]);
    expect(actionCuePlan('retail_payment')?.map(cue => cue.asset)).toEqual(['barcodeScan','cardTap','paymentApproved']);
  });

  it('gives generic eat, drink, spoon, water and camel actions recorded contacts instead of synthetic tones',()=>{
    for(const kind of ['drink','eat','spoon_scoop','irrigate','dismount','sg_tidy'])expect(actionCuePlan(kind)?.length,kind).toBeGreaterThan(0);
    expect(actionCuePlan('dismount')?.map(cue=>cue.asset)).toEqual(['footSand','footSand']);
    expect(actionCuePlan('spoon_scoop')?.[0].asset).not.toBe('bungeoppangBite');
    // Gloves and generic dressing are fabric, not a zipper.
    expect(actionCuePlan('fabric_swipe')).toEqual([{asset:'clothPull',gain:.72}]);
    expect(actionCuePlan('glove_tugs')).toBeNull();expect(actionCuePlan('clothe')).toBeNull();
    expect(actionCuePlan('view')).toBeNull();
  });

  it('trims silent lead-ins and unrelated tails so contact lands on the event frame',()=>{
    expect(assetTrim.bookPlace?.offset).toBeGreaterThanOrEqual(1);
    expect(assetTrim.cardTap?.duration).toBeLessThan(.9);
    expect(assetTrim.barcodeScan?.duration).toBeLessThan(.54);
    // Cafe water: the stream shows for 2.0 s after the 0.05 s cue; pour and stop click end there.
    const [,pour,stop]=actionCuePlan('water_fill')!;
    expect(.05+(pour.delay??0)+(pour.duration??0)).toBeCloseTo(2.0,2);
    expect(.05+(stop.delay??0)+.5).toBeCloseTo(2.0,1);
  });

  it('evens out files measured 6–16 dB apart (BS.1770 momentary max, 2026-12-09)',()=>{
    // Rwanda/Russia tray and cup were ~10 dB under the Seoul cup; Egypt sand steps ~15 dB under other steps.
    for(const key of ['trayPick','trayPlace','warmCupPick'] as const)expect(assetTrim[key]?.level).toBeGreaterThan(2.5);
    expect(assetTrim.footSand?.level).toBeGreaterThanOrEqual(5);
    expect(assetTrim.footCamel?.level).toBeGreaterThanOrEqual(3);
    // Louder snow/wood/leaf variants come down so a walk does not pump.
    expect(assetTrim.ccSnow6?.level).toBeLessThan(1);expect(assetTrim.footStone?.level).toBeGreaterThan(1);
    // Sips and spoons stay softer than a crisp bite, but not buried under the music.
    // Cups and bottles have no straw in view: they use the cup sip (sip, then a softer swallow), not the straw slurp.
    expect(actionCuePlan('drink')).toEqual([{asset:'cupSip',gain:.65}]);expect(actionCuePlan('straw_sip')![0].asset).toBe('strawSip');
    expect(actionCuePlan('spoon_scoop')![0].gain).toBeGreaterThanOrEqual(.6);
    // The man's breath files are quieter than the woman's; the trims bring both to one level below the old peak.
    expect(bodyCueTrim.womanGasp).toBeLessThan(1);expect(bodyCueTrim.manGasp).toBeGreaterThan(bodyCueTrim.womanGasp*2);
  });

  it('starts trimmed cues at their offset',async()=>{
    const fake=fakeAudio();
    (fake.context as unknown as {decodeAudioData(data:ArrayBuffer):Promise<AudioBuffer>}).decodeAudioData=vi.fn(async()=>({duration:1.2,length:57600,numberOfChannels:1} as AudioBuffer));
    vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)})));
    const sound=new LifeSoundscape(fake.factory);sound.prepare('library');
    await vi.waitFor(()=>expect(sound.loadingStats.pending+sound.loadingStats.active).toBe(0));
    await sound.enable();sound.update({outdoors:false,raining:false,umbrella:false,muted:false});
    const before=fake.sources.length;sound.action('book_place');
    const played=fake.sources.slice(before).map(source=>source.start.mock.calls[0]).filter(Boolean);
    expect(played).toHaveLength(1);expect(played[0][1]).toBeCloseTo(assetTrim.bookPlace!.offset!);
    // The per-file level multiplies the cue gain (0.72 × level × 0.48 action scale).
    expect(fake.gains.at(-1)!.gain.value).toBeCloseTo(.72*assetTrim.bookPlace!.level!*.48);
    sound.dispose();
  });

  it('decodes only the current country effects and releases them on leaving the country',async()=>{
    const fake=fakeAudio();
    (fake.context as unknown as {decodeAudioData(data:ArrayBuffer):Promise<AudioBuffer>}).decodeAudioData=vi.fn(async()=>({duration:1,length:48000,numberOfChannels:1} as AudioBuffer));
    const fetchMock=vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}));vi.stubGlobal('fetch',fetchMock);
    const sound=new LifeSoundscape(fake.factory);sound.prepare('eg_giza');
    await vi.waitFor(()=>expect(sound.loadingStats.pending+sound.loadingStats.active).toBe(0));
    const urls=()=>fetchMock.mock.calls.map(call=>String((call as unknown[])[0]));
    expect(urls()).toContain('/audio/egypt/camel-hoof-v1.wav');
    expect(urls()).not.toContain('/audio/travel/sfx/book_open.mp3');
    const egypt=sound.loadingStats.actions;
    sound.setPlace('eg_cairo');expect(sound.loadingStats.actions).toBe(egypt);
    sound.setPlace('library');
    await vi.waitFor(()=>expect(sound.loadingStats.pending+sound.loadingStats.active).toBe(0));
    expect(urls()).toContain('/audio/travel/sfx/book_open.mp3');
    fetchMock.mockClear();sound.setPlace('eg_siwa');
    await vi.waitFor(()=>expect(sound.loadingStats.pending+sound.loadingStats.active).toBe(0));
    expect(urls()).toContain('/audio/egypt/camel-hoof-v1.wav');
    sound.dispose();
  });

  it('routes ambience and effects through separate player volume buses',async()=>{
    const fake=fakeAudio();const sound=new LifeSoundscape(fake.factory);await sound.enable();
    const [,ambience,effects]=fake.gains;
    sound.setMix({music:.5,ambience:.4,effects:.2});
    expect(ambience.gain.setTargetAtTime).toHaveBeenLastCalledWith(.4,2,.1);
    expect(effects.gain.setTargetAtTime).toHaveBeenLastCalledWith(.2,2,.1);
    sound.dispose();
  });

  it('separates camel hoof contacts from the player’s sand footsteps',()=>{
    expect(actionCuePlan('foot:camel:1:earth')).toEqual([{asset:'footCamel',gain:.24}]);
    expect(actionCuePlan('foot:eg_giza:1:earth')).toEqual([{asset:'footSand',gain:.24}]);
    expect(actionCuePlan('foot:eg_cairo:1:stone')).toEqual([{asset:'footStone',gain:.24}]);
  });

  it('repeats panting at zero stamina without another update and cancels queued breaths on mute',async()=>{
    const fake=fakeAudio();
    (fake.context as unknown as {decodeAudioData(data:ArrayBuffer):Promise<AudioBuffer>}).decodeAudioData=vi.fn(async()=>({duration:3.55} as AudioBuffer));
    vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)})));
    const sound=new LifeSoundscape(fake.factory);await sound.enable();await vi.waitFor(()=>expect(fake.sources).toHaveLength(9));
    vi.useFakeTimers();
    try{
      sound.update({...rainOutside,bodyCause:'tired',bodyIntensity:1,bodyExhausted:true});expect(fake.sources).toHaveLength(10);
      fake.context.currentTime=5.55;(fake.sources[9] as unknown as {onended():void}).onended();
      fake.context.currentTime=5.61;await vi.advanceTimersByTimeAsync(60);expect(fake.sources).toHaveLength(11);
      fake.context.currentTime=9.16;(fake.sources[10] as unknown as {onended():void}).onended();
      sound.update({...rainOutside,muted:true,bodyCause:'tired',bodyIntensity:1,bodyExhausted:true});
      fake.context.currentTime=20;await vi.advanceTimersByTimeAsync(10000);expect(fake.sources).toHaveLength(11);
    }finally{sound.dispose();vi.useRealTimers();}
  });

  it('decodes supplied recordings after opt-in and does not stack body cues', async () => {
    const fake = fakeAudio();
    (fake.context as unknown as { decodeAudioData(data: ArrayBuffer): Promise<AudioBuffer> }).decodeAudioData = vi.fn(async () => ({ duration: 4 } as AudioBuffer));
    const fetchMock = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
    vi.stubGlobal('fetch', fetchMock);
    const sound = new LifeSoundscape(fake.factory);
    await sound.enable();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(audioAssetCount));
    expect(fetchMock).toHaveBeenCalledWith('/audio/travel/body_gasp_woman_02.mp3',expect.objectContaining({signal:expect.any(AbortSignal)}));
    await vi.waitFor(() => expect(fake.sources).toHaveLength(9));
    const breath=vi.fn();sound.onBodyGasp=breath;
    sound.update({ ...rainOutside, cityVariant: 2, bodyCause: 'heat', bodyIntensity: 1, sensory: 'full' });
    expect(fake.sources).toHaveLength(10);
    sound.update({ ...rainOutside, cityVariant: 2, bodyCause: 'heat', bodyIntensity: 1, sensory: 'full' });
    expect(fake.sources).toHaveLength(10);
    expect(breath).toHaveBeenCalledTimes(1);
    sound.disable();
    expect(fake.sources[9].stop).toHaveBeenCalledTimes(1);
    expect(breath).toHaveBeenCalledTimes(1);
    sound.dispose();
  });
});

it('stops a pending thunder tail on mute so it cannot resume in a later clear scene',async()=>{
 const fake=fakeAudio(),sound=new LifeSoundscape(fake.factory);await sound.enable();
 sound.update({...rainOutside,thunder:true});const thunder=fake.sources.at(-1)!;
 sound.disable();expect(thunder.stop).toHaveBeenCalledTimes(1);
 sound.update({...rainOutside,raining:false,thunder:false});await sound.enable();
 expect(thunder.stop).toHaveBeenCalledTimes(1);sound.dispose();
});
