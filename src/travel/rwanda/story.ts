// Authored exploration anchors, not surveyed coordinates. See RWANDA_RUSSIA_IMPLEMENTATION_PLAN.md.
import type {TravelStep} from '../story';
export const rwandaPlaces = ["rw_kigali", "rw_musanze", "rw_kinigi"] as const;
export const rwandaSteps:TravelStep[] = [
  {
    "id": "rw_kigali_arrive",
    "place": "rw_kigali",
    "at": [
      -12,
      46
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer",
    "guide": "rw_arrival"
  },
  {
    "id": "rw_city_walk",
    "place": "rw_kigali",
    "at": [
      -7,
      23
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_city_view",
    "place": "rw_kigali",
    "at": [
      16.0,
      8.0
    ],
    "kind": "inspect",
    "seconds": 16.0,
    "chapter": "summer",
    "guide": "rw_highland",
    "presentationPolicy": "actionThenGuide"
  },
  {
    "id": "rw_city_photo",
    "place": "rw_kigali",
    "at": [
      16.0,
      8.0
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_to_musanze",
    "place": "rw_kigali",
    "at": [
      24,
      -4
    ],
    "kind": "travel",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_musanze_arrive",
    "place": "rw_musanze",
    "at": [
      1,
      40
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer",
    "guide": "rw_musanze"
  },
  {
    "id": "rw_market_walk",
    "place": "rw_musanze",
    "at": [
      12,
      22
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_farm_view",
    "place": "rw_musanze",
    "at": [
      7,
      1
    ],
    "kind": "inspect",
    "seconds": 14.0,
    "chapter": "summer",
    "guide": "rw_farming",
    "presentationPolicy": "actionThenGuide"
  },
  {
    "id": "rw_meal_order",
    "place": "rw_musanze",
    "at": [
      -17.0,
      -16.0
    ],
    "kind": "inspect",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_meal_pay",
    "place": "rw_musanze",
    "at": [
      -17.0,
      -16.0
    ],
    "kind": "card",
    "seconds": 2.4,
    "chapter": "summer"
  },
  {
    "id": "rw_meal_pick",
    "place": "rw_musanze",
    "at": [
      -17.0,
      -20.1
    ],
    "kind": "pick",
    "seconds": 1.6,
    "chapter": "summer"
  },
  {
    "id": "rw_meal_table",
    "place": "rw_musanze",
    "at": [
      -8.0,
      -30.0
    ],
    "kind": "place",
    "seconds": 1.4,
    "chapter": "summer"
  },
  {
    "id": "rw_meal_sit",
    "place": "rw_musanze",
    "at": [
      -8.0,
      -30.0
    ],
    "kind": "sit",
    "seconds": 2.2,
    "chapter": "summer"
  },
  {
    "id": "rw_meal_eat",
    "place": "rw_musanze",
    "at": [
      -8.0,
      -30.0
    ],
    "kind": "eat",
    "seconds": 4.0,
    "chapter": "summer"
  },
  {
    "id": "rw_meal_talk",
    "place": "rw_musanze",
    "at": [
      -8.0,
      -30.0
    ],
    "kind": "inspect",
    "seconds": 0.0,
    "chapter": "summer",
    "guide": "rw_meal"
  },
  {
    "id": "rw_meal_tidy",
    "place": "rw_musanze",
    "at": [
      -8.0,
      -30.0
    ],
    "kind": "place",
    "seconds": 2.0,
    "chapter": "summer"
  },
  {
    "id": "rw_meal_stand",
    "place": "rw_musanze",
    "at": [
      -8.0,
      -30.0
    ],
    "kind": "stand",
    "seconds": 2.0,
    "chapter": "summer"
  },
  {
    "id": "rw_to_kinigi",
    "place": "rw_musanze",
    "at": [
      -9,
      -5
    ],
    "kind": "travel",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_kinigi_arrive",
    "place": "rw_kinigi",
    "at": [
      13,
      32
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer",
    "guide": "rw_cool"
  },
  {
    "id": "rw_layer",
    "place": "rw_kinigi",
    "at": [
      13,
      32
    ],
    "kind": "clothe",
    "seconds": 3.0,
    "chapter": "summer"
  },
  {
    "id": "rw_ridge_walk",
    "place": "rw_kinigi",
    "at": [
      14,
      20
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_clouds",
    "place": "rw_kinigi",
    "at": [
      6,
      17.6
    ],
    "kind": "inspect",
    "seconds": 2.0,
    "chapter": "summer",
    "guide": "rw_clouds"
  },
  {
    "id": "rw_shelter_walk",
    "place": "rw_kinigi",
    "at": [
      -12.0,
      12.0
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_shelter_view",
    "place": "rw_kinigi",
    "at": [
      -12.0,
      8.0
    ],
    "kind": "inspect",
    "seconds": 16.0,
    "chapter": "summer",
    "guide": "rw_rain",
    "presentationPolicy": "actionThenGuide"
  },
  {
    "id": "rw_shelter_leave",
    "place": "rw_kinigi",
    "at": [
      -8.0,
      -4.0
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_volcano_walk",
    "place": "rw_kinigi",
    "at": [
      2,
      -17
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_volcano_view",
    "place": "rw_kinigi",
    "at": [
      10,
      -28
    ],
    "kind": "inspect",
    "seconds": 16.0,
    "chapter": "summer",
    "guide": "rw_landscape",
    "presentationPolicy": "actionThenGuide"
  },
  {
    "id": "rw_volcano_photo",
    "place": "rw_kinigi",
    "at": [
      10,
      -28
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_return_path",
    "place": "rw_kinigi",
    "at": [
      11,
      -40
    ],
    "kind": "walk",
    "seconds": 0.0,
    "chapter": "summer"
  },
  {
    "id": "rw_return",
    "place": "rw_kinigi",
    "at": [
      11,
      -40
    ],
    "kind": "travel",
    "seconds": 0.0,
    "chapter": "summer",
    "guide": "rw_complete"
  }
];
