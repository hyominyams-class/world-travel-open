import { sampleScenario } from '../data/weather';
import type {
  Clothing,
  Exposure,
  PlayerCondition,
  QuestProgress,
  SessionSnapshot,
  WeatherSample,
  WeatherScenario,
} from '../shared/contracts';

const FIXED_STEP_SECONDS = 0.1;
const MAX_FRAME_SECONDS = 0.25;
const MAX_WATER_USES = 3;

const ENTRY_THRESHOLDS = [35, 60, 85] as const;
const EXIT_THRESHOLDS = [30, 55, 78] as const;
const RECOVERY_HOLD_SECONDS = 5;
const EXHAUSTION_HOLD_SECONDS = 8;

type BurdenName = 'heat' | 'cold' | 'dehydration' | 'wetness' | 'fatigue';
type BurdenLevel = 0 | 1 | 2 | 3;

interface BurdenTracker {
  level: BurdenLevel;
  recoverySeconds: number;
  severeSeconds: number;
}

export interface GameSessionCheckpoint {
  schemaVersion: 1;
  scenarioId: string;
  season: WeatherScenario['season'];
  activeTicks: number;
  pauseReasons: string[];
  condition: PlayerCondition;
  equipment: { umbrella: boolean; clothing: Clothing; water: number };
  quest: QuestProgress;
  trackers: Record<BurdenName, BurdenTracker>;
  status: string;
  notice: string | null;
}

const BURDEN_NAMES: BurdenName[] = ['heat', 'cold', 'dehydration', 'wetness', 'fatigue'];

export const DEFAULT_EXPOSURE: Readonly<Exposure> = Object.freeze({
  rainBlock: 0,
  windBlock: 0,
  shade: 0,
  indoors: false,
  resting: false,
  moving: false,
  distanceMetres: 0,
  surface: 'stone',
});

function clamp(value: number, minimum = 0, maximum = 100): number {
  return Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function cloneWeather(weather: WeatherSample): WeatherSample {
  return { ...weather };
}

function burdenLevel(value: number): BurdenLevel {
  if (value >= ENTRY_THRESHOLDS[2]) return 3;
  if (value >= ENTRY_THRESHOLDS[1]) return 2;
  if (value >= ENTRY_THRESHOLDS[0]) return 1;
  return 0;
}

function makeTracker(): BurdenTracker {
  return { level: 0, recoverySeconds: 0, severeSeconds: 0 };
}

function sanitizeExposure(exposure: Exposure): Exposure {
  return {
    rainBlock: clamp01(exposure.rainBlock),
    windBlock: clamp01(exposure.windBlock),
    shade: clamp01(exposure.shade),
    indoors: Boolean(exposure.indoors),
    resting: Boolean(exposure.resting),
    moving: Boolean(exposure.moving),
    distanceMetres: Math.max(0, Number.isFinite(exposure.distanceMetres) ? exposure.distanceMetres : 0),
    surface: exposure.surface,
  };
}

/**
 * Deterministic game rules for one trip. Rendering and collision stay outside this class.
 * Every call may be frame-sized; weather and condition rules advance at a fixed 10 Hz.
 */
export class GameSession {
  private readonly scenario: WeatherScenario;
  private readonly pauseReasons = new Set<string>(['intro']);
  private readonly condition: PlayerCondition = {
    heat: 0,
    cold: 0,
    hydration: 100,
    wetness: 0,
    fatigue: 0,
  };
  private readonly equipment = {
    umbrella: false,
    clothing: 'light' as Clothing,
    water: MAX_WATER_USES,
  };
  private readonly quest: QuestProgress = {
    boardRead: false,
    towerVisited: false,
    photoTaken: false,
  };
  private readonly trackers: Record<BurdenName, BurdenTracker> = {
    heat: makeTracker(),
    cold: makeTracker(),
    dehydration: makeTracker(),
    wetness: makeTracker(),
    fatigue: makeTracker(),
  };

  private accumulatorSeconds = 0;
  private activeTicks = 0;
  private pendingDistanceMetres = 0;
  private latestExposure: Exposure = { ...DEFAULT_EXPOSURE };
  private weather: WeatherSample;
  private status = '상태가 좋아요';
  private notice: string | null = '기상 전광판을 찾아요';

  constructor(scenario: WeatherScenario, checkpoint?: GameSessionCheckpoint) {
    if (!scenario.samples.length) {
      throw new Error('날씨 시나리오에 시간별 자료가 없어요.');
    }
    this.scenario = scenario;
    this.weather = cloneWeather(sampleScenario(scenario, 0));
    if (checkpoint) this.restoreCheckpoint(checkpoint);
  }

  getSnapshot(): SessionSnapshot {
    return {
      season: this.scenario.season,
      activeSeconds: this.activeTicks * FIXED_STEP_SECONDS,
      paused: this.pauseReasons.size > 0,
      pauseReasons: [...this.pauseReasons],
      weather: cloneWeather(this.weather),
      condition: { ...this.condition },
      equipment: { ...this.equipment },
      quest: { ...this.quest },
      movementMultiplier: this.getMovementMultiplier(),
      status: this.status,
      notice: this.notice,
      complete: this.quest.boardRead && this.quest.towerVisited && this.quest.photoTaken,
    };
  }

  createCheckpoint(): GameSessionCheckpoint {
    return {
      schemaVersion: 1,
      scenarioId: this.scenario.id,
      season: this.scenario.season,
      activeTicks: this.activeTicks,
      pauseReasons: [...this.pauseReasons],
      condition: { ...this.condition },
      equipment: { ...this.equipment },
      quest: { ...this.quest },
      trackers: Object.fromEntries(
        BURDEN_NAMES.map((name) => [name, { ...this.trackers[name] }]),
      ) as Record<BurdenName, BurdenTracker>,
      status: this.status,
      notice: this.notice,
    };
  }

  advance(dtSeconds: number, exposure: Exposure = DEFAULT_EXPOSURE): SessionSnapshot {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0 || this.pauseReasons.size > 0) {
      return this.getSnapshot();
    }

    const acceptedSeconds = Math.min(dtSeconds, MAX_FRAME_SECONDS);
    const sanitizedExposure = sanitizeExposure(exposure);
    const acceptedRatio = Math.min(1, acceptedSeconds / dtSeconds);
    this.pendingDistanceMetres += sanitizedExposure.distanceMetres * acceptedRatio;
    this.latestExposure = sanitizedExposure;
    this.accumulatorSeconds += acceptedSeconds;

    while (this.accumulatorSeconds >= FIXED_STEP_SECONDS - 1e-9) {
      const tickExposure = {
        ...this.latestExposure,
        distanceMetres: this.pendingDistanceMetres,
      };
      this.pendingDistanceMetres = 0;
      this.accumulatorSeconds -= FIXED_STEP_SECONDS;
      if (Math.abs(this.accumulatorSeconds) < 1e-9) this.accumulatorSeconds = 0;
      this.tick(tickExposure);
    }

    return this.getSnapshot();
  }

  setPaused(reason: string, paused: boolean): SessionSnapshot {
    const normalizedReason = reason.trim();
    if (!normalizedReason) {
      throw new Error('일시정지 이유가 필요해요.');
    }

    if (paused) {
      this.pauseReasons.add(normalizedReason);
    } else {
      this.pauseReasons.delete(normalizedReason);
    }

    return this.getSnapshot();
  }

  readBoard(): SessionSnapshot {
    const firstRead = !this.quest.boardRead;
    this.quest.boardRead = true;
    this.pauseReasons.delete('intro');

    if (firstRead) {
      this.notice = this.quest.photoTaken
        ? '탐험을 마쳤어요'
        : this.quest.towerVisited
          ? '남산타워를 사진에 담아요'
          : '남산타워로 가요';
    }
    return this.getSnapshot();
  }

  visitTower(): SessionSnapshot {
    if (!this.quest.towerVisited) {
      this.quest.towerVisited = true;
      this.notice = this.quest.boardRead ? '남산타워를 사진에 담아요' : '기상 전광판을 찾아요';
    }
    return this.getSnapshot();
  }

  completePhoto(): SessionSnapshot {
    if (!this.quest.towerVisited) {
      this.notice = '남산타워에 먼저 도착해요';
      return this.getSnapshot();
    }

    if (!this.quest.photoTaken) {
      this.quest.photoTaken = true;
      this.notice = this.quest.boardRead ? '탐험을 마쳤어요' : '기상 전광판을 찾아요';
    }
    return this.getSnapshot();
  }

  drink(): SessionSnapshot {
    if (this.equipment.water <= 0) {
      this.notice = '쉼터에서 물을 채워요';
      return this.getSnapshot();
    }

    this.equipment.water -= 1;
    this.condition.hydration = clamp(this.condition.hydration + 30);
    this.notice = '물을 마셨어요';
    this.refreshBurdenStatus(0);
    return this.getSnapshot();
  }

  refillWater(): SessionSnapshot {
    this.equipment.water = MAX_WATER_USES;
    this.notice = '물병을 채웠어요';
    return this.getSnapshot();
  }

  setClothing(clothing: Clothing): SessionSnapshot {
    this.equipment.clothing = clothing;
    this.notice = clothing === 'light'
      ? '가벼운 옷을 입었어요'
      : clothing === 'warm'
        ? '따뜻한 겉옷을 입었어요'
        : '방수 겉옷을 입었어요';
    return this.getSnapshot();
  }

  toggleUmbrella(): SessionSnapshot {
    this.equipment.umbrella = !this.equipment.umbrella;
    this.notice = this.equipment.umbrella ? '우산을 펼쳤어요' : '우산을 접었어요';
    return this.getSnapshot();
  }

  dryClothes(): SessionSnapshot {
    this.condition.wetness = Math.min(this.condition.wetness, 5);
    this.notice = '마른 옷으로 갈아입었어요';
    this.refreshBurdenStatus(0);
    return this.getSnapshot();
  }

  private tick(exposure: Exposure): void {
    this.activeTicks += 1;
    const activeSeconds = this.activeTicks * FIXED_STEP_SECONDS;
    this.weather = cloneWeather(sampleScenario(this.scenario, activeSeconds));

    const sunlightExposure = (1 - exposure.shade) * (exposure.indoors ? 0.08 : 1);
    const umbrellaSunFactor = this.equipment.umbrella ? 0.65 : 1;
    const effectiveSun = clamp01(this.weather.shortwaveWm2 / 800) * sunlightExposure * umbrellaSunFactor;
    const effectiveWind = clamp01(this.weather.windSpeedMps / 12)
      * (1 - exposure.windBlock)
      * (exposure.indoors ? 0.08 : 1);
    const precipitation = clamp01((this.weather.precipitationMm + this.weather.snowfallCm * 2) / 5);
    const umbrellaRainFactor = this.equipment.umbrella ? 0.22 + effectiveWind * 0.28 : 1;
    const clothingRainFactor = this.equipment.clothing === 'waterproof' ? 0.3 : 1;
    const effectiveRain = precipitation
      * (1 - exposure.rainBlock)
      * (exposure.indoors ? 0.03 : 1)
      * umbrellaRainFactor
      * clothingRainFactor;

    const temperatureHeat = clamp01((this.weather.temperatureC - 24) / 10);
    const humidityHeat = clamp01((this.weather.relativeHumidityPct - 55) / 40);
    const clothingHeat = this.equipment.clothing === 'warm' ? 0.32 : this.equipment.clothing === 'waterproof' ? 0.14 : 0;
    const heatPressure = temperatureHeat * 0.42 + effectiveSun * 0.34 + humidityHeat * 0.12 + clothingHeat;
    const heatRecovery = clamp01((25 - this.weather.temperatureC) / 12) * 0.28
      + exposure.shade * 0.1
      + (exposure.resting ? 0.28 : 0)
      + (exposure.indoors ? 0.2 : 0);

    const temperatureCold = clamp01((15 - this.weather.temperatureC) / 20);
    const wetCold = this.condition.wetness / 100;
    const insulationFactor = this.equipment.clothing === 'warm' ? 0.38 : this.equipment.clothing === 'waterproof' ? 0.76 : 1;
    const coldPressure = (temperatureCold * 0.54 + effectiveWind * 0.2 + wetCold * 0.24) * insulationFactor;
    const coldRecovery = clamp01((this.weather.temperatureC - 14) / 12) * 0.24
      + (exposure.indoors ? 0.3 : 0)
      + (exposure.resting ? 0.08 : 0);

    this.condition.heat = clamp(this.condition.heat + (heatPressure - heatRecovery) * FIXED_STEP_SECONDS);
    this.condition.cold = clamp(this.condition.cold + (coldPressure - coldRecovery) * FIXED_STEP_SECONDS);

    const drying = effectiveRain > 0.01
      ? 0
      : (exposure.indoors ? 0.22 : 0.04) + (exposure.resting ? 0.08 : 0);
    this.condition.wetness = clamp(this.condition.wetness + (effectiveRain * 0.82 - drying) * FIXED_STEP_SECONDS);

    const hydrationDrain = 0.012
      + heatPressure * 0.06
      + (exposure.moving ? 0.024 : 0);
    this.condition.hydration = clamp(this.condition.hydration - hydrationDrain * FIXED_STEP_SECONDS);

    const conditionBurden = Math.max(this.condition.heat, this.condition.cold, 100 - this.condition.hydration) / 100;
    const fatigueGain = exposure.distanceMetres * 0.045
      + (exposure.moving ? 0.025 * FIXED_STEP_SECONDS : 0)
      + conditionBurden * 0.055 * FIXED_STEP_SECONDS;
    const fatigueRecovery = exposure.resting
      ? (exposure.indoors ? 0.72 : 0.55) * FIXED_STEP_SECONDS
      : 0;
    this.condition.fatigue = clamp(this.condition.fatigue + fatigueGain - fatigueRecovery);

    this.refreshBurdenStatus(FIXED_STEP_SECONDS);
  }

  private restoreCheckpoint(checkpoint: GameSessionCheckpoint): void {
    if (
      checkpoint.schemaVersion !== 1
      || checkpoint.scenarioId !== this.scenario.id
      || checkpoint.season !== this.scenario.season
      || !Number.isSafeInteger(checkpoint.activeTicks)
      || checkpoint.activeTicks < 0
    ) {
      throw new Error('이 탐험과 맞지 않는 저장 상태예요.');
    }

    if (
      !checkpoint.condition
      || !checkpoint.equipment
      || !checkpoint.quest
      || !checkpoint.trackers
    ) {
      throw new Error('저장 상태가 올바르지 않아요.');
    }

    const conditionValues = Object.values(checkpoint.condition);
    const equipmentValid = typeof checkpoint.equipment.umbrella === 'boolean'
      && ['light', 'warm', 'waterproof'].includes(checkpoint.equipment.clothing)
      && Number.isInteger(checkpoint.equipment.water)
      && checkpoint.equipment.water >= 0
      && checkpoint.equipment.water <= MAX_WATER_USES;
    const questValid = Object.values(checkpoint.quest).every((value) => typeof value === 'boolean');
    const reasonsValid = Array.isArray(checkpoint.pauseReasons)
      && checkpoint.pauseReasons.every((reason) => typeof reason === 'string' && reason.trim().length > 0);
    const trackersValid = BURDEN_NAMES.every((name) => {
      const tracker = checkpoint.trackers?.[name];
      return tracker
        && Number.isInteger(tracker.level)
        && tracker.level >= 0
        && tracker.level <= 3
        && Number.isFinite(tracker.recoverySeconds)
        && tracker.recoverySeconds >= 0
        && Number.isFinite(tracker.severeSeconds)
        && tracker.severeSeconds >= 0;
    });

    if (
      conditionValues.length !== 5
      || conditionValues.some((value) => !Number.isFinite(value) || value < 0 || value > 100)
      || !equipmentValid
      || !questValid
      || !reasonsValid
      || !trackersValid
      || typeof checkpoint.status !== 'string'
      || (checkpoint.notice !== null && typeof checkpoint.notice !== 'string')
    ) {
      throw new Error('저장 상태가 올바르지 않아요.');
    }

    this.activeTicks = checkpoint.activeTicks;
    Object.assign(this.condition, checkpoint.condition);
    Object.assign(this.equipment, checkpoint.equipment);
    Object.assign(this.quest, checkpoint.quest);
    this.pauseReasons.clear();
    for (const reason of checkpoint.pauseReasons) this.pauseReasons.add(reason);
    if (this.quest.boardRead) this.pauseReasons.delete('intro');
    else this.pauseReasons.add('intro');
    for (const name of BURDEN_NAMES) Object.assign(this.trackers[name], checkpoint.trackers[name]);
    this.status = checkpoint.status;
    this.notice = checkpoint.notice;
    this.weather = cloneWeather(sampleScenario(this.scenario, this.activeTicks * FIXED_STEP_SECONDS));
  }

  private refreshBurdenStatus(dtSeconds: number): void {
    const values: Record<BurdenName, number> = {
      heat: this.condition.heat,
      cold: this.condition.cold,
      dehydration: 100 - this.condition.hydration,
      wetness: this.condition.wetness,
      fatigue: this.condition.fatigue,
    };

    for (const name of BURDEN_NAMES) {
      const tracker = this.trackers[name];
      let desired = burdenLevel(values[name]);

      if (name === 'fatigue') {
        tracker.severeSeconds = values[name] >= ENTRY_THRESHOLDS[2]
          ? tracker.severeSeconds + dtSeconds
          : 0;
        if (desired === 3 && tracker.severeSeconds < EXHAUSTION_HOLD_SECONDS) {
          desired = 2;
        }
      }

      if (desired > tracker.level) {
        tracker.level = desired;
        tracker.recoverySeconds = 0;
        continue;
      }

      if (desired < tracker.level && values[name] < EXIT_THRESHOLDS[tracker.level - 1]) {
        tracker.recoverySeconds += dtSeconds;
        if (tracker.recoverySeconds + Number.EPSILON >= RECOVERY_HOLD_SECONDS) {
          tracker.level = desired;
          tracker.recoverySeconds = 0;
        }
      } else {
        tracker.recoverySeconds = 0;
      }
    }

    const previousStatus = this.status;
    const dominant = BURDEN_NAMES.reduce<BurdenName | null>((selected, name) => {
      if (!selected) return this.trackers[name].level > 0 ? name : null;
      return this.trackers[name].level > this.trackers[selected].level ? name : selected;
    }, null);

    this.status = dominant ? this.statusFor(dominant, this.trackers[dominant].level) : '상태가 좋아요';
    if (this.status !== previousStatus && this.status !== '상태가 좋아요') {
      this.notice = this.status;
    }
  }

  private statusFor(name: BurdenName, level: BurdenLevel): string {
    if (name === 'heat') return level === 1 ? '몸이 더워요' : level === 2 ? '그늘에서 쉬어 가요' : '가까운 쉼터에서 쉬어요';
    if (name === 'cold') return level === 1 ? '몸이 추워요' : level === 2 ? '겉옷을 입고 바람을 피해요' : '가까운 쉼터에서 쉬어요';
    if (name === 'dehydration') return level === 1 ? '목이 말라요' : '물을 마셔요';
    if (name === 'wetness') return level === 1 ? '옷이 젖었어요' : '젖은 옷을 갈아입어요';
    return level === 1 ? '잠깐 쉬어 가요' : level === 2 ? '많이 지쳤어요' : '가까운 쉼터에서 쉬어요';
  }

  private getMovementMultiplier(): number {
    const fatigueLevel = this.trackers.fatigue.level;
    if (fatigueLevel < 2) return 1;
    if (fatigueLevel === 2) return 0.85;
    return 0.7;
  }
}
