import {expect,it} from 'vitest';
import {roundTripPlaces,seedSceneRoundTrip} from '../tools/qa/scene_round_trip_fixture';
import {countryOrder} from '../src/travel/countries';
import {currentPlace,reduceTravel,validTravel} from '../src/travel/state';

it.each(countryOrder)('%s round trips use the ordinary free-visit action and keep progress',country=>{
 const original=seedSceneRoundTrip(country);
 const [from,to]=roundTripPlaces[country];
 expect(currentPlace(original)).toBe(from);
 const outward=reduceTravel(original,{type:'free',place:to});
 expect(currentPlace(outward)).toBe(to);
 expect(validTravel(outward)).toBe(true);
 expect(outward[country]).toEqual(original[country]);
 const back=reduceTravel(outward,{type:'free',place:from});
 expect(currentPlace(back)).toBe(from);
 expect(back[country]).toEqual(original[country]);
 expect(validTravel(back)).toBe(true);
});
