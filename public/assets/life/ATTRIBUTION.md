# Data and material attribution

## OpenStreetMap

© OpenStreetMap contributors. Data available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1.0/). Copyright and attribution details: [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright).

The observatory city-context source is a frozen extraction of building ways and major roads. If raw OpenStreetMap data or a derived database is distributed, retain the applicable ODbL notice and obligations.

## Terrain

Terrain derived from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), managed by Mapzen (a Linux Foundation project) in the AWS Open Data Registry, accessed 2026-09-10. The project uses resampled Terrarium elevation samples for broad terrain only. [Terrain Tiles attribution guidance](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) applies to constituent source data.

## CC0 PBR materials

Wood049, Plaster004, and Concrete048 material maps are from [ambientCG](https://ambientcg.com/) and released as [CC0 1.0 Universal](https://docs.ambientcg.com/license/). Material source records are retained in `data/processed/cc0-cafe-texture-ledger.json`.

White Maple Veneer is by Jenelle van Heerden via [Poly Haven](https://polyhaven.com/a/white_maple_veneer), released as [CC0 1.0 Universal](https://polyhaven.com/license/). The 1m material source record is retained in `data/sources/life-wood-reference-ledger.json`.

## Korean / 한국어

OpenStreetMap © OpenStreetMap contributors · ODbL 1.0. 남산타워 주변의 건물·간선도로 원천 데이터에 사용했습니다.

Terrain Tiles · Mapzen / AWS Open Data Registry. 넓은 지형 흐름을 위한 재표본 고도 데이터에 사용했습니다.

ambientCG · CC0 1.0 Universal. Wood049, Plaster004, Concrete048 PBR 재질에 사용했습니다.

Poly Haven · CC0 1.0 Universal. Jenelle van Heerden의 White Maple Veneer PBR 재질에 사용했습니다.

## Español

OpenStreetMap © OpenStreetMap contributors · ODbL 1.0. Se usó como fuente de edificios y vías principales alrededor de la Torre Namsan.

Terrain Tiles · Mapzen / AWS Open Data Registry. Se usó para datos de elevación remuestreados del relieve general.

ambientCG · CC0 1.0 Universal. Se usó para los materiales PBR Wood049, Plaster004 y Concrete048.

Poly Haven · CC0 1.0 Universal. Se usó el material PBR White Maple Veneer de Jenelle van Heerden.

## Third-person scenery and room

The game uses the standalone [scenery kit source record](../scenery-kit-v1/ATTRIBUTION.md), including ambientCG Bark012 and Rock024 and the existing generated turf artwork. The expanded room is project-authored in `tools/blender/build_third_person_apartment.py` using the existing CC0 wood, plaster and concrete maps. Dimensions are fictional game design values.


## Architecture derivatives — 2026-09-13

The architecture derivatives retain the existing OpenStreetMap-derived footprints and their attribution above. Fourteen modern context buildings use authored facade modules; the civic glass skin follows the existing authored profile. The residential prototype and three Myeongdong storefronts are fictional authored designs, not surveyed reconstructions. Original models remain preserved. Editable sources are in `assets-src/blender/architecture-quality-v1/`; scripts are in `tools/blender/` and `tools/architecture/`. Existing CC0 surface maps retain their original attribution. No new vegetation generation is included. Exact active-file hashes and validation evidence are recorded in `reports/ARCHITECTURE_B4_B6_RESULT.json`.

## Gangnam Station night scene — 2026-09-16

© OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The Gangnam exterior uses cached OSM building footprints, road centerlines, business and transport points retrieved from the official map API. Facade detail, unspecified heights/widths, lighting, shopfront placement, fictional names where names are missing, snow and Blender pedestrians are authored. This is not a surveyed reconstruction or a guarantee of current business names. The source and name ledger is maintained in `data/sources/gangnam/README.md` and the scene's `production.json`. No reference photographs are bundled as textures.


## 편의점 v2 및 2026-09-19 거리 보완

- 편의점 모델/집기/상품 기하와 주변 점포·거리 접면은 프로젝트에서 제작한 저작 디자인이다. 특정 CU/GS25 점포 또는 실제 상품의 복원이 아니다.
- 과자 포장 공통 아틀라스는 내장 Imagegen으로 생성한 무상표 그래픽이다. 목표 이미지와 CU/GS25 참고 사진은 배포용 모델/텍스처에 포함하지 않는다.
- 사진 출처와 생성 프롬프트는 저장소의 docs/CONVENIENCE_REBUILD_2026-09-19.md 및 assets-src/targets/convenience-v2/PROMPTS.md에 보관한다. 기존 OSM·CC0/PBR·인물 에셋 출처는 위 기록을 유지한다.


## 명동 frontage v2 / 카페 street v3

기존 가상 명동 거리의 배치·높이를 보존한 프로젝트 저작 건물/점포다. 실제 입점·브랜드·실측 건축 복원을 주장하지 않는다. 기존 CC0 표면 자료를 재사용하며, 한글/영어/스페인어 간판은 프로젝트 메시지 카탈로그에서 렌더한다. 편집 원본과 조명 베이크 공정은 docs/MYEONGDONG_FRONTAGE_UPGRADE.md에 기록한다.
