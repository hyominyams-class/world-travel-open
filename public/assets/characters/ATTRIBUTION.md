# Characters

All human characters are fictional, AI-generated 3D models. None is a scan or photograph of a real person.

| Files | Made with |
|---|---|
| `player-cardigan-hair-v2.glb`, `meshy-man-casual-walk.glb` | [Meshy](https://www.meshy.ai), including the rig and animations. In the woman protagonist, the hair colour of 34,369 texture pixels was repaired; shape, rig and animations are unchanged. |
| `seoul24/` (24 pedestrians) | Design sheets by OpenAI image generation, 3D bodies, faces, hair and clothes by [Tripo](https://www.tripo3d.ai), then fitted, rigged and animated in Blender. |
| `egypt-cast/` (4 pedestrians) | Pictures and Tripo 3D models generated through [Higgsfield](https://higgsfield.ai), then fitted to the `seoul24` rigs in Blender. |
| `climate-crowd-v1/`, `new-map-residents-v1/`, `../egypt/visitors/` | Modelled by the Blender scripts in `tools/blender`. No animation files; the game moves the joints. |

The walking, standing and prop motions in `seoul24/` and `egypt-cast/` are calculated from formulas written for this project.

## Terms

- **Meshy models:** the plan used is not recorded here, so treat them as [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) with the credit "Model created with Meshy". The non-commercial condition of this repository is not added to them.
- **Everything else in this folder:** the terms in the repository's `LICENSE.md`. Say that the models are AI-generated when you share them.
- Do not use any of them to train AI models.
