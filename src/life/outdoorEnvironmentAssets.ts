import type {Place} from './state';
import {egyptSceneryProfiles} from '../travel/egypt/sceneryProfile';

export function outdoorEnvironmentAssets(place:Place):readonly [string,string,string]|undefined {
 const egypt=egyptSceneryProfiles[place];
 if(!egypt&&place!=='cityhall'&&!place.startsWith('sg_')&&!place.startsWith('rw_')&&!place.startsWith('ru_'))return;
 const root='/assets/environment/architecture/';
 return [egypt?.environment??root+'clear.env',root+'overcast.env',root+'night.env'];
}
