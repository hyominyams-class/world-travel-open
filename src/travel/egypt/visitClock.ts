import data from './weatherData.generated.json';
import type {Place} from '../../life/state';
import type {EgyptProgress} from './types';

/** The scene, weather readout and photograph must sample the same local hour. */
export function egyptVisitClock(requested:Place,elapsed:EgyptProgress['secondsByPlace']){
 const place=Object.hasOwn(data,requested)?requested as keyof typeof data:'eg_giza';
 const day=data[place];
 return {place,day,minute:Math.min(23*60,day.startHour*60+(elapsed[place]??0)/12)};
}
