# Egypt scenes and assets

Map data © OpenStreetMap contributors, Open Database Licence (ODbL) 1.0.
https://www.openstreetmap.org/copyright . Cached requests and processed landmark
footprints: `data/raw/geo/egypt/` and `data/processed/geo/egypt/`.

The three pyramid locations and footprints use that recorded geography. The
educational routes, shelter, preparation counter, Siwa demonstration farm,
Cairo streetscape and breakfast shop are authored interpretations. Generic
facades, courtyard and distant minaret are not a surveyed reconstruction or a
claim to reproduce a named building. Landmarks retain present-day surviving
forms; dimensions are documented approximations.

Six Meshy 7.1 image-to-3D outputs were generated under the project's account:
dromedary camel, date palm, olive tree, prepared dates, ful medames bowl and
baladi bread. Source tasks, input references, request parameters and service
results are retained in `assets-src/meshy/egypt-v1/`. They were normalized and
refined in Blender. The camel rig, saddle, reins, clothing, scenery, irrigation
facilities, furniture and surface tiles are authored locally.

Runtime models use shared WebP textures and lossless Meshopt geometry. Their
original 2K Meshy texture images and uncompressed deployment files are retained
in `assets-src/deployment/egypt-v1/`. Base-color WebP is quality 92; normal and
packed material maps are lossless. The original 2K PBR maps are preserved in
source. Runtime trees retain 2K color, with 1K normals and 512px packed maps;
small foods use 1K color, 512px normals and 256px packed maps. Seven
procedural PBR surface tiles contain no baked sunlight or text; generator,
seed, source hashes and map list are recorded in `reports/EGYPT_SURFACES.json`.

The player retains the supplied Seoul/Singapore female character. Ordinary
background pedestrians reuse the supplied casual-clothing man, with authored
routes and different height/speed/animation phases. They do not represent a
surveyed population. Character provenance: `../characters/ATTRIBUTION.md`.

Actual place photos shown in the field guide are separate from generated
images and 3D scenery. Complete notices and modifications:
`data/sources/egypt-photo-ledger.json` and
`../travel/field-guide/places/ATTRIBUTION.md`.

- Ricardo Liberato, “All Gizah Pyramids”, CC BY-SA 2.0.
  https://commons.wikimedia.org/wiki/File:All_Gizah_Pyramids.jpg
- Hesham Farouk Ragab, “SIWA PALMS”, CC BY-SA 4.0.
  https://commons.wikimedia.org/wiki/File:SIWA_PALMS.jpg
- Radosław Botev, “Muizz Street Cairo (1)”, CC BY 3.0 pl.
  https://commons.wikimedia.org/wiki/File:Muizz_Street_Cairo_(1).jpg

The modelling references, target scenes, book artwork and photoreal-style
Egypt food images were generated with native ImageGen; they are not camera
photographs or measured scans. Prompts, source paths and versions are in
`data/sources/egypt-imagegen-v1.json`. Actual game captures are in
`output/playwright/`; Blender comparison renders are in `output/egypt/places/`.

ERA5 reanalysis values are independently sourced for the three visit days.
They are not live observations or forecasts. The dust event is authored and
separately timed. Source requests, selected grid, retrieval and raw-data hashes:
`data/sources/egypt-weather-v1.json`.
