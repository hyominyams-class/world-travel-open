import {fieldRecords} from '../../src/travel/activities';
import {countryDefinitions,type CountryId} from '../../src/travel/countries';
import {newTravel,validTravel} from '../../src/travel/state';
import {driftTiming,rainTiming,skipEvent} from '../../src/travel/newMaps/authoredEvent';
import type {Place} from '../../src/life/state';

export const roundTripPlaces:Record<CountryId,readonly [Place,Place]>={
 kr:['gangnam','observatory'],
 sg:['sg_rainforest','sg_kampong'],
 eg:['eg_giza','eg_siwa'],
 rw:['rw_kinigi','rw_kigali'],
 ru:['ru_tiksi_town','ru_tiksi_tundra'],
};

/** An isolated storage fixture for retention testing, not earned completion evidence. */
export function seedSceneRoundTrip(country:CountryId){
 const state=newTravel();
 state.mode='free';state.activeCountry=country;state.freePlace=roundTripPlaces[country][0];
 state.controlsHelp='read';state.onboarding.phase='complete';
 const progress=state[country],steps=countryDefinitions[country].steps;
 progress.index=steps.length-1;
 progress.completed=steps.map(step=>step.id);
 progress.guides=[...new Set(steps.flatMap(step=>step.guide?[step.guide]:[]))];
 progress.complete=true;progress.questRevision=2;progress.fieldObservations=[fieldRecords[country]];
 if(country==='kr'){
  progress.hotDrink={placement:'returned',sips:1,legacy:true};
  progress.viewMinute=1140;
 }
 if(progress.rwanda){
  const rw=progress.rwanda;
  rw.visit='rw_highland_shower';rw.rain=skipEvent(rw.rain,rainTiming);rw.lightJacket=true;
  rw.meal={ordered:true,paid:true,tray:'returned',bites:1,cleaned:true};
 }
 if(progress.russia){
  const ru=progress.russia;
  ru.visit='ru_summer_light';ru.drift=skipEvent(ru.drift,driftTiming);
  ru.winterKit={coat:false,gloves:false,storedForSummer:true};
  ru.meal={ordered:true,served:true,bites:1,cleaned:true};
  ru.warmCup={placement:'returned',sips:1};
 }
 if(!validTravel(state))throw Error('Invalid isolated round-trip fixture for '+country);
 return state;
}
