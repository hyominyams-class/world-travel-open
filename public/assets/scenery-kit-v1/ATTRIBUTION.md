# Scenery kit v1 — source record

The meshes are newly authored in Blender for this project. Dimensions are design values in metres, not surveyed dimensions of particular Seoul objects. Tree silhouettes are authored plant forms; the bark material is not a species identification. The collection has no business logos, baked gameplay instructions, or real operating transit signage.

## Surface inputs

- **Wood049** — ambientCG, CC0 1.0. Color, normal and roughness maps; used on benches and the litter bin. [Source](https://ambientcg.com/a/Wood049).
- **Concrete048** — ambientCG, CC0 1.0. Normal and roughness maps; used as restrained microdetail on authored cast-stone surfaces. [Source](https://ambientcg.com/a/Concrete048).
- **Rock024** — ambientCG, CC0 1.0. Color, normal and roughness maps on project-authored landscape rocks. The delivered rock shapes are not photogrammetry models. [Source](https://ambientcg.com/view?id=Rock024). Download and hashes: `data/sources/scenery-kit-v1-rock.json`.
- **Bark012** — ambientCG, CC0 1.0. Color, normal and roughness maps; used on the authored trees and shrubs. [Source](https://ambientcg.com/view?id=Bark012). Download and file hashes: `data/sources/scenery-kit-v1-bark.json`.
- **Existing Seoul turf base color** — reused from this project's prior Higgsfield grass work, with new standalone blade geometry. Source record: `data/sources/higgsfield-grass.json`. This texture is generated artwork, not a scanned lawn and not described as CC0.

ambientCG [license statement](https://docs.ambientcg.com/license/). Existing material records are in `data/processed/cc0-cafe-texture-ledger.json`. Packed runtime roughness images may be re-encoded by the glTF exporter; retain the original source files and their ledger hashes.

## 한국어

Blender에서 직접 제작한 공원·가로 에셋입니다. 치수와 식물 형태는 제작값이며 특정 실물의 실측 복원이 아닙니다. 목재·나무껍질·석재 미세 표면은 ambientCG의 CC0 재질을 사용합니다. 잔디 바닥은 기존 프로젝트의 Higgsfield 생성 질감을 재사용합니다.

## Español

Elementos de parque y calle creados en Blender. Las dimensiones y formas vegetales son decisiones de diseño, no mediciones de objetos reales. Las superficies de madera, corteza y piedra usan materiales CC0 de ambientCG. El césped reutiliza la textura generada anteriormente con Higgsfield para este proyecto.

## Delivery contract

- One asset root and one stable ID per GLB; names in `catalog.json` include Korean, English and Spanish.
- Blender Z-up, glTF Y-up; dimensions in metres. The authored front is Blender -Y, which exports to glTF +Z.
- Ground-centred placement origin. Foliage remains a separate material batch; clock hands retain their rotation pivots.
- Each `.blend` retains the editable collection plus a separate `PREVIEW_ONLY` studio. The studio is excluded from the GLB.
- LOD0 geometry only. Wind animation, automatic season switching, LOD distances, collision and game-map placement are not connected in this standalone production pass.
