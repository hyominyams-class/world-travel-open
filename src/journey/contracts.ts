import type { MessageRef } from '../i18n/catalog';
import type { Season, SessionSnapshot, WeatherScenario, Exposure, TripRecord } from '../shared/contracts';
export type JourneyZone = 'cityhall' | 'myeongdong' | 'namsan' | 'cafe';
export type JourneyAction = 'weather-board' | 'myeongdong-sign' | 'cafe-rest' | 'cafe-weather' | 'namsan-shade' | 'pavilion-rest' | 'tower-visit' | 'tower-photo';
export type EquipmentAction = 'water' | 'refill' | 'umbrella' | 'light' | 'warm' | 'waterproof' | 'dry';
export interface QuestStep { id:string; label:string; complete:boolean; zone:JourneyZone }
export interface JourneySnapshot {
  zone:JourneyZone;season:Season;simulation:SessionSnapshot;
  facts:JourneyAction[];steps:QuestStep[];objective:string;notice:string|null;noticeMessage?:import('../i18n/catalog').MessageRef;complete:boolean;
  journal: {id:string;label:string;time:string;detail:string}[];
}
export interface JourneySessionContract {
  getSnapshot():JourneySnapshot;
  advance(dt:number,exposure:Exposure):void;
  setPaused(reason:string,paused:boolean):void;
  setZone(zone:JourneyZone):void;
  act(action:JourneyAction):void;
  equip(action:EquipmentAction):void;
  savePhoto(photo:Blob):Promise<{persistent:boolean;error?:string}>;
}
export interface SeasonProfile {
  id:Season;label:string;sunIntensity:number;ambientIntensity:number;
  sunColor:[number,number,number];skyColor:[number,number,number];fogColor:[number,number,number];
  sunDirection:[number,number,number];fogDensity:number;
  deciduousColor:[number,number,number];deciduousCoverage:number;evergreenColor:[number,number,number];
  groundColor:[number,number,number];description:string;
}
export interface WorldInteraction {
  id:string;label:string;labelMessage?:MessageRef;position:number[];radius:number;
  action?:JourneyAction;targetZone?:JourneyZone;targetSpawn?:string;
}
export interface JourneyWorldMeta {
  schemaVersion:1;id:JourneyZone;name:string;glb:string;
  walkBounds:{minX:number;maxX:number;minZ:number;maxZ:number};floorY:number;
  terrain?:{kind:'slope';northOffset:number;slope:number;maxHeight:number};
  spawn:number[];lookAt:number[];spawns?:Record<string,{position:number[];lookAt:number[]}>;
  orbit:{target:number[];alpha:number;beta:number;radius:number};
  colliders:{x:number;z:number;width:number;depth:number}[];
  collisionPolygons:{id:string;ring:number[][]}[];
  interactions:WorldInteraction[];
  shelters:{id:string;center:number[];width:number;depth:number;rainBlock:number;windBlock:number;shade:number;indoors:boolean}[];
  shadeAreas?:{x:number;z:number;width:number;depth:number}[];
  viewpoints:{id:string;label:string;position:number[];target:number[]}[];
  tower?:{anchors:number[][];position:number[]};
  source?:Record<string,unknown>;
}
export type {Season,WeatherScenario,Exposure,TripRecord};
