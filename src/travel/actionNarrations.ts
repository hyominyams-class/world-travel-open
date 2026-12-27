import type {CountryId} from './countries';
import type {MessageKey} from '../i18n';
import type {FoodId} from './fieldGuide';
import type {TravelRequest} from './sceneContract';
export interface ActionNarration {id:string;title:MessageKey;body:MessageKey;photo?:string;food?:FoodId;}
const story=(id:string,photo?:string,food?:FoodId):ActionNarration=>({id,title:`travel.actionStory.${id}.title` as MessageKey,body:`travel.actionStory.${id}.body` as MessageKey,photo,food});
export const actionStories={
 plaza:story('plaza','cityhall-plaza'),tea:story('tea',undefined,'tea'),water:story('water'),rain:story('rain','myeongdong-street-01'),umbrella:story('umbrella'),autumn:story('autumn','autumn-park'),tower:story('tower','tower-sunset'),winter:story('winter','gangnam-station-street'),bungeoppang:story('bungeoppang',undefined,'bungeoppang'),broth:story('broth',undefined,'broth'),home:story('home'),
 sgSun:story('sgSun','marina-cbd-merlion-skyline'),sgShade:story('sgShade'),merlion:story('merlion','marina-merlion-axadem-waterfront'),kampong:story('kampong','kampong-glam-bussorah-axis'),batik:story('batik','kampong-glam-gareth-street'),bandung:story('bandung',undefined,'bandung'),curry:story('curry',undefined,'curry'),squall:story('squall'),afterRain:story('afterRain'),forest:story('forest','botanic-rainforest'),roots:story('roots'),
 pyramids:story('pyramids','egypt-giza-pyramids'),sphinx:story('sphinx','egypt-sphinx-front'),limestone:story('limestone','egypt-sphinx-front'),egSun:story('egSun'),egClothes:story('egClothes'),camel:story('camel'),dust:story('dust'),oasis:story('oasis','egypt-siwa-palms'),irrigation:story('irrigation'),palms:story('palms'),weaving:story('weaving'),dates:story('dates',undefined,'eg_dates'),cairo:story('cairo','egypt-cairo-street'),breakfast:story('breakfast',undefined,'eg_ful'),
 rwKigali:story('rwKigali','rw-kigali-skyline'),
 rwFarms:story('rwFarms','rw-musanze-street'),
 rwMeal:story('rwMeal',undefined,'rw_potato_beans'),
 rwHighlands:story('rwHighlands'),
 rwClouds:story('rwClouds'),
 rwRain:story('rwRain'),
 rwRidge:story('rwRidge','rw-kinigi-sabyinyo'),
 ruCoast:story('ruCoast','ru-tiksi-town-panorama'),
 ruWind:story('ruWind'),
 ruSoup:story('ruSoup',undefined,'ru_fish_soup'),
 ruWater:story('ruWater',undefined,'ru_warm_water'),
 ruStation:story('ruStation','ru-tiksi-station'),
 ruTundra:story('ruTundra','ru-tiksi-tundra'),
} as const;
const groups:Record<CountryId,Record<string,ActionNarration>>={kr:{},sg:{},eg:{},rw:{},ru:{}};
const bind=(country:CountryId,entry:ActionNarration,ids:string[])=>{for(const id of ids)groups[country][id]=entry;};
bind('kr',actionStories.plaza,['heat_walk','street']);
bind('kr',actionStories.tea,['cafe_door','order','coffee_pay','coffee_pick','coffee_table','coffee_sit','coffee_drink','coffee_down','coffee_stand','coffee_collect','coffee_return','cafe_exit','coffee_extra_sip']);
bind('kr',actionStories.rain,['first_rain','rain_lane','rain_rest','autumn_depart']);
bind('kr',actionStories.umbrella,['shop_door','umbrella_pick','umbrella_counter','umbrella_pay','umbrella_collect','shop_exit','umbrella_open','umbrella_toggle','umbrella_return']);
bind('kr',actionStories.autumn,['autumn_walk','autumn_sit','autumn_stand','tower_door']);
bind('kr',actionStories.tower,['view','dusk','winter_depart']);
bind('kr',actionStories.winter,['coat','gloves','crossing_wait','crossing','gangnam_view']);
bind('kr',actionStories.bungeoppang,['snack_order','snack_pay','snack_pick','snack_eat','snack_clean','return_library']);
bind('kr',actionStories.broth,['hotDrinkPick','hotDrinkDrink','hotDrinkReturn']);bind('kr',actionStories.home,['homeRest']);
bind('kr',actionStories.water,['water_pick','water_place','water_fill','water_drink','water_return']);
bind('sg',actionStories.sgSun,['sg_sun_walk']);bind('sg',actionStories.sgShade,['sg_shade','sg_shade_stand']);bind('sg',actionStories.merlion,['sg_bay_photo','sg_to_kampong']);bind('sg',actionStories.kampong,['sg_arcade']);bind('sg',actionStories.batik,['sg_stall']);
bind('sg',actionStories.bandung,['sg_order','sg_pay','sg_drink_pick','sg_drink_table','sg_sit','sg_drink','sg_drink_down']);bind('sg',actionStories.curry,['sg_snack_pick','sg_eat','sg_tidy','sg_stand']);bind('sg',actionStories.squall,['sg_clouds','sg_shelter','sg_squall']);bind('sg',actionStories.afterRain,['sg_wet_walk','sg_to_forest']);bind('sg',actionStories.forest,['sg_canopy','sg_forest_photo','sg_return']);bind('sg',actionStories.roots,['sg_roots']);
bind('eg',actionStories.pyramids,['eg_giza_arrive','eg_ride_view_a','eg_ride_view_b']);bind('eg',actionStories.sphinx,['eg_sphinx']);bind('eg',actionStories.limestone,['eg_stone']);bind('eg',actionStories.egSun,['eg_sun_shade','eg_sun','eg_shade','eg_climate_lesson']);bind('eg',actionStories.egClothes,['eg_prepare']);bind('eg',actionStories.camel,['eg_mount']);bind('eg',actionStories.dust,['eg_dust_approach','eg_shelter','eg_dust_clear']);bind('eg',actionStories.oasis,['eg_siwa_arrive','eg_water_source','eg_well','eg_channel','eg_oasis_lesson']);bind('eg',actionStories.irrigation,['eg_irrigate','eg_follow_water']);bind('eg',actionStories.palms,['eg_crop_layers','eg_palm_canopy','eg_low_crops','eg_oasis_photo']);bind('eg',actionStories.weaving,['eg_palm_weave']);bind('eg',actionStories.dates,['eg_dates']);bind('eg',actionStories.cairo,['eg_cairo_arrive','eg_cairo_street','eg_city_front','eg_city_shade','eg_return']);bind('eg',actionStories.breakfast,['eg_meal_order','eg_meal','eg_daily_lesson']);bind('eg',actionStories.water,['egyptWater']);
bind('rw',actionStories.rwKigali,['rw_kigali_arrive','rw_city_walk','rw_city_view','rw_city_photo','rw_to_musanze']);
bind('rw',actionStories.rwFarms,['rw_musanze_arrive','rw_market_walk','rw_farm_view']);
bind('rw',actionStories.rwMeal,['rw_meal_order','rw_meal_pay','rw_meal_pick','rw_meal_table','rw_meal_sit','rw_meal_eat','rw_meal_talk','rw_meal_tidy','rw_meal_stand']);
bind('rw',actionStories.rwHighlands,['rw_to_kinigi','rw_kinigi_arrive','rw_layer','rw_ridge_walk']);
bind('rw',actionStories.rwClouds,['rw_clouds','rw_shelter_walk']);
bind('rw',actionStories.rwRain,['rw_shelter_view','rw_shelter_leave']);
bind('rw',actionStories.rwRidge,['rw_volcano_walk','rw_volcano_view','rw_volcano_photo','rw_return_path','rw_return']);

bind('ru',actionStories.ruCoast,['ru_tiksi_arrive','ru_winter_walk','ru_town_view']);
bind('ru',actionStories.ruWind,['ru_coat','ru_gloves','ru_wind_walk','ru_wind_warning','ru_shelter_enter','ru_shelter_view']);
bind('ru',actionStories.ruSoup,['ru_meal_order','ru_meal_sit','ru_meal_eat','ru_meal_tidy','ru_meal_stand','ru_to_station']);
bind('ru',actionStories.ruWater,['ru_drink_pick','ru_drink_sip','ru_drink_return']);
bind('ru',actionStories.ruStation,['ru_station_arrive','ru_station_walk','ru_station_view','ru_winter_photo','ru_to_summer']);
bind('ru',actionStories.ruTundra,['ru_summer_arrive','ru_tundra_walk','ru_tundra_view','ru_summer_photo','ru_return_path','ru_summary','ru_return']);
/** Culture and material context stays beside a whole action chain; no extra modal or quest gate. */
export function actionNarration(country:CountryId,action:Pick<TravelRequest,'id'|'observation'|'travelAction'>,rest?:'meal'|'water'):ActionNarration|undefined{
 const entry=groups[country][action.observation??action.travelAction??action.id];
 return rest==='water'&&entry===actionStories.ruSoup?actionStories.ruWater:entry;
}
