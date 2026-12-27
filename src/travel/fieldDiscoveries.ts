import type {MessageKey} from '../i18n/catalog';
import type {Place} from '../life/state';
import type {CountryId} from './countries';

export interface FieldDiscovery {
 id:string; country:CountryId; place:Place; at:readonly [number,number]; radius:number;
 title:MessageKey; note:MessageKey;
}
const clue=(country:CountryId,id:string,place:Place,at:readonly [number,number],radius:number):FieldDiscovery=>
 ({country,id,place,at,radius,title:`travel.discovery.${id}.title` as MessageKey,note:`travel.discovery.${id}.note` as MessageKey});
export const fieldDiscoveries:readonly FieldDiscovery[]=[
 clue('kr','kr_cityhall_contrast','cityhall',[-18,52],6),
 clue('kr','kr_myeongdong_eaves','myeongdong',[0,-10],9),
 clue('kr','kr_namsan_leaves','namsan',[16,155],11),
 clue('sg','sg_merlion_waterfront','sg_marina',[24,15],9),
 clue('sg','sg_kampong_dome','sg_kampong',[-4,30],2.4),
 clue('sg','sg_forest_canopy','sg_rainforest',[0,18],7),
 clue('eg','eg_giza_plateau','eg_giza',[0,96],6),
 clue('eg','eg_siwa_channel','eg_siwa',[-13,10],10),
 clue('eg','eg_cairo_alley','eg_cairo',[-6,52],11),
 clue('rw','rw_kigali_elevation','rw_kigali',[-9,30],8),
 clue('rw','rw_musanze_furrows','rw_musanze',[12,26],1.8),
 clue('rw','rw_kinigi_cloudline','rw_kinigi',[2,16],8),
 clue('ru','ru_tiksi_twilight','ru_tiksi_town',[-6,40],12),
 clue('ru','ru_station_instruments','ru_tiksi_station',[12,10],12),
 clue('ru','ru_tundra_midnight','ru_tiksi_tundra',[4,2],2.1),
];
export const countryDiscoveries=(country:CountryId)=>fieldDiscoveries.filter(clue=>clue.country===country);
export function nearbyFieldDiscovery(country:CountryId,place:Place,position:readonly number[],discovered:readonly string[]=[]){
 if(position.length!==3||!position.every(Number.isFinite))return undefined;
 return countryDiscoveries(country).find(clue=>clue.place===place&&!discovered.includes(clue.id)&&Math.hypot(position[0]-clue.at[0],position[2]-clue.at[1])<=clue.radius+1e-8);
}
export const validFieldDiscoveryId=(country:CountryId,id:string)=>countryDiscoveries(country).some(clue=>clue.id===id);
