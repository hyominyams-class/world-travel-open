# Singapore assets and sources

Map data © OpenStreetMap contributors, Open Database Licence (ODbL) 1.0.
https://www.openstreetmap.org/copyright

Foreground architecture, routes and material details are authored/compressed interpretations, not survey data or real navigation instructions. Source requests and height provenance: data/raw/geo/singapore and data/processed/geo/singapore.

Climate reference: Meteorological Service Singapore, Climate of Singapore and Weather Systems.
https://www.weather.gov.sg/climate-climate-of-singapore/
https://www.weather.gov.sg/learn_weather_systems/
Weather values and timing in the game are authored, compressed educational content, not observations or forecasts.

Models: seven Meshy 7.1 image-to-3D candidates generated under the project's account, then normalized, given LODs and refined in Blender. Source images and book art: built-in ImageGen. The two large trees include Blender-authored canopy leaves; the curry puff bite is a local derived mesh, not a second API generation.

Visual source credit: Crannofonix, “Merlion statue at the Merlion Park”, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Merlion_statue_at_the_Merlion_Park.jpg (shape reference used for a generated modeling image). Complete photographer/source/license notices are in data/sources/singapore-photo-ledger.json. Reference-only NParks/STB photographs are not shipped as game textures.

Source/prompts: data/sources/singapore-imagegen-ledger.json. Actual game captures are separately kept in output/singapore; generated target images are not gameplay evidence.


2026-09-26 refinements:
- Real-place photos are displayed with their photographer, source and licence in the travel field guide. Complete runtime notices: `../travel/field-guide/places/ATTRIBUTION.md`; source ledger: `data/sources/field-guide-photos.json`.
- Ornate shophouse facade: adapted with built-in ImageGen from Marcin Konsek, “2016 Singapur, Kampong Glam, Ulica Kandahar, Zdobiona fasada domu-sklepu (05)”, CC BY-SA 4.0. Source: https://commons.wikimedia.org/wiki/File:2016_Singapur,_Kampong_Glam,_Ulica_Kandahar,_Zdobiona_fasada_domu-sklepu_(05).jpg . Adapted `textures/shophouse-facade-v1.webp` is distributed under https://creativecommons.org/licenses/by-sa/4.0/ . Perspective, surrounding signs and material presentation were changed.
- The simpler facade, canopy branch and food illustrations were generated using built-in ImageGen. Prompts/versions: `data/sources/singapore-facade-simple-imagegen.json`, `singapore-foliage-imagegen.json`, `food-imagegen-ledger.json`. They are not camera photographs or measured botanical/building scans.
- Plaster004, Concrete048, Wood049 and Bark012 surface maps: ambientCG, CC0; reused from the existing documented Seoul material library. https://ambientcg.com/ . Geometry and facade articulation are authored interpretations.
