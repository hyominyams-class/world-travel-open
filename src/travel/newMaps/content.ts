import photoTargets from './photoTargets.generated.json';
import {newMapQuizzes} from './quizzes';
export const rwandaActivityIds=['rw_altitude','rw_hills','rw_farm_conditions','rw_local_meal','rw_dry_season_rain','rw_rainfall_seasons','rw_volcanoes'] as const;
export const russiaActivityIds=['ru_polar_night','ru_wind_shelter','ru_meal_layers','ru_climate_records','ru_winter_coast','ru_tundra_summer','ru_summer_tundra'] as const;
export const newMapActivityGates={
 rw_city_view:'rw_altitude',rw_city_photo:'rw_hills',rw_farm_view:'rw_farm_conditions',rw_meal_talk:'rw_local_meal',rw_shelter_view:'rw_dry_season_rain',rw_volcano_view:'rw_rainfall_seasons',rw_volcano_photo:'rw_volcanoes',
 ru_town_view:'ru_polar_night',ru_shelter_view:'ru_wind_shelter',ru_to_station:'ru_meal_layers',ru_station_view:'ru_climate_records',ru_winter_photo:'ru_winter_coast',ru_tundra_view:'ru_tundra_summer',ru_summer_photo:'ru_summer_tundra',
} as const;
export const newMapPhotoSubjects={
 rw_hills:{place:'rw_kigali',at:[16,8],radius:3,aim:photoTargets.rw_hills,match:/^RW Kigali Hill Panorama/,subject:'rw-kigali-hills'},
 rw_volcanoes:{place:'rw_kinigi',at:[10,-28],radius:3,aim:photoTargets.rw_volcanoes,match:/^RW Virunga Ridge Hero/,subject:'rw-virunga-ridges'},
 ru_winter_coast:{place:'ru_tiksi_station',at:[16,-8],radius:3,aim:photoTargets.ru_winter_coast,match:/^RU Tiksi Winter Coast Hero/,subject:'ru-tiksi-winter-coast'},
 ru_summer_tundra:{place:'ru_tiksi_tundra',at:[12,-12],radius:3,aim:photoTargets.ru_summer_tundra,match:/^RU Tiksi Summer Tundra Hero/,subject:'ru-tiksi-summer-tundra'},
} as const;
export const newMapGuideQuizzes:Record<string,keyof typeof newMapQuizzes>={rw_highland:'rw_altitude',rw_farming:'rw_farm_conditions',rw_meal:'rw_local_meal',rw_rain:'rw_dry_season_rain',rw_landscape:'rw_rainfall_seasons',ru_winter:'ru_polar_night',ru_shelter:'ru_wind_shelter',ru_meal:'ru_meal_layers',ru_weather:'ru_climate_records',ru_tundra:'ru_tundra_summer'};
