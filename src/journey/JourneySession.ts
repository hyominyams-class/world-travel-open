import { GameSession } from '../core/GameSession';
import { saveTrip as saveTripToDefaultStore } from '../core/SaveStore';
import type { SaveResult } from '../core/SaveStore';
import type { TripRecord, WeatherScenario } from '../shared/contracts';
import type {
  EquipmentAction,
  JourneyAction,
  JourneySessionContract,
  JourneySnapshot,
  JourneyZone,
  QuestStep,
} from './contracts';
import { JourneyProgressStore } from './ProgressStore';
import type { JourneyCheckpoint } from './ProgressStore';

const REQUIRED_STEPS: readonly Omit<QuestStep, 'complete'>[] = [
  { id: 'weather-board', label: '시청 앞 기상 전광판에서 날씨를 확인해요', zone: 'cityhall' },
  { id: 'myeongdong-sign', label: '명동 길 표지를 살펴봐요', zone: 'myeongdong' },
  { id: 'cafe-weather', label: '카페 안팎의 날씨 차이를 살펴봐요', zone: 'cafe' },
  { id: 'namsan-shade', label: '남산 숲 둘러보기', zone: 'namsan' },
  { id: 'tower-visit', label: '남산타워에 도착해요', zone: 'namsan' },
  { id: 'tower-photo', label: '남산타워를 사진에 담아요', zone: 'namsan' },
];

const ACTION_ORDER: readonly JourneyAction[] = [
  'weather-board',
  'myeongdong-sign',
  'cafe-rest',
  'cafe-weather',
  'namsan-shade',
  'pavilion-rest',
  'tower-visit',
  'tower-photo',
];

const ACTION_ZONES: Record<JourneyAction, JourneyZone> = {
  'weather-board': 'cityhall',
  'myeongdong-sign': 'myeongdong',
  'cafe-rest': 'cafe',
  'cafe-weather': 'cafe',
  'namsan-shade': 'namsan',
  'pavilion-rest': 'namsan',
  'tower-visit': 'namsan',
  'tower-photo': 'namsan',
};

const ZONE_LABELS: Record<JourneyZone, string> = {
  cityhall: '시청 앞',
  myeongdong: '명동',
  namsan: '남산',
  cafe: '카페',
};

interface TripWriter {
  saveTrip(record: TripRecord): Promise<SaveResult>;
}

export interface JourneySessionOptions {
  saveStore?: TripWriter;
  progressStore?: JourneyProgressStore | null;
  now?: () => Date;
  idFactory?: () => string;
}

function createTripId(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') return `journey-${globalThis.crypto.randomUUID()}`;
  } catch {
    // The timestamp/random fallback still gives this local trip a stable identifier.
  }
  return `journey-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function gameTime(activeSeconds: number): string {
  const wholeSeconds = Math.max(0, Math.floor(activeSeconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const seconds = wholeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export class JourneySession implements JourneySessionContract {
  private readonly scenario: WeatherScenario;
  private readonly simulation: GameSession;
  private readonly facts = new Set<JourneyAction>();
  private readonly journal: JourneySnapshot['journal'] = [];
  private readonly tripWriter: TripWriter;
  private readonly progressStore: JourneyProgressStore | null;
  private readonly now: () => Date;
  private readonly tripId: string;

  private zone: JourneyZone = 'cityhall';
  private noticeValue: string | null = null;
  private noticeMessage?:import('../i18n/catalog').MessageRef;
  private get notice(){return this.noticeValue;}
  private set notice(value:string|null){this.noticeValue=value;this.noticeMessage=undefined;}
  private lastCheckpointSeconds = 0;
  private photoSaveResult: SaveResult | null = null;
  private photoSavePromise: Promise<SaveResult> | null = null;

  constructor(scenario: WeatherScenario, options: JourneySessionOptions = {}) {
    this.scenario = scenario;
    this.tripWriter = options.saveStore ?? { saveTrip: saveTripToDefaultStore };
    this.progressStore = options.progressStore === undefined ? new JourneyProgressStore() : options.progressStore;
    this.now = options.now ?? (() => new Date());

    const checkpoint = this.progressStore?.load(scenario) ?? null;
    const restored = this.restore(checkpoint);
    this.simulation = restored?.simulation ?? new GameSession(scenario);
    this.tripId = restored?.tripId ?? (options.idFactory ?? createTripId)();
    if (restored) {
      this.zone = restored.zone;
      for (const fact of restored.facts) this.facts.add(fact);
      this.journal.push(...restored.journal.map((entry) => ({ ...entry })));
      this.lastCheckpointSeconds = this.simulation.getSnapshot().activeSeconds;
      if (this.facts.has('tower-photo')) this.photoSaveResult = { persistent: true };
      this.notice = '이어서 탐험해요';
    }
  }

  getSnapshot(): JourneySnapshot {
    const simulation = this.simulation.getSnapshot();
    const steps = REQUIRED_STEPS.map((step) => ({
      ...step,
      complete: this.facts.has(step.id as JourneyAction),
    }));
    const nextStep = steps.find((step) => !step.complete);

    return {
      zone: this.zone,
      season: this.scenario.season,
      simulation,
      facts: ACTION_ORDER.filter((action) => this.facts.has(action)),
      steps,
      objective: nextStep?.label ?? '명동과 남산 탐험을 마쳤어요',
      notice: this.notice ?? simulation.notice,
      noticeMessage: this.noticeMessage,
      complete: !nextStep,
      journal: this.journal.map((entry) => ({ ...entry })),
    };
  }

  advance(dt: number, exposure: Parameters<GameSession['advance']>[1]): void {
    this.simulation.advance(dt, exposure);
    const activeSeconds = this.simulation.getSnapshot().activeSeconds;
    if (activeSeconds - this.lastCheckpointSeconds >= 30) {
      this.persistCheckpoint();
      this.lastCheckpointSeconds = activeSeconds;
    }
  }

  setPaused(reason: string, paused: boolean): void {
    this.simulation.setPaused(reason, paused);
  }

  setZone(zone: JourneyZone): void {
    if (zone === this.zone) return;
    this.zone = zone;
    this.notice = `${ZONE_LABELS[zone]}에 도착했어요`;
    this.persistCheckpoint();
  }

  act(action: JourneyAction): void {
    if (ACTION_ZONES[action] !== this.zone) {
      this.notice = '이곳에서는 할 수 없어요';
      return;
    }

    if (action === 'tower-photo') {
      this.notice = this.facts.has('tower-visit')
        ? '카메라로 남산타워를 사진에 담아요'
        : '남산타워에 먼저 도착해요';
      return;
    }

    if (action === 'weather-board') this.simulation.readBoard();
    if (action === 'tower-visit') this.simulation.visitTower();
    if (action === 'cafe-rest') this.simulation.refillWater();

    const isNewFact = !this.facts.has(action);
    this.facts.add(action);
    this.notice = this.noticeFor(action);
    if(action==='namsan-shade')this.noticeMessage={key:'journey.notice.namsan'};
    if(action==='cafe-weather')this.noticeMessage={key:'journey.notice.cafe'};
    if (isNewFact) this.addJournalEntry(action);
    this.persistCheckpoint();
  }

  equip(action: EquipmentAction): void {
    const simulation = action === 'water'
      ? this.simulation.drink()
      : action === 'refill'
        ? this.simulation.refillWater()
        : action === 'umbrella'
          ? this.simulation.toggleUmbrella()
          : action === 'dry'
            ? this.simulation.dryClothes()
            : this.simulation.setClothing(action);
    this.notice = simulation.notice;
    this.persistCheckpoint();
  }

  savePhoto(photo: Blob): Promise<SaveResult> {
    if (this.photoSaveResult) return Promise.resolve({ ...this.photoSaveResult });
    if (this.photoSavePromise) return this.photoSavePromise;
    if (this.zone !== 'namsan' || !this.facts.has('tower-visit')) {
      this.notice = '남산타워에 먼저 도착해요';
      return Promise.resolve({ persistent: false, error: '남산타워 방문 기록이 필요해요.' });
    }
    if (!(photo instanceof Blob) || photo.size === 0 || !photo.type.startsWith('image/')) {
      this.notice = '사진을 다시 찍어요';
      return Promise.resolve({ persistent: false, error: '저장할 사진 이미지가 없어요.' });
    }

    this.simulation.setPaused('photo-save', true);
    const simulation = this.simulation.getSnapshot();
    const record: TripRecord = {
      id: this.tripId,
      regionId: this.scenario.regionId,
      season: this.scenario.season,
      createdAt: this.now().toISOString(),
      scenarioId: this.scenario.id,
      weather: { ...simulation.weather },
      photo,
      note: '명동에서 남산까지 날씨를 살펴보고 남산타워를 사진에 담았어요.',
    };

    this.photoSavePromise = this.tripWriter.saveTrip(record)
      .then((result) => {
        this.photoSaveResult = { ...result };
        this.facts.add('tower-photo');
        this.simulation.completePhoto();
        this.addJournalEntry('tower-photo');
        this.notice = result.persistent
          ? '남산타워 사진을 수첩에 저장했어요'
          : '사진을 이 화면의 수첩에만 보관했어요';
        this.persistCheckpoint();
        return { ...result };
      })
      .catch((error: unknown) => {
        const detail = error instanceof Error && error.message ? `: ${error.message}` : '';
        const result = { persistent: false, error: `사진을 저장하지 못했어요${detail}` };
        this.notice = '사진을 저장하지 못했어요';
        return result;
      })
      .finally(() => {
        this.simulation.setPaused('photo-save', false);
        this.photoSavePromise = null;
      });

    return this.photoSavePromise;
  }

  private restore(checkpoint: JourneyCheckpoint | null): {
    simulation: GameSession;
    tripId: string;
    zone: JourneyZone;
    facts: JourneyAction[];
    journal: JourneySnapshot['journal'];
  } | null {
    if (!checkpoint) return null;
    try {
      const simulation = new GameSession(this.scenario, checkpoint.simulation);
      const quest = simulation.getSnapshot().quest;
      const facts = new Set(checkpoint.facts);
      if (
        quest.boardRead !== facts.has('weather-board')
        || quest.towerVisited !== facts.has('tower-visit')
        || quest.photoTaken !== facts.has('tower-photo')
        || (facts.has('tower-photo') && !facts.has('tower-visit'))
      ) {
        return null;
      }
      return {
        simulation,
        tripId: checkpoint.tripId,
        zone: checkpoint.zone,
        facts: [...checkpoint.facts],
        journal: checkpoint.journal.map((entry) => ({ ...entry })),
      };
    } catch {
      return null;
    }
  }

  private persistCheckpoint(): void {
    if (!this.progressStore) return;
    const facts = ACTION_ORDER.filter((action) => this.facts.has(action));
    const photoIsDurable = this.photoSaveResult?.persistent === true;
    const durableFacts = photoIsDurable ? facts : facts.filter((fact) => fact !== 'tower-photo');
    const simulation = this.simulation.createCheckpoint();
    simulation.pauseReasons = simulation.pauseReasons.filter((reason) => reason === 'intro');
    if (!photoIsDurable) simulation.quest.photoTaken = false;
    const checkpoint: JourneyCheckpoint = {
      schemaVersion: 1,
      scenarioId: this.scenario.id,
      season: this.scenario.season,
      tripId: this.tripId,
      zone: this.zone,
      facts: durableFacts,
      journal: this.journal
        .filter((entry) => photoIsDurable || entry.id !== 'tower-photo')
        .map((entry) => ({ ...entry })),
      simulation,
      updatedAt: this.now().toISOString(),
    };
    const result = this.progressStore.save(checkpoint);
    if (!result.persistent && result.error) this.notice = result.error;
  }

  private addJournalEntry(action: JourneyAction): void {
    if (this.journal.some((entry) => entry.id === action)) return;
    const simulation = this.simulation.getSnapshot();
    this.journal.push({
      id: action,
      label: this.journalLabel(action),
      time: gameTime(simulation.activeSeconds),
      detail: this.journalDetail(action),
    });
  }

  private noticeFor(action: Exclude<JourneyAction, 'tower-photo'>): string {
    if (action === 'weather-board') return '날씨를 확인했어요';
    if (action === 'myeongdong-sign') return '명동 길 표지를 살펴봤어요';
    if (action === 'cafe-weather') return '창밖 풍경을 감상했어요.';
    if (action === 'cafe-rest') return '카페에서 쉬며 물병을 채웠어요';
    if (action === 'namsan-shade') return '남산 숲을 둘러봤어요.';
    if (action === 'pavilion-rest') return '정자에서 잠깐 쉬었어요';
    return '남산타워에 도착했어요';
  }

  private journalLabel(action: JourneyAction): string {
    if (action === 'weather-board') return '시청 앞 날씨 확인';
    if (action === 'myeongdong-sign') return '명동 길 표지';
    if (action === 'cafe-weather') return '카페 날씨 관찰';
    if (action === 'cafe-rest') return '카페 쉼터';
    if (action === 'namsan-shade') return '남산 그늘';
    if (action === 'pavilion-rest') return '남산 정자';
    if (action === 'tower-visit') return '남산타워 도착';
    return '남산타워 사진';
  }

  private journalDetail(action: JourneyAction): string {
    const weather = this.simulation.getSnapshot().weather;
    if (action === 'weather-board' || action === 'cafe-weather' || action === 'namsan-shade') {
      return `기온 ${weather.temperatureC.toFixed(1)}℃ · 습도 ${Math.round(weather.relativeHumidityPct)}% · 바람 ${weather.windSpeedMps.toFixed(1)}m/s`;
    }
    if (action === 'cafe-rest') return '무료 쉼터에서 쉬고 물병을 채웠어요.';
    if (action === 'pavilion-rest') return '바람과 햇빛을 피해 잠깐 쉬었어요.';
    if (action === 'tower-photo') return '현재 날씨와 함께 사진을 수첩에 남겼어요.';
    return this.noticeFor(action);
  }
}
