/** Existing contact events only; this changes preparation order, never playback. */
export function placeAudioEvents(place:string):readonly string[]{
 const common=['camera_shutter','foot:stone','foot:run','fabric_swipe'];
 const rooms=['door_open','door_close'];
 if(place==='library')return [...common,...rooms,'book_pickup','book_place','book_open','book_page','book_close'];
 if(place==='cafe'||place==='sg_kampong')return [...common,...rooms,'foot:wood','card_payment','cup_pickup','cup_place','straw_sip','cafe_entry','curry_puff_bite','umbrella_open','umbrella_close','foot:wet'];
 if(place==='convenience')return [...common,...rooms,'product_pickup','retail_payment','umbrella_open','umbrella_close','paper_bag'];
 if(place==='myeongdong')return [...common,...rooms,'foot:wet','umbrella_open','umbrella_close'];
 if(place==='gangnam')return [...common,'foot:snow','retail_payment','paper_bag','bungeoppang_bite','cup_pickup','cup_place'];
 if(place.startsWith('eg_'))return [...common,'foot:earth','foot:camel:earth','cup_pickup','cup_place','water_fill','card_payment'];
 if(place.startsWith('ru_'))return [...common,...rooms,place==='ru_tiksi_tundra'?'foot:earth':'foot:snow','warm_cup_pick','cup_place','card_payment'];
 if(place.startsWith('rw_'))return [...common,'foot:wet','foot:earth','tray_pick','tray_place','card_payment'];
 if(place==='sg_rainforest'||place==='namsan')return [...common,'foot:earth','foot:wet'];
 return [...common,...rooms];
}

/** Places share one country audio scope; effect buffers outside it are released on leaving. */
export function audioCountry(place:string):string{const prefix=/^(sg|eg|rw|ru)_/.exec(place);return prefix?prefix[1]:'kr';}
const countryPlaces:Record<string,readonly string[]>={
 kr:['apartment','cityhall','library','convenience','myeongdong','cafe','namsan','observatory','gangnam'],
 sg:['sg_marina','sg_kampong','sg_rainforest'],eg:['eg_giza','eg_siwa','eg_cairo'],
 rw:['rw_kigali','rw_musanze','rw_kinigi'],ru:['ru_tiksi_town','ru_tiksi_station','ru_tiksi_tundra'],
};
/** Generic action kinds any country step may use (sip, bite, spoon). */
const sharedEvents=['drink','eat','spoon_scoop'];
const countryEvents:Record<string,readonly string[]>={eg:['irrigate','dismount'],sg:['sg_tidy']};
export function countryAudioEvents(place:string):readonly string[]{
 const country=audioCountry(place);
 return [...new Set([...(countryPlaces[country]??[place]).flatMap(placeAudioEvents),...sharedEvents,...(countryEvents[country]??[])])];
}
