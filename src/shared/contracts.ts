/** Versioned boundary between the data, simulation and presentation workstreams. */
export type Season = "summer" | "winter" | "spring" | "autumn";
export type ZoneId = "city" | "namsan";
export type Quality = "standard" | "low" | "high";

export interface WeatherSample {
  sourceEpochSeconds: number;
  temperatureC: number;
  relativeHumidityPct: number;
  precipitationMm: number;
  snowfallCm: number;
  windSpeedMps: number;
  windDirectionDeg: number;
  cloudCoverPct: number;
  shortwaveWm2: number;
}
export interface WeatherScenario {
  schemaVersion: 1;
  id: string;
  regionId: string;
  season: Season;
  title: string;
  description: string;
  timeZone: string;
  playbackDurationSeconds: number;
  sourceStartEpochSeconds: number;
  sourceEndEpochSeconds: number;
  source: {
    provider: string;
    url: string;
    dataset: string;
    retrievedAt: string;
    attribution: string;
    [key: string]: unknown;
  };
  samples: WeatherSample[];
}
export interface PlayerCondition {
  heat: number;
  cold: number;
  hydration: number;
  wetness: number;
  fatigue: number;
}
export type Clothing = "light" | "warm" | "waterproof";
export interface Equipment {
  umbrella: boolean;
  clothing: Clothing;
  water: number;
}
export interface Exposure {
  rainBlock: number;
  windBlock: number;
  shade: number;
  indoors: boolean;
  resting: boolean;
  moving: boolean;
  distanceMetres: number;
  surface: "stone" | "wood" | "soil";
}
export interface QuestProgress {
  boardRead: boolean;
  towerVisited: boolean;
  photoTaken: boolean;
}
export interface SessionSnapshot {
  season: Season;
  activeSeconds: number;
  paused: boolean;
  pauseReasons: string[];
  weather: WeatherSample;
  condition: PlayerCondition;
  equipment: Equipment;
  quest: QuestProgress;
  movementMultiplier: number;
  status: string;
  notice: string | null;
  complete: boolean;
}
export interface TripRecord {
  id: string;
  regionId: string;
  season: Season;
  createdAt: string;
  scenarioId: string;
  weather: WeatherSample;
  photo: Blob | null;
  note: string;
}
