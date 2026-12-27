import type { GameSessionCheckpoint } from '../core/GameSession';
import type { Season, WeatherScenario } from '../shared/contracts';
import type { JourneyAction, JourneySnapshot, JourneyZone } from './contracts';

const DEFAULT_KEY_PREFIX = 'seoul-climate-explorer:journey:v1';
const ZONES: readonly JourneyZone[] = ['cityhall', 'myeongdong', 'namsan', 'cafe'];
const ACTIONS: readonly JourneyAction[] = [
  'weather-board',
  'myeongdong-sign',
  'cafe-rest',
  'cafe-weather',
  'namsan-shade',
  'pavilion-rest',
  'tower-visit',
  'tower-photo',
];

export interface JourneyCheckpoint {
  schemaVersion: 1;
  scenarioId: string;
  season: Season;
  tripId: string;
  zone: JourneyZone;
  facts: JourneyAction[];
  journal: JourneySnapshot['journal'];
  simulation: GameSessionCheckpoint;
  updatedAt: string;
}

export interface CheckpointResult {
  persistent: boolean;
  error?: string;
}

export interface ProgressStoreOptions {
  storage?: Storage | null;
  keyPrefix?: string;
}

function resolveLocalStorage(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

function validCheckpoint(value: unknown, scenario: WeatherScenario): value is JourneyCheckpoint {
  if (!value || typeof value !== 'object') return false;
  const checkpoint = value as Partial<JourneyCheckpoint>;
  return checkpoint.schemaVersion === 1
    && checkpoint.scenarioId === scenario.id
    && checkpoint.season === scenario.season
    && typeof checkpoint.tripId === 'string'
    && checkpoint.tripId.length > 0
    && ZONES.includes(checkpoint.zone as JourneyZone)
    && Array.isArray(checkpoint.facts)
    && checkpoint.facts.every((fact) => ACTIONS.includes(fact))
    && new Set(checkpoint.facts).size === checkpoint.facts.length
    && Array.isArray(checkpoint.journal)
    && checkpoint.journal.every((entry) => entry
      && typeof entry.id === 'string'
      && typeof entry.label === 'string'
      && typeof entry.time === 'string'
      && typeof entry.detail === 'string')
    && Boolean(checkpoint.simulation)
    && checkpoint.simulation?.schemaVersion === 1
    && checkpoint.simulation.scenarioId === scenario.id
    && checkpoint.simulation.season === scenario.season
    && typeof checkpoint.updatedAt === 'string';
}

export class JourneyProgressStore {
  private readonly storage: Storage | null;
  private readonly keyPrefix: string;

  constructor(options: ProgressStoreOptions = {}) {
    this.storage = options.storage === undefined ? resolveLocalStorage() : options.storage;
    this.keyPrefix = options.keyPrefix ?? DEFAULT_KEY_PREFIX;
  }

  load(scenario: WeatherScenario): JourneyCheckpoint | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(this.keyFor(scenario));
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return validCheckpoint(parsed, scenario) ? parsed : null;
    } catch {
      return null;
    }
  }

  save(checkpoint: JourneyCheckpoint): CheckpointResult {
    if (!this.storage) {
      return { persistent: false, error: '이 브라우저에서는 진행 저장을 사용할 수 없어요.' };
    }
    try {
      this.storage.setItem(this.keyFor(checkpoint), JSON.stringify(checkpoint));
      return { persistent: true };
    } catch (error) {
      const detail = error instanceof Error && error.message ? `: ${error.message}` : '';
      return { persistent: false, error: `진행을 이 기기에 저장하지 못했어요${detail}` };
    }
  }

  clear(scenario: Pick<WeatherScenario, 'id' | 'season'>): void {
    if (!this.storage) return;
    try {
      this.storage.removeItem(this.keyFor(scenario));
    } catch {
      // A blocked local store behaves like unavailable persistence.
    }
  }

  private keyFor(
    scenario: Pick<WeatherScenario, 'id' | 'season'> | Pick<JourneyCheckpoint, 'scenarioId' | 'season'>,
  ): string {
    const scenarioId = 'scenarioId' in scenario ? scenario.scenarioId : scenario.id;
    return `${this.keyPrefix}:${encodeURIComponent(scenarioId)}:${scenario.season}`;
  }
}
