import {newMapQuizzes} from './newMaps/quizzes';
/** Yuna asks each quiz inside a conversation. Options are shown in this order; correct answers are spread over all three places. */
export const quizDefinitions = {
 ...newMapQuizzes,
 humidity:{options:['temperature','sweat','sun'],correct:'sweat'},
 jangma:{options:['brief','snow','days'],correct:'days'},
 leaf_color:{options:['hidden','newYellow','sunburn'],correct:'hidden'},
 winter_wind:{options:['farSun','wind','snow'],correct:'wind'},
 bungeoppang:{options:['red_bean','fish','rice'],correct:'red_bean'},
 sg_equator:{options:['island','equator','towers'],correct:'equator'},
 sg_walkway:{options:['decor','stopRain','shelter'],correct:'shelter'},
 sg_food_cultures:{options:['peoples','heat','tourists'],correct:'peoples'},
 sg_squall:{options:['coldWind','convection','sea'],correct:'convection'},
 sg_buttress:{options:['store','animals','support'],correct:'support'},
 eg_dry_shade:{options:['cooler','sweat','sand'],correct:'sweat'},
 eg_dust_wind:{options:['dry','rain','selfMoving'],correct:'dry'},
 eg_oasis_water:{options:['rain','sea','groundwater'],correct:'groundwater'},
 eg_palm_shade:{options:['rain','shade','support'],correct:'shade'},
 eg_daily_food:{options:['tourists','ancient','breakfast'],correct:'breakfast'},
} as const;
