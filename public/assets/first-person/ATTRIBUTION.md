# First-person hands and props — attribution

## Source and licence

The hand and forearm anatomical base, default skeleton, and vertex weights derive from MakeHuman Community `v1.3.0` bundled graphical assets. Those bundled assets are released under **CC0 1.0 Universal**.

- Repository: <https://github.com/makehumancommunity/makehuman>
- Release tag: <https://github.com/makehumancommunity/makehuman/tree/v1.3.0>
- Licence statement: <https://github.com/makehumancommunity/makehuman/blob/v1.3.0/LICENSE.md>
- Local source package and file hashes: `assets-src/first-person/ASSET_LEDGER.json`

The original MakeHuman program code has a separate AGPL licence. The application code is not bundled in this runtime asset.

## Skin material source

The hand-only skin maps are baked derivatives of **Mindfront Aksel Skin**, from the MakeHuman Community [Skins 02 asset pack](https://static.makehumancommunity.org/assets/assetpacks/skins02.html). The pack lists this natural male skin under **CC0**. Its original 2048×2048 diffuse, normal and specular maps are retained only as source assets in `assets-src/first-person/sources/skin/mindfront_aksel_skin/`; their hashes and the source archive URL are in the asset ledger.

The project applies the source maps to the retained MakeHuman body UV solely for baking, then uses a separate hand-only UV atlas in the runtime GLB. The source images are not presented as a real person's scan or identity.

## Derivative scope

`first-person.glb`, the hand-only crop, baked hand-atlas skin maps, unbranded water bottle, book, camera, umbrella, and animation clips are project-authored derivative work. They use no third-party game assets and no Higgsfield generation output.

This asset is a work in progress. It has not received final visual approval or target-device performance approval.
