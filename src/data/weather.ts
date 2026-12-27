import type { Season, WeatherSample, WeatherScenario } from '../shared/contracts';

const seasons: readonly Season[] = ['summer', 'winter', 'spring', 'autumn'];
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Reject malformed downloaded content before it reaches simulation or rendering. */
export function validateScenario(value: unknown): WeatherScenario {
  if (typeof value !== 'object' || value === null) throw new Error('Weather scenario must be an object.');
  const scenario = value as Partial<WeatherScenario>;
  if (scenario.schemaVersion !== 1 || typeof scenario.id !== 'string' || typeof scenario.regionId !== 'string') throw new Error('Weather scenario identity is invalid.');
  if (!seasons.includes(scenario.season as Season) || typeof scenario.title !== 'string' || typeof scenario.description !== 'string' || typeof scenario.timeZone !== 'string') throw new Error('Weather scenario metadata is invalid.');
  if (!finite(scenario.playbackDurationSeconds) || scenario.playbackDurationSeconds <= 0) throw new Error('Weather scenario playback duration is invalid.');
  if (!finite(scenario.sourceStartEpochSeconds) || !finite(scenario.sourceEndEpochSeconds) || scenario.sourceEndEpochSeconds <= scenario.sourceStartEpochSeconds) throw new Error('Weather scenario time range is invalid.');
  if (!scenario.source || typeof scenario.source.provider !== 'string' || typeof scenario.source.url !== 'string' || typeof scenario.source.dataset !== 'string' || typeof scenario.source.retrievedAt !== 'string' || typeof scenario.source.attribution !== 'string') throw new Error('Weather scenario source is invalid.');
  if (!Array.isArray(scenario.samples) || scenario.samples.length < 2) throw new Error('Weather scenario needs at least two samples.');
  let previous = -Infinity;
  for (const sample of scenario.samples) {
    if (!sample || ![sample.sourceEpochSeconds, sample.temperatureC, sample.relativeHumidityPct, sample.precipitationMm, sample.snowfallCm, sample.windSpeedMps, sample.windDirectionDeg, sample.cloudCoverPct, sample.shortwaveWm2].every(finite)) throw new Error('Weather scenario has a non-finite sample value.');
    if (sample.sourceEpochSeconds <= previous) throw new Error('Weather samples must be strictly chronological.');
    if (sample.relativeHumidityPct < 0 || sample.relativeHumidityPct > 100 || sample.cloudCoverPct < 0 || sample.cloudCoverPct > 100 || sample.precipitationMm < 0 || sample.snowfallCm < 0 || sample.windSpeedMps < 0 || sample.shortwaveWm2 < 0 || sample.windDirectionDeg < 0 || sample.windDirectionDeg >= 360) throw new Error('Weather sample is outside its physical range.');
    previous = sample.sourceEpochSeconds;
  }
  if (scenario.samples[0].sourceEpochSeconds !== scenario.sourceStartEpochSeconds || scenario.samples.at(-1)?.sourceEpochSeconds !== scenario.sourceEndEpochSeconds) throw new Error('Weather scenario bounds must match first and last sample.');
  return scenario as WeatherScenario;
}

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const windLerp = (a: number, b: number, p: number) => ((a + ((((b - a) % 360) + 540) % 360 - 180) * p) + 360) % 360;

/** Maps active gameplay seconds onto the frozen source interval. At and past the end, holds the final valid frame. */
export function sampleScenario(scenario: WeatherScenario, activeSeconds: number): WeatherSample {
  validateScenario(scenario);
  const elapsed = Math.min(Math.max(0, activeSeconds), scenario.playbackDurationSeconds);
  const epoch = scenario.sourceStartEpochSeconds + (scenario.sourceEndEpochSeconds - scenario.sourceStartEpochSeconds) * (elapsed / scenario.playbackDurationSeconds);
  const samples = scenario.samples;
  if (epoch <= samples[0].sourceEpochSeconds) return { ...samples[0] };
  if (epoch >= samples.at(-1)!.sourceEpochSeconds) return { ...samples.at(-1)! };
  let leftIndex = 0;
  while (leftIndex + 1 < samples.length && samples[leftIndex + 1].sourceEpochSeconds < epoch) leftIndex++;
  const left = samples[leftIndex], right = samples[leftIndex + 1];
  const p = (epoch - left.sourceEpochSeconds) / (right.sourceEpochSeconds - left.sourceEpochSeconds);
  // Precipitation, snowfall, and shortwave values are hourly preceding-interval quantities in ERA5.
  // For (left timestamp, right timestamp] they belong to the right timestamp, so the event is
  // never delayed by an hour. They are held, never linearly blended or accumulated per frame.
  return {
    sourceEpochSeconds: Math.round(epoch),
    temperatureC: lerp(left.temperatureC, right.temperatureC, p),
    relativeHumidityPct: lerp(left.relativeHumidityPct, right.relativeHumidityPct, p),
    precipitationMm: right.precipitationMm,
    snowfallCm: right.snowfallCm,
    windSpeedMps: lerp(left.windSpeedMps, right.windSpeedMps, p),
    windDirectionDeg: windLerp(left.windDirectionDeg, right.windDirectionDeg, p),
    cloudCoverPct: lerp(left.cloudCoverPct, right.cloudCoverPct, p),
    shortwaveWm2: right.shortwaveWm2,
  };
}

export async function loadScenario(season: Season): Promise<WeatherScenario> {
  const response = await fetch(`/data/seoul-${season}.json`);
  if (!response.ok) throw new Error(`Could not load ${season} weather scenario (${response.status}).`);
  return validateScenario(await response.json());
}
