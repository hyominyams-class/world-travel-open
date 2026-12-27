import { describe, expect, it } from 'vitest';
import type { WeatherScenario } from '../src/shared/contracts';
import { sampleScenario, validateScenario } from '../src/data/weather';

const scenario: WeatherScenario = { schemaVersion: 1, id: 'test', regionId: 'seoul', season: 'summer', title: 'test', description: 'test', timeZone: 'Asia/Seoul', playbackDurationSeconds: 60, sourceStartEpochSeconds: 0, sourceEndEpochSeconds: 3600, source: { provider: 'test', url: 'https://example.test', dataset: 'test', retrievedAt: '2026-01-01T00:00:00Z', attribution: 'test' }, samples: [
  { sourceEpochSeconds: 0, temperatureC: 10, relativeHumidityPct: 50, precipitationMm: 2, snowfallCm: 0, windSpeedMps: 2, windDirectionDeg: 350, cloudCoverPct: 10, shortwaveWm2: 100 },
  { sourceEpochSeconds: 3600, temperatureC: 20, relativeHumidityPct: 70, precipitationMm: 7, snowfallCm: 1, windSpeedMps: 4, windDirectionDeg: 10, cloudCoverPct: 90, shortwaveWm2: 300 },
] };
describe('weather scenarios', () => {
  it('holds interval totals while interpolating continuous values and taking the shortest wind arc', () => {
    const sampled = sampleScenario(scenario, 30);
    expect(sampled.temperatureC).toBe(15); expect(sampled.precipitationMm).toBe(7); expect(sampled.shortwaveWm2).toBe(300); expect(sampled.windDirectionDeg).toBe(0);
  });
  it('clamps end time to the final frame', () => expect(sampleScenario(scenario, 100)).toEqual(scenario.samples[1]));
  it('uses the first frame at the initial endpoint and the right frame at an interval endpoint', () => {
    expect(sampleScenario(scenario, 0).precipitationMm).toBe(2);
    expect(sampleScenario(scenario, 60).precipitationMm).toBe(7);
  });
  it('rejects non-monotonic source frames', () => expect(() => validateScenario({ ...scenario, samples: [scenario.samples[1], scenario.samples[0]] })).toThrow(/chronological/));
  it('rejects out-of-range samples and incomplete source provenance', () => {
    expect(() => validateScenario({ ...scenario, samples: [{ ...scenario.samples[0], cloudCoverPct: 101 }, scenario.samples[1]] })).toThrow(/physical range/);
    expect(() => validateScenario({ ...scenario, source: { provider: 'test', url: 'https://example.test', dataset: 'test' } })).toThrow(/source/);
  });
});
