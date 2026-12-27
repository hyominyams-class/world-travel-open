# Rwanda journey sources

The playable space is an authored, shortened interpretation of Kigali, Musanze and Kinigi. Visitor facilities, walking routes and meals are fictional. The weather shown in the journey is authored, not a live observation.

- Map reference: © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Original requests, retrieval dates, hashes and projected geometry are retained in `data/raw/geo/rwanda` and `data/processed/geo/rwanda`.
- Backdrop terrain: Copernicus DEM GLO-30 Public DSM. © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA. Original data modified through sampling and scale reduction. [Dataset and licence](https://copernicus-dem-30m.s3.amazonaws.com/readme.html). DSM includes vegetation and buildings; the authored walking surface is separate.
- Climate classification reference: Beck et al., *High-resolution (1 km) Köppen-Geiger maps for 1901–2099 based on constrained CMIP6 projections*, Scientific Data 10, 724 (2023). [Data release v2](https://doi.org/10.6084/m9.figshare.21789074.v2), CC BY 4.0; 1991–2020 cells sampled with neighboring cells. Kigali: Aw. Musanze and Kinigi: Csb; Kinigi neighbors also include Cfb. “Highland” is the journey theme, not an invented Köppen code.
- Weather source days: Open-Meteo / Copernicus Climate Change Service / ECMWF ERA5, CC BY 4.0. The game’s rain event and values are authored separately from those reanalysis records.
- Solar direction: [NOAA General Solar Position Calculations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF), geometric approximation.

## Photographs shown with credits in the field guide

- Kigali skyline, Honeybarger, 2018: [source](https://commons.wikimedia.org/wiki/File:Kigali_skyline.jpg), CC BY-SA 4.0.
- Musanze (Ruhengeri), Andrew Moore, 2018: [source](https://commons.wikimedia.org/wiki/File:Musanze_(Ruhengeri),_2018.jpg), CC BY-SA 2.0.
- Sabyinyo seen from Kinigi, Maxime Ishmax, 2018: [source](https://commons.wikimedia.org/wiki/File:Sabyinyo_volcanoe_view_from_Kinigi_sector,_Musanze_district,_Rwanda.jpg), CC BY-SA 4.0.

The displayed photograph derivatives retain their respective licences. They are resized/converted to WebP with the full composition preserved. They document historical views, not current weather, a precise walking route, or current shop interiors.

Food/menu pictures and the country cover are AI-generated illustrations, explicitly labelled in the game. Prompts, original files, versions and hashes are recorded in `data/sources/new-map-food-*.json` and `data/sources/new-map-art-target-prompts-v1.json`. The additional garments use the existing player rig; original avatar sources are preserved. Buildings, props, surface textures and background residents are authored in the project with source scripts retained.
