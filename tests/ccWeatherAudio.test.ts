import {it,expect} from 'vitest';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {ccStepAssets,footstepVariants} from '../src/life/ccWeatherAudio';
import {recordingLevels} from '../src/life/LifeSoundscape';
it('ships only the verified CC0 and CC BY selections with hashes and credit notice',()=>{
 const ledger=JSON.parse(readFileSync('data/sources/cc-weather-audio-v1.json','utf8'));
 expect(ledger.sources).toHaveLength(5);expect(ledger.assets).toHaveLength(17);
 for(const source of ledger.sources){expect(['CC0-1.0','CC-BY-3.0']).toContain(source.license);expect(source.url).toMatch(/^https:/);expect(source.licenseUrl).toMatch(/^https:/);}
 for(const asset of ledger.assets){expect(createHash('sha256').update(readFileSync(asset.runtime)).digest('hex')).toBe(asset.runtimeSha256);expect(asset.durationSeconds).toBeGreaterThan(.1);}
 for(const url of Object.values(ccStepAssets))expect(existsSync('public'+url)).toBe(true);
 expect(footstepVariants.footSnow).toHaveLength(6);
 const credit=readFileSync('public/audio/cc-weather-v1/ATTRIBUTION.md','utf8');expect(credit).toContain('Jonathan Shaw');expect(credit).toContain('AntumDeluge');expect(credit).toContain('creativecommons.org/licenses/by/3.0/');
});
it('keeps storm recordings out of calm or muted weather and attenuates shelter',()=>{
 const s={outdoors:true,raining:false,umbrella:false,muted:false,windCharacter:'arctic' as const,gustStrength:.8,windStrength:.8,windExposure:1};
 expect(recordingLevels(s).stormWind).toBeGreaterThan(0);
 expect(recordingLevels({...s,gustStrength:0}).stormWind).toBe(0);
 expect(recordingLevels({...s,outdoors:false}).stormWind).toBe(0);
 expect(recordingLevels({...s,windExposure:.03}).stormWind).toBeLessThan(recordingLevels(s).stormWind*.04);
 expect(Object.values(recordingLevels({...s,muted:true})).every(v=>v===0)).toBe(true);
});
