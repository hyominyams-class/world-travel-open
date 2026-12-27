// Authored exploration anchors, not surveyed coordinates. See RWANDA_RUSSIA_IMPLEMENTATION_PLAN.md.
import type {TravelStep} from '../story';
export const russiaPlaces = ["ru_tiksi_town", "ru_tiksi_station", "ru_tiksi_tundra"] as const;
export const russiaSteps:TravelStep[] = [
  {
    "id": "ru_tiksi_arrive",
    "place": "ru_tiksi_town",
    "at": [
      -4,
      62
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "winter",
    "guide": "ru_arrival"
  },
  {
    "id": "ru_winter_walk",
    "place": "ru_tiksi_town",
    "at": [
      -8,
      48
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "winter"
  },
  {
    "id": "ru_town_view",
    "place": "ru_tiksi_town",
    "at": [
      -6.0,
      34.0
    ],
    "kind": "inspect",
    "seconds": 16.0,
    "chapter": "winter",
    "guide": "ru_winter",
    "presentationPolicy": "actionThenGuide"
  },
  {
    "id": "ru_coat",
    "place": "ru_tiksi_town",
    "at": [
      -6.0,
      34.0
    ],
    "kind": "clothe",
    "seconds": 3.0,
    "chapter": "winter"
  },
  {
    "id": "ru_gloves",
    "place": "ru_tiksi_town",
    "at": [
      -6.0,
      34.0
    ],
    "kind": "clothe",
    "seconds": 2.0,
    "chapter": "winter"
  },
  {
    "id": "ru_wind_walk",
    "place": "ru_tiksi_town",
    "at": [
      4,
      22
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "winter"
  },
  {
    "id": "ru_wind_warning",
    "place": "ru_tiksi_town",
    "at": [
      4,
      12
    ],
    "kind": "inspect",
    "seconds": 2.0,
    "chapter": "winter",
    "guide": "ru_wind"
  },
  {
    "id": "ru_shelter_enter",
    "place": "ru_tiksi_town",
    "at": [
      -10.0,
      -4.0
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "winter"
  },
  {
    "id": "ru_shelter_view",
    "place": "ru_tiksi_town",
    "at": [
      -12.0,
      -8.0
    ],
    "kind": "inspect",
    "seconds": 16.0,
    "chapter": "winter",
    "guide": "ru_shelter",
    "presentationPolicy": "actionThenGuide"
  },
  {
    "id": "ru_meal_order",
    "place": "ru_tiksi_town",
    "at": [
      -18.0,
      -10.0
    ],
    "kind": "inspect",
    "seconds": 0.0,
    "chapter": "winter"
  },
  {
    "id": "ru_meal_sit",
    "place": "ru_tiksi_town",
    "at": [
      -12.0,
      -18.0
    ],
    "kind": "sit",
    "seconds": 2.2,
    "chapter": "winter"
  },
  {
    "id": "ru_meal_eat",
    "place": "ru_tiksi_town",
    "at": [
      -12.0,
      -18.0
    ],
    "kind": "eat",
    "seconds": 4.0,
    "chapter": "winter"
  },
  {
    "id": "ru_drink_pick",
    "place": "ru_tiksi_town",
    "at": [
      -12.0,
      -18.0
    ],
    "kind": "pick",
    "seconds": 1.4,
    "chapter": "winter"
  },
  {
    "id": "ru_drink_sip",
    "place": "ru_tiksi_town",
    "at": [
      -12.0,
      -18.0
    ],
    "kind": "drink",
    "seconds": 3.0,
    "chapter": "winter"
  },
  {
    "id": "ru_drink_return",
    "place": "ru_tiksi_town",
    "at": [
      -12.0,
      -18.0
    ],
    "kind": "place",
    "seconds": 1.3,
    "chapter": "winter"
  },
  {
    "id": "ru_meal_tidy",
    "place": "ru_tiksi_town",
    "at": [
      -12.0,
      -18.0
    ],
    "kind": "place",
    "seconds": 2.0,
    "chapter": "winter"
  },
  {
    "id": "ru_meal_stand",
    "place": "ru_tiksi_town",
    "at": [
      -12.0,
      -18.0
    ],
    "kind": "stand",
    "seconds": 2.0,
    "chapter": "winter"
  },
  {
    "id": "ru_to_station",
    "place": "ru_tiksi_town",
    "at": [
      -10,
      2
    ],
    "kind": "travel",
    "seconds": 0.0,
    "chapter": "winter",
    "guide": "ru_meal"
  },
  {
    "id": "ru_station_arrive",
    "place": "ru_tiksi_station",
    "at": [
      8,
      34
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "winter",
    "guide": "ru_station"
  },
  {
    "id": "ru_station_walk",
    "place": "ru_tiksi_station",
    "at": [
      10,
      18
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "winter"
  },
  {
    "id": "ru_station_view",
    "place": "ru_tiksi_station",
    "at": [
      12.0,
      4.0
    ],
    "kind": "inspect",
    "seconds": 14.0,
    "chapter": "winter",
    "guide": "ru_weather",
    "presentationPolicy": "actionThenGuide"
  },
  {
    "id": "ru_winter_photo",
    "place": "ru_tiksi_station",
    "at": [
      16.0,
      -8.0
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "winter"
  },
  {
    "id": "ru_to_summer",
    "place": "ru_tiksi_station",
    "at": [
      22,
      -16
    ],
    "kind": "travel",
    "seconds": 0.0,
    "chapter": "winter"
  },
  {
    "id": "ru_summer_arrive",
    "place": "ru_tiksi_tundra",
    "at": [
      -7,
      28
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer",
    "guide": "ru_summer"
  },
  {
    "id": "ru_tundra_walk",
    "place": "ru_tiksi_tundra",
    "at": [
      2,
      4
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "ru_tundra_view",
    "place": "ru_tiksi_tundra",
    "at": [
      12.0,
      -12.0
    ],
    "kind": "inspect",
    "seconds": 16.0,
    "chapter": "summer",
    "guide": "ru_tundra",
    "presentationPolicy": "actionThenGuide"
  },
  {
    "id": "ru_summer_photo",
    "place": "ru_tiksi_tundra",
    "at": [
      12.0,
      -12.0
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "ru_return_path",
    "place": "ru_tiksi_tundra",
    "at": [
      24,
      -14
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "ru_summary",
    "place": "ru_tiksi_tundra",
    "at": [
      24,
      -14
    ],
    "kind": "inspect",
    "seconds": 0.0,
    "chapter": "summer",
    "guide": "ru_complete"
  },
  {
    "id": "ru_return",
    "place": "ru_tiksi_tundra",
    "at": [
      24,
      -14
    ],
    "kind": "travel",
    "seconds": 0.0,
    "chapter": "summer"
  }
];
