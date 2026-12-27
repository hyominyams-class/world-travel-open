// Imported from docs/RWANDA_RUSSIA_CONTENT_SPEC.md; edit the source contract and re-run tools/content/import_new_map_content.py.
export const newMapQuizzes = {
  "rw_altitude": {
    "options": [
      "sea",
      "elevation",
      "cloudAlways"
    ],
    "correct": "elevation"
  },
  "rw_farm_conditions": {
    "options": [
      "altitudeOnly",
      "rainOnly",
      "together"
    ],
    "correct": "together"
  },
  "rw_local_meal": {
    "options": [
      "ingredients",
      "everyoneSame",
      "climateOnly"
    ],
    "correct": "ingredients"
  },
  "rw_dry_season_rain": {
    "options": [
      "neverRain",
      "lessRain",
      "winter"
    ],
    "correct": "lessRain"
  },
  "rw_rainfall_seasons": {
    "options": [
      "dailyOnly",
      "seoulSeasons",
      "wetDry"
    ],
    "correct": "wetDry"
  },
  "ru_polar_night": {
    "options": [
      "tilt",
      "clouds",
      "snow"
    ],
    "correct": "tilt"
  },
  "ru_wind_shelter": {
    "options": [
      "airHeats",
      "heatLoss",
      "coatUnneeded"
    ],
    "correct": "heatLoss"
  },
  "ru_meal_layers": {
    "options": [
      "noCoat",
      "runAlways",
      "layers"
    ],
    "correct": "layers"
  },
  "ru_climate_records": {
    "options": [
      "manyYears",
      "todayOnly",
      "photoOnly"
    ],
    "correct": "manyYears"
  },
  "ru_tundra_summer": {
    "options": [
      "neverThaws",
      "shortCool",
      "tropical"
    ],
    "correct": "shortCool"
  }
} as const;
