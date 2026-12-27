/**
 * Switches for the 30fps optimization plan (MAP_OPTIMIZATION_PLAN_2026_12_02,
 * "30fps 실사용 최적화 실행 계획"). Every change ships behind one flag so the
 * same build can run A/B/A and fall back without a redeploy.
 *
 * Defaults are the shipped behaviour. Overrides are read only on local QA
 * hosts (dev server, 127.0.0.1 with ?qa, or a local perf build made with
 * VITE_PERF_QA=1): `?perf=+flag,-flag` or the `seoul.perf.flags` storage key
 * with the same syntax. The URL wins. Release builds never set VITE_PERF_QA.
 */
export const perfFlagDefaults = {
 /** Phase 0: QA frame recorder and overlay. Enabled by ?perf=1 on QA hosts. */
 recorder:false,
 /** 1-0: index partial-range casters and build shade indexes in a worker for every place. */
 shadeIndexAll:true,
 /** 1-0: cast the five ground-shade footprint rays one per frame between exposure ticks. */
 shadeSpread:true,
 /** 1-1 QA only: restore the former 60fps cap of the Quality tier for comparison. */
 high60:false,
 /** 1-1 (decision 4): Performance tier lowers resolution in two steps, down to 0.70× of
  * full size, while 30fps is not held for 3s and the scene's CPU time is not the cause. */
 resolutionGuard:true,
 /** 1-5: compile every material variant (hidden meshes included) and the shadow
  * depth programs for all places before reveal; Singapore and Egypt already did. */
 prewarmAll:false,
 cafeWarm:true,
 streetWarm:true,
 /** 1-3: Quality-tier HUD panels over the 3D view drop backdrop blur for their opaque surface. */
 hudFlat:false,
 /** 1-4: cast ground-shade footprint rays on display ticks the 30fps pacer skips,
  * instead of inside rendered frames. */
 idleTicks:true,
 /** 1-5: start building ground-shade indexes during loading instead of after reveal. */
 shadeEarly:false,
 /** 1-2: apply vitals exposure two ticks per page commit and skip scene reports
  * that change nothing the HUD or quest checks read. */
 hudBatch:true,
 /** 1-3: stop the loading bar animation while the loading screen is hidden; it otherwise
  * restyles one element on the main thread every display tick during play. */
 loadingIdle:true,
 /** 1-3: while the loading screen covers play, lay out the action dock's text styles once
  * so the first action prompt does not prepare new font weights mid-walk. */
 hudWarm:true,
 /** 2-1: skip rigid casters outside each shadow cascade in every place, not only the surveyed ones. */
 shadowCullAll:true,
 /** 2-3 (decision 2): Performance tier draws one camera-following shadow map (~50m ahead)
  * instead of two cascades out to 120m. */
 shadowLite:true,
 /** 2-2: the shadow pass draws small opaque rigid casters (≤1,500 vertices) merged per 24m
  * cell regardless of material, besides the existing per-material batches. */
 shadowMerge:true,
 /** 2-4: cascaded shadows redraw the far cascade every other frame while the far slice
  * stays within 0.5% of its width in the previous layer. */
 farCascadeAlternate:true,
 /** 3-1: each background resident draws as one rigidly skinned mesh with a colour
  * palette instead of ~26 part primitives (one per part and material). */
 residentSkin:true,
 /** 3-2: a place's authored shop signs draw as one mesh over one shared, localized
  * texture instead of one mesh, material and texture per sign. */
 signAtlas:true,
 /** 3-3: Gangnam batches its static buildings like Myeongdong, in 128 m cells. */
 gangnamBatch:true,
 /** 3-1: Gangnam street walkers draw as rigid skins like background residents. */
 walkerSkin:true,
 /** 3-5: without uniform buffers a light's values stay on each shader program, so a light
  * already sent to a program in this frame is not sent again for the next draw. */
 lightBindCache:true,
 /** 3-6: static batches check their shared material once and a source's world matrix only
  * after Babylon marked it updated (same answer, less work per frame). */
 batchCheck:true,
 /** 3-7: each Myeongdong shop's single-colour meshes draw as one palette mesh (draws
  * 426 → 289 at arrival, render CPU lower in every production A/B pair). */
 buildingMerge:true,
 /** 3-8: Myeongdong's shadow pass also merges building meshes up to 20,000 vertices per cell,
  * stored compactly (12 bytes per vertex, 16 MB): shadow draws 173 → 73 at arrival. */
 cityShadowMerge:true,
 /** 3-9: a static batch also stands in for sources that list the same lights in another order
  * (Gangnam stone batches fell back to 20 single draws). */
 batchLightSet:true,
 /** 3-9: Gangnam groups the buildings left after the 128 m pass again in 384 m cells (+4 MB). */
 gangnamWideBatch:true,
 /** 3-9: the crossing's two pedestrian signals and its stripes draw as one mesh per material.
  * With the two flags above, Gangnam draws 376 → 274 and x4 render CPU 20.5–22.6 → 17.3–18.3 ms. */
 signalMerge:true,
 /** 3-10: a material skips its per-draw readiness check while nothing that check reads has
  * changed since it last passed (dirty defines, frame-bound inputs, effect, instancing). */
 readySkip:true,
 /** 3-10: static batches pick their stand-ins each frame without building sets or copying
  * the candidate list (same meshes in the same order). */
 batchProviderLite:true,
 /** 3-11: the interaction focus outline compiles under the loading screen instead of on the
  * first approach (library walk hitch 100–240 ms: one shader compile plus its code import). */
 outlineWarm:true,
 /** 3-11: the interaction line-of-sight pick stops at the first hit and is reused while the
  * player and the target stay put (up to 46 ms and ~1 MB garbage per pick in the library). */
 pickCache:true,
 /** 3-11: line of sight to an interaction target uses a triangle grid built during loading
  * instead of testing every triangle of the large merged meshes on each frame. */
 sightGrid:true,
 /** 3-11: light and shadow uniform names ("vLightData" + slot) are joined once and reused,
  * and spot/hemispheric lights send their direction without a new vector per draw, so travel
  * scenes (no uniform buffers) stop making garbage on every light bind. */
 uniformNames:true,
 /** 3-11: free the Vector3-per-vertex arrays Babylon keeps after a native pick once the travel
  * world's loading-time picks are done (library: ~1M objects from the exterior shell, a long
  * mark for every full garbage collection). */
 pickPointsRelease:true,
 /** 3-12: the travel HUD re-renders about 5 times a second while walking; reuse number/date
  * formatters and the authored weather per state, and skip re-rendering the hidden loading
  * screen and the scene's movement controls when their own props are unchanged. Same output. */
 hudLean:true,
 /** 3-12: while walking, travel sends the player's pose to the saved state every 4 s instead of
  * every second (each one re-renders the whole HUD and writes the save). Once the player stops
  * it is sent within a second as before; pause, menus and leaving the page save the live pose. */
 poseLowRate:true,
 /** 3-13: a travel save keeps its in-tab copy as the JSON text it writes (one string instead of
  * a deep copy of the whole state, which lived long enough to reach the old generation and
  * bring full collections sooner). Progress steps still save at once; stamina and other routine
  * changes save every 3 s in idle time instead of every second inside the state commit, and
  * hiding the tab saves too. */
 saveLean:true,
 /** 3-13: Babylon's per-frame scene hook lists (stages) are plain arrays instead of array-like
  * objects, so walking them per mesh and per draw no longer makes an iterator and a result object
  * per step (the largest single share of garbage while walking in the library). Same steps, same order. */
 stageArrays:true,
 /** 3-13: each movement frame lists nearby colliders without copying every collider and
  * collision ring of the place, and measures a ring's bounds once instead of every frame. */
 walkLean:true,
 /** 12-08: before the first library hub is revealed, one covered frame draws every enabled mesh
  * regardless of view, so the camera pass compiles its shaders and programs before the player
  * sees the room (they were built in the first frames after the reveal, 110–240 ms each). */
 revealWarm:true,
 /** 12-08: the first library hub waits for its two small archive models (bookcase miniature,
  * hydrangea) under the loading screen; they decoded and compiled ~1 s after the reveal. */
 revealAssets:true,
 /** 12-08: the first library hub applies the light limit Babylon's glTF loader would set on the
  * next model load (scene light count) before the reveal, so the room does not recompile and
  * relight in the first second after it appears. */
 revealLights:true,
 /** 12-08: compressed buffers under 512 KB decode in place instead of starting Babylon's meshopt
  * worker, whose start built the worker script on the main thread (44–177 ms, ~1 s after the
  * library reveal when the garden's detail levels arrive). Larger buffers still use the worker. */
 meshoptSmall:true,
 /** 12-09: first-person actions drew the avatar's own arms and hands in front of the camera.
  * That geometry is made for a distance and bent badly against held objects, so it stays hidden:
  * the held or touched object still follows the hand joint. On restores the arms for comparison. */
 firstPersonHands:false,
} as const satisfies Record<string,boolean>;

export type PerfFlag=keyof typeof perfFlagDefaults;
export type PerfFlags=Record<PerfFlag,boolean>;
export const PERF_FLAGS_STORAGE_KEY='seoul.perf.flags';

const isFlag=(value:string):value is PerfFlag=>Object.prototype.hasOwnProperty.call(perfFlagDefaults,value);

/** `+a,-b,c` → {a:true,b:false,c:true}. `1` enables the recorder. Unknown names are ignored. */
export function parsePerfFlags(text:string|null|undefined):Partial<PerfFlags>{
 const result:Partial<PerfFlags>={};
 for(const raw of (text??'').split(',')){
  const token=raw.trim();if(!token)continue;
  if(token==='1'){result.recorder=true;continue;}
  const off=token.startsWith('-'),name=token.replace(/^[+-]/,'');
  if(isFlag(name))result[name]=!off;
 }
 return result;
}

export function isPerfQaHost(location:Pick<Location,'hostname'|'search'>,dev:boolean,perfBuild=false):boolean{
 return dev||perfBuild||(location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).has('qa'));
}

export function resolvePerfFlags(input:{search:string;stored:string|null;qaHost:boolean}):PerfFlags{
 const flags:PerfFlags={...perfFlagDefaults};
 if(!input.qaHost)return flags;
 const url=new URLSearchParams(input.search).get('perf');
 return {...flags,...parsePerfFlags(input.stored),...parsePerfFlags(url)};
}

let cached:PerfFlags|undefined;
/** Flags for this page load. Changing them requires a reload so a scene never mixes paths. */
export function perfFlags():PerfFlags{
 if(cached)return cached;
 if(typeof window==='undefined')return cached={...perfFlagDefaults};
 let stored:string|null=null;
 try{stored=window.localStorage.getItem(PERF_FLAGS_STORAGE_KEY);}catch{stored=null;}
 return cached=resolvePerfFlags({search:window.location.search,stored,qaHost:isPerfQaHost(window.location,import.meta.env.DEV,import.meta.env.VITE_PERF_QA==='1')});
}
export function perfFlag(name:PerfFlag):boolean{return perfFlags()[name];}
