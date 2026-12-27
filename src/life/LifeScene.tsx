import {warmClinic} from '../travel/clinicAsset';
import {HighlandEffort} from '../travel/highlandEffort';
import {foodJourneyEnabled} from '../travel/foodJourney/availability';
import type {EngineOptions} from '@babylonjs/core/Engines/thinEngine';
import {gardenAssets,travelResource,travelModel} from './travelLite';
import {routeProgress,onGuidedTrail} from './routeProgress';
import {StormSheets} from '../travel/StormSheets';
import {FineDetailLod} from './FineDetailLod';
import {renderProfile} from './renderProfile';
import {GroundSnowDrift} from '../travel/newMaps/GroundSnowDrift';
import {solarPosition} from '../travel/newMaps/solar';
import {visitProfiles} from '../travel/newMaps/weather';
import {removeOldCafeLegs} from './cafeChairRepair';
import {loadInteriorDetails} from '../travel/interiorDetails';
import {newMapRooms} from '../travel/newMaps/rooms';
import {protectionAt,retainedRoom} from './roomVolumes';
import {NewMapScenery} from '../travel/newMaps/NewMapScenery';
import {NewMapWorld} from '../travel/newMaps/NewMapWorld';
import {inGroundShade,GroundShadeSampler,type GroundShadeQuery} from './groundShade';
import {staticShadeRay,staticCameraRay,prepareShadeInWorker,readyIndexedShade,configureShadeIndex,shadeCoverage} from './staticShadeRay';
import {cullOutsideCascade,cullOutsideShadow,isRegionalBuildingCaster,regionalBuildingShadowScope,skipQueryOnlyCasters} from './shadowCasterCulling';
import {LITE_SHADOW,liteShadowCenter} from './liteShadow';
import {StaticCascadeShadows} from './StaticCascadeShadows';
import {StaticShadowBatches} from './StaticShadowBatches';
import {ShadowOnlyBatches} from './shadowOnlyBatches';
import {alternateFarCascade} from './cascadeCadence';
import {loadSphinx} from '../travel/egypt/SphinxScenery';
import {heritageScenes} from '../travel/heritageScenes';
import {loadWorldPolish,polishSingaporePlanting} from './WorldPolish';
import {NamsanBackdrop,type NamsanBackdropSpec} from './NamsanBackdrop';
import {SingaporeArchitecture} from '../travel/singapore/SingaporeArchitecture';
import {marinaFrontage} from '../travel/singapore/MarinaFrontage';
import {cairoPotterySupports} from '../travel/egypt/CairoPotterySupports';
import { SingaporeScenery, type SingaporeAssetPlacement } from '../travel/singapore/SingaporeScenery';
import { SingaporeMaterials } from '../travel/singapore/SingaporeMaterials';
import { placeAssetUrl, isNewMapPlace, isSingaporePlace,isEgyptPlace,isOutdoorPlace } from '../travel/countries';
import {EgyptWorld} from '../travel/egypt/EgyptWorld';
import {EgyptScenery,type EgyptTree} from '../travel/egypt/EgyptScenery';
import {OriginalAlbedoCapture} from './OriginalAlbedoCapture';
import {KhufuAlbedoLod,type KhufuAlbedoLodSpec} from './KhufuAlbedoLod';
import {bindRegionalBaseColorWebp,bindRegionalGravelWebp,usesGravelTexture,type GravelWebpSpec,type RegionalBaseColorWebpSpec} from '../travel/newMaps/gravelTexture';
import {GizaPropScenery} from '../travel/egypt/GizaPropScenery';
import {attachGizaPyramidLods,type GizaPyramidLodSpec} from '../travel/egypt/GizaPyramidLods';
import type {GizaPropAsset,GizaPropPlacement} from '../travel/egypt/gizaPropPolicy';
import {NearbyResidents} from './NearbyResidents';
import {BackgroundResidents} from './BackgroundResidents';
import {backgroundCaps,backgroundLayout,crowdWardrobe,visitorWardrobe,visitorSlots} from './climateWardrobe';
import {egyptSceneryProfiles,type EgyptResidentSpec} from '../travel/egypt/sceneryProfile';
import {EgyptGroundSurface} from '../travel/egypt/EgyptGroundSurface';
import {EgyptDust} from '../travel/egypt/EgyptDust';
import type {CamelPose,MountMode} from '../travel/egypt/types';
import { activeProgress } from '../travel/state';
import {libraryLighting} from './libraryLighting';
import {Ray} from '@babylonjs/core/Culling/ray';
import {stepPlayer,playerSpeed,approachSpeed,turnMovementFactor} from './playerMovement';
import {vitalityCause,vitalityEffectStrength,vitalityPoseStrength,vitalitySpeed,vitalitySensoryPlan,vitalityRunLocked} from '../travel/comfort';
import {FatigueVision} from './FatigueVision';
import { travelColliders } from '../travel/layout';
import { inCrossing } from '../travel/crossing';
import { TravelWorld } from '../travel/TravelWorld';
import {PhotoDirector} from '../travel/PhotoDirector';
import {isTravelSeated,currentStep,hotDrinkPending,TUTORIAL_START,TUTORIAL_WALK_TARGET} from '../travel/state';
import {lapTarget} from '../travel/plazaLap';
import {pendingActivity,isPhotoMission} from '../travel/activities';
import {photoSubjects} from '../travel/photo';
import {createSquallCloth} from '../travel/singapore/SquallCloth';
import {TravelWeatherEffects} from '../travel/TravelWeatherEffects';
import {SnowSurface,snowSurfaceKind} from '../travel/SnowSurface';
import {addWindowScenery} from '../travel/WindowScenery';
import {installTravelLightBudget} from '../travel/lightingBudget';
import type { TravelSceneBridge } from '../travel/sceneContract';
import { createReadableSign } from './readableSign';
import { SignAtlas, paintSign, signTextureSize } from './signAtlas';
import { enableLightBindCache } from './lightBindCache';
import { enableReadySkip, readySkipStats } from './readySkip';
import { enableUniformNameCache } from './uniformNames';
import { enableStageArrays } from './stageArrays';
import { mergeBuildingColours } from './buildingColourMerge';
import { residentialReview } from './ResidentialReview';
import { NightRoadSurface } from './NightRoadSurface';
import { ObservatoryNightLights, observatoryNight } from './ObservatoryNightLights';
import { ObservatoryDepth } from './ObservatoryDepth';
import {ObservatoryForestLod,type ObservatoryForestLodSpec} from './ObservatoryForestLod';
import {IndexRangeLod,type IndexRangeLodSpec,type IndexRangeSidecarSpec} from './IndexRangeLod';
import { CityWindowLight } from './CityWindowLight';
import { GangnamStreetLife } from './GangnamStreetLife';
import { gangnamNightLighting, gangnamLightingMinute } from './gangnamNight';
import { buildSpaceDetails } from './SpaceDetails';
import { rebuildLibraryShelfBooks } from './LibraryShelfBooks';
import { decodeSmallMeshoptInPlace } from './meshoptSmallDecode';
import { createSnow } from './GangnamWorld';
import {reduceGangnamBuildingNames} from './gangnamSignDensity';
import {GangnamFarArchitecture,type GangnamFarArchitectureSpec} from './GangnamFarArchitecture';
import {EnabledMeshRoster} from './EnabledMeshRoster';
import {SnowAccumulation} from '../travel/SnowAccumulation';
import { LibraryExterior } from './LibraryExterior';
import { LifeMoveControls, LifeMoveControlsPlain, type MoveInput } from './LifeMoveControls';
import { RouteGuide } from './RouteGuide';
import { sampleScenicShot, scenicSequences, scenicDuration, duskMinute } from './cinematics';
import type { CinematicId } from './journeyScenario';
import { atmosphereFragment } from './atmosphere';
import { JourneyProps } from './JourneyProps';
import { useEffect, useRef, useState } from 'react';
import { Engine } from '@babylonjs/core/Engines/engine';
import '@babylonjs/core/Engines/AbstractEngine/abstractEngine.timeQuery';
import '@babylonjs/core/Engines/Extensions/engine.query';
import { getStateObject } from '@babylonjs/core/Engines/thinEngine.functions';
import { Scene } from '@babylonjs/core/scene';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import {configureKtx2,canUseKtx2Image,registerSceneKtx2Alias} from './ktx2';
import {loadIrradianceBake} from './irradianceBakes';
import type {AuthoredIrradianceBakeVariant} from './irradianceBakeAssets';
import {loadFoliageAtlas} from './foliageAtlases';
import {regionalFoliageAtlas} from './foliageAtlasAssets';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { SSRRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssrRenderingPipeline';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import '@babylonjs/core/Culling/ray';
import '@babylonjs/loaders/glTF';
import { useLocale, translate, type MessageKey } from '../i18n';
import { moveWithSliding } from '../world/cityhallGeometry';
import { findApproachRoute, findRoute, getDestination, groundHeight, type NavWorld } from './navigation';
import { bookColors, stageView, type LifeState, type Place, type Pose } from './state';
import { ThirdPersonPlayer, cameraMovement } from './ThirdPersonPlayer';
import { thirdPersonWorld, resolvePlayerSpawn, resolveSavedPlayerPose } from './thirdPersonWorld';
import { SceneryKit } from './SceneryKit';
import type {SceneryIndexLodFamily} from './SceneryMeshLods';
import { libraryGardenBackdrop, type SceneryId } from './sceneryLayout';
import { PedestrianCrowd } from './PedestrianCrowd';
import { architectureCameras, architectureReview } from './architectureReview';
import { OutdoorEnvironment } from './outdoorEnvironment';
import {outdoorEnvironmentAssets} from './outdoorEnvironmentAssets';
import {graphicsBudget,renderPixelRatio,type GraphicsQuality} from './graphicsQuality';
import {ResolutionGuard} from './resolutionGuard';
import {createColdBreath} from '../travel/ColdBreath';
import {MovementKeys} from './movementKeys';
import {FramePacer,pacedFrameRequester} from './framePacing';
import { ArchitectureKit, type ArchitectureAsset } from './ArchitectureKit';
import { configureExteriorCulling } from './exteriorMaterials';
import { cityhallCameraColliders, indoorCameraColliders, foliageCameraColliders, forestBarkCameraMeshes } from './cameraCollision';
import type { PlayerAvatarId } from './playerAvatar';

import { lifeWeather, previewWeatherFrame } from './weather';
import {createWeatherMeterReadout} from './weatherMeterReadout';
import {prepareWorldMeshVisibility} from './worldMeshVisibility';
import {prepareMaterialLightingTargets} from './materialLightingTargets';
import { RunInput, movementSpeed } from './locomotion';
import { SurfaceWeather, rainSurfaces, isRainSheltered } from './surfaceWeather';
import { interactionForMesh, interactionLabel, type WorldInteraction } from './worldInteraction';
import { perfFlag } from './perfFlags';
import { attachPerfRecorder } from './perfRecorder';

export interface LifeControls {
  /** While renderCovered holds the main scene, draw the room on the same GPU context. */
  createClinicScene?():Scene;
  canPrefetchKtx2?(url:string):boolean;
  capturePhoto?():Promise<Blob>;
  interact():boolean; view(id:string):void; focusDestination():void; capture():Promise<Blob>; getPose():Pose; getMountedState?():{pose:CamelPose;mode:MountMode}|undefined; zoom(delta:number):void; recenter():void;
}
export interface LifeReadout {crossingClear?:boolean;position:number[];yaw:number;distance:number;near:boolean;route:number[][];fps:number;ready:boolean;settled?:boolean;stage?:LifeState['stage'];map?:NavWorld;meterAnchor?:number[];destinationAnchor?:{id:string;x:number;y:number;front:boolean;bearing?:number}}
interface Props {
  travel?:TravelSceneBridge;
  onSettingsRequest?():void;
  quality:GraphicsQuality;avatar:PlayerAvatarId;place:Place;state:LifeState;preview:boolean;view?:string;timeOverride?:number;
  seasonOverride?:'summer'|'autumn'|'winter';weatherOverride?:'clear'|'rain';paused:boolean;
  /** An opaque UI owns the viewport; retain the scene without submitting hidden frames. */
  renderCovered?:boolean;
  cinematic?:CinematicId; onCinematicProgress?(id:CinematicId,seconds:number):void; onCinematicEnd?(id:CinematicId):void; onLoadError?():void; onInteract?():void; onReady(controls:LifeControls):void;onReadout(value:LifeReadout):void;onEnter():void;onMeter():void;onPose(pose:Pose):void;onWorldAction(action:WorldInteraction):void;
}
type View={id:string;position:number[];target:number[];fov?:number};
interface PlaceMeta extends Partial<NavWorld> {
  ktx2?:{version:number};
  exactTopology?:{sourceUrl:string;url:string};
  gravelWebp?:GravelWebpSpec;
  regionalBaseColorWebp?:RegionalBaseColorWebpSpec;
  khufuTextureLod?:KhufuAlbedoLodSpec;
  egyptTrees?:EgyptTree[];
  egyptResidents?:EgyptResidentSpec[];
  gizaPropAssets?:GizaPropAsset[];gizaProps?:GizaPropPlacement[];pyramidLods?:GizaPyramidLodSpec;
  heroAssets?:SingaporeAssetPlacement[];
  shopSigns?:{position:number[];kind:string}[];
  weather?:import('../travel/TravelWeatherEffects').WeatherGeometry;

  interiorRevision?:string;
  restExteriorLod?:{sourceUrl:string;sourceSha256:string;url:string;sha256:string;triangles:number};
  nightBake?:{texture:string;scale:number;version:number};
  frontageBake?:{texture:string;scale:number;variants?:AuthoredIrradianceBakeVariant};
  facadeTextures?:{stone:string;plaster:string};
  signatureBake?:{texture:string;scale:number;version:number};
  architectureBake?:{texture:string;scale:number;version:number};
  facadeBake?:{texture:string;scale:number;version:number};
  backdrop?:NamsanBackdropSpec;sceneryAssets?:Partial<Record<SceneryId,string>>;sceneryLods?:Partial<Record<SceneryId,string>>;architectureAssets?:ArchitectureAsset[];id:Place;glb:string;cityGlb?:string;cityForestLod?:ObservatoryForestLodSpec;cityForestIndexLod?:IndexRangeSidecarSpec;roomLod?:IndexRangeLodSpec;roomIndexLod?:IndexRangeSidecarSpec;windowLod?:IndexRangeLodSpec;windowIndexLod?:IndexRangeSidecarSpec;farArchitecture?:GangnamFarArchitectureSpec;lightmap?:string;views?:View[];viewpoints?:View[];spawn?:number[];lookAt?:number[];
  sceneryIndexLods?:Partial<Record<SceneryId,SceneryIndexLodFamily>>;
  cameraBuildingHeights?:Record<string,number>;
  billboardLights?:{position:number[];target:number[];range:number;intensity:number;color:number[]}[];
  lights?:{position:number[];target?:number[];range?:number;intensity:number;color:number[]}[];
  bounds?:number[];signs?:{position:number[];key:MessageKey;side:number;width?:number;height?:number;color?:string;background?:string;font?:'serif'|'sans';weight?:number}[];
  meterPosition?:number[];windowPlaneZ?:number;windowWidth?:number;
}
const outdoors = (p:Place) => isOutdoorPlace(p);
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const vec=(p:number[])=>Vector3.FromArray(p);
const colour=(hex:string)=>Color3.FromHexString(hex);
const smooth=(v:number)=>v*v*(3-2*v);
Effect.ShadersStore.lifeAtmosphereVertexShader=`precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 direction;void main(){direction=position;gl_Position=worldViewProjection*vec4(position,1.0);}`;
Effect.ShadersStore.lifeAtmosphereFragmentShader=atmosphereFragment;
/** Irradiance is illumination, so apply the surface albedo before adding it to PBR radiance. */
class InteriorIrradiance extends MaterialPluginBase {
  constructor(material:PBRMaterial){super(material,'InteriorIrradiance',200,{});this._enable(true);}
  getCustomCode(shaderType:string){return shaderType==='fragment'?{'CUSTOM_FRAGMENT_BEFORE_FOG':`\n#if defined(LIGHTMAP) && !defined(USELIGHTMAPASSHADOWMAP)\nfinalColor.rgb += lightmapColor.rgb * (surfaceAlbedo - vec3(1.0));\n#endif\n`}:null;}
}

export default function LifeScene(props:Props) {
  const {locale,t}=useLocale();
  const canvas=useRef<HTMLCanvasElement>(null),latest=useRef(props),language=useRef(locale),pad=useRef(new MovementKeys());
  const weatherFor=(state:LifeState)=>latest.current.travel?.weather??lifeWeather(state);
  latest.current=props;language.current=locale;
  const stick=useRef({x:0,y:0});
  const requestLookLock=useRef<(()=>void)|null>(null);
  const runInput=useRef(new RunInput()),clearInput=useRef<(()=>void)|null>(null);
  const [running,setRunning]=useState(false);
  const [moveInput]=useState<MoveInput>(()=>({pad,clear:clearInput,move:(x,y)=>{stick.current={x,y};},
    blocked:()=>!!(latest.current.travel?.request||latest.current.paused||latest.current.cinematic),
    toggleRun:()=>{runInput.current.toggle();setRunning(runInput.current.running);}}));
  const [focusedObject,setFocusedObject]=useState<MessageKey|null>(null);
  useEffect(()=>{clearInput.current?.();},[props.travel?.mobileHud,props.paused,props.cinematic,props.state.scenario,props.state.stage,props.preview,props.view,props.travel?.photo,Boolean(props.travel?.request)]);
  const controlsRef=useRef<LifeControls|null>(null),redraw=useRef<(()=>void)|null>(null);
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading'),[retry,setRetry]=useState(0);
  useEffect(()=>redraw.current?.(),[locale]);
  useEffect(()=>{if(status==='ready'&&!props.paused&&!props.cinematic&&!props.preview&&!props.travel?.photo&&!props.travel?.request)requestLookLock.current?.();},[status,props.travel?.mobileHud,props.paused,props.cinematic,props.preview,props.travel?.photo,Boolean(props.travel?.request),props.state.stage,props.state.scenario]);
  useEffect(()=>{if(!props.preview)return;const id=props.view??stageView[props.state.stage];if(id)controlsRef.current?.view(id);},[props.view,props.state.stage]);
  const firstPerson = !props.preview && Boolean(props.travel || props.onSettingsRequest) &&
    !(import.meta.env.DEV && new URLSearchParams(location.search).get('thirdPerson') === '1');
  useEffect(()=>{
    const el=canvas.current!;let dead=false,engine:Engine|undefined,scene:Scene|undefined,observer:ResizeObserver|undefined;
    const residentialQa=import.meta.env.DEV&&new URLSearchParams(location.search).has('residentialQa');
    const review=architectureReview(location.search,import.meta.env.DEV,props.preview,props.place);
    const streetShots:Record<string,{position:number[];target:number[]}>= {
      frontage:{position:[-24,2.2,-115],target:[7,11,-88]},
      boulevard:{position:[-40,2,-105],target:[-70,5,-190]},
      opposite:{position:[-24,2.2,-65],target:[-65,13,-62]},
      facadeGlass:{position:[-36,3,-128],target:[4,17,-94]},
      facadeStone:{position:[-44,3,-110],target:[-78,17,-75]},
      facadeClose:{position:[-27,2.8,-84],target:[-6,12,-94]},
      architectureEntrance:{position:[-27,2.4,163],target:[-8,4.8,158]},
      architectureOffice:{position:[-43,3,130],target:[-14,18,114]},
      signatureCrossing:{position:[37,3,-32],target:[-75,39,-4]},
      signatureGT:{position:[-147,3,55],target:[-148,55,-1]},
      signatureSamsung:{position:[38,4,23],target:[-120,105,165]},
      mediaClose:{position:[35,8,35],target:[72,43,35]},
      signatureMijin:{position:[4,3,10],target:[84,35,30]},
      towerApartment:{position:[-35,4,145],target:[0,24,160]},
      towerSkyline:{position:[-35,5,-80],target:[-85,30,-180]},
    };
    const myeongdongShots:Record<string,{position:number[];target:number[]}>={
      entrance:{position:[0,1.65,36],target:[-.6,3.5,10]},
      reverse:{position:[0,1.65,-13],target:[.5,3.7,18]},
      shops:{position:[1.8,1.65,27],target:[-4.7,4.5,20]},
      cafe:{position:[-1.8,1.65,18],target:[5.1,3.0,13]},
      upper:{position:[-1,2.1,32],target:[5.0,10,22]},
    };
    const residentialCamera=residentialReview(location.search,import.meta.env.DEV,props.preview,props.place);
    const streetShot=residentialCamera??(import.meta.env.DEV&&props.preview
      ?(props.place==='gangnam'?streetShots:props.place==='myeongdong'?myeongdongShots:{})[new URLSearchParams(location.search).get('streetShot')??'']:undefined);
    let camera:UniversalCamera|undefined,controls:LifeControls|undefined,world:NavWorld|undefined,near=false,renderReady=false;
    let last=performance.now();
    const keys=new MovementKeys();let pointer:number|null=null,lx=0,ly=0,dragDistance=0,wasPointerLocked=false,lockUnavailable=false,unlockRequested=false,automaticLock=true;
    let settlingUntil=0,elapsed=0,poseChanged=false,runBlend=0;
    let newMapScenery:NewMapScenery|undefined;
    let serving:import('../travel/foodJourney/props').ServingProp|undefined;
    let servingToken:number|undefined;
    let dishes:AbstractMesh[]|undefined;
    let travelWorld:TravelWorld|EgyptWorld|NewMapWorld|undefined;let namsanBackdrop:NamsanBackdrop|undefined;
    let photoDirector:PhotoDirector|undefined;
    let player:ThirdPersonPlayer|undefined,scenery:SceneryKit|undefined,journeyProps:JourneyProps|undefined;
    let nearbyResidents:NearbyResidents|undefined;let crowd:PedestrianCrowd|undefined;let backgroundResidents:BackgroundResidents|undefined;let streetLife:GangnamStreetLife|undefined;let farArchitecture:GangnamFarArchitecture|undefined;let enabledMeshRoster:EnabledMeshRoster|undefined;let architecture:ArchitectureKit|undefined;
    let gizaProps:GizaPropScenery|undefined;
    const cameraOccluders=new Set<number>();
    const pickableWorld=new Set<Mesh['uniqueId']>();
    let hover:{x:number;y:number}|null=null;
    const pickAction=(x:number,y:number):WorldInteraction|null=>{
      if(latest.current.travel||!scene||!renderReady||(latest.current.paused||!!latest.current.cinematic)||latest.current.preview||elapsed<settlingUntil)return null;
      // Include opaque occluders, not just targets, so a wall cannot be clicked through.
      const hit=scene.pick(x,y,m=>pickableWorld.has(m.uniqueId)&&m.isEnabled()&&m.isVisible&&m.visibility>.5&&!m.material?.needAlphaBlending());
      return hit?.hit&&hit.pickedMesh&&hit.pickedPoint&&player&&Vector3.Distance(hit.pickedPoint,player.position.add(new Vector3(0,1,0)))<=3.5?interactionForMesh(hit.pickedMesh.name,latest.current.state.stage):null;
    };
    const fixed=!outdoors(props.place);
    setStatus('loading');setFocusedObject(null);controlsRef.current=null;
    latest.current.onReadout({position:[0,0,0],yaw:0,distance:0,near:false,route:[],fps:0,ready:false});
    const actionInputLocked=()=>!!latest.current.travel?.request||!!travelWorld?.cameraLocked;
    const orbit=(dx:number,dy:number)=>{
      if(!player)return;
      const yaw=player.yaw,pitch=player.pitch;player.orbit(dx,dy);
      latest.current.travel?.onLookSample?.(player.yaw-yaw,player.pitch-pitch);
    };
    const clear=()=>{last=performance.now();stick.current={x:0,y:0};keys.clear();pad.current.clear();pointer=null;runInput.current.clear();setRunning(false);runBlend=0;if(document.pointerLockElement===el){unlockRequested=true;document.exitPointerLock();}};
    clearInput.current=clear;
    const settingsRequest=()=>{if(latest.current.travel)latest.current.travel.onSettingsRequest?.();else latest.current.onSettingsRequest?.();};
    const canLock=()=>!latest.current.travel?.mobileHud&&!!(latest.current.travel||latest.current.onSettingsRequest)&&!latest.current.preview&&!latest.current.travel?.photo&&!latest.current.paused&&!latest.current.cinematic&&!actionInputLocked()&&renderReady&&matchMedia('(hover: hover) and (pointer: fine)').matches&&typeof el.requestPointerLock==='function';
    requestLookLock.current=()=>{
      if(!canLock()||document.pointerLockElement===el)return;
      // A direct URL may lack activation; the canvas click remains a retry.
      automaticLock=true;
      try{el.requestPointerLock()?.catch(()=>{});}catch{/* Drag remains available. */}
    };
    const down=(e:PointerEvent)=>{
      if(pointer!==null||e.button!==0||actionInputLocked()||(latest.current.paused||!!latest.current.cinematic)||!renderReady)return;
      el.focus({preventScroll:true});
      if(e.pointerType==='mouse'&&canLock()&&!lockUnavailable){
        if(document.pointerLockElement===el)return;
        automaticLock=false;
        try{const request=el.requestPointerLock();request?.catch(()=>{lockUnavailable=true;});}catch{lockUnavailable=true;}
        if(!lockUnavailable)return;
      }
      pointer=e.pointerId;dragDistance=0;lx=e.clientX;ly=e.clientY;el.setPointerCapture(e.pointerId);
    };
    const move=(e:PointerEvent)=>{
      const rect=el.getBoundingClientRect();hover={x:e.clientX-rect.left,y:e.clientY-rect.top};
      if(document.pointerLockElement===el){
        hover={x:el.clientWidth/2,y:el.clientHeight/2};
        if(!actionInputLocked()&&!latest.current.paused&&!latest.current.cinematic&&!latest.current.travel?.photo){orbit(e.movementX*.5,e.movementY*.5);poseChanged=true;}
        return;
      }
      if(pointer!==e.pointerId||actionInputLocked()||(latest.current.paused||!!latest.current.cinematic))return;
      dragDistance+=Math.abs(e.clientX-lx)+Math.abs(e.clientY-ly);if(latest.current.travel?.photo)photoDirector?.rotate(e.clientX-lx,e.clientY-ly);else {const sensitivity=e.pointerType==='mouse'?.5:1;orbit((e.clientX-lx)*sensitivity,(e.clientY-ly)*sensitivity);}
      lx=e.clientX;ly=e.clientY;poseChanged=true;
    };
    const up=(e:PointerEvent)=>{if(document.pointerLockElement===el&&!latest.current.travel){const action=pickAction(el.clientWidth/2,el.clientHeight/2);if(action)latest.current.onWorldAction(action);return;}if(pointer!==e.pointerId)return;pointer=null;if(dragDistance<6){const rect=el.getBoundingClientRect();const action=pickAction(e.clientX-rect.left,e.clientY-rect.top);if(action)latest.current.onWorldAction(action);}if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);};
    const cancelPointer=(e:PointerEvent)=>{if(pointer===e.pointerId)pointer=null;};
    const pointerLockChange=()=>{
      if(document.pointerLockElement===el){
        wasPointerLocked=true;unlockRequested=false;
        if(dead||latest.current.paused||latest.current.travel?.photo){clear();return;}
        pointer=null;hover={x:el.clientWidth/2,y:el.clientHeight/2};latest.current.travel?.onLookLockChange?.(true);
      }else if(wasPointerLocked){
        wasPointerLocked=false;const userReleased=!unlockRequested&&!dead&&!document.hidden&&document.hasFocus();unlockRequested=false;
        clear();latest.current.travel?.onLookLockChange?.(false);
        // Some browsers consume Esc themselves and only report the released lock.
        if(userReleased)settingsRequest();
      }
    };
    const pointerLockError=()=>{if(!automaticLock)lockUnavailable=true;};
    const releaseLockedPointer=(e:KeyboardEvent)=>{if(e.key==='Escape'&&document.pointerLockElement===el){e.preventDefault();e.stopPropagation();clear();settingsRequest();}};
    const keydown=(e:KeyboardEvent)=>{
      if(e.metaKey||e.ctrlKey||e.altKey)return;
      const k=({KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',KeyC:'c'} as Record<string,string>)[e.code]??e.key.toLowerCase();
      const travel=latest.current.travel;
      // The new maps hold a table shot between seated actions. Keep the camera
      // locked while letting the player use the next interaction from the chair.
      const atNewMapTable=k==='e'&&travelWorld instanceof NewMapWorld&&!travelWorld.busy&&!!travel&&!travel.request&&isTravelSeated(travel.state);
      if((e.target instanceof HTMLElement&&!!e.target.closest('input,select,textarea,[contenteditable=true],dialog'))||(actionInputLocked()&&!atNewMapTable)||(latest.current.paused||!!latest.current.cinematic)||!renderReady)return;
      if(latest.current.travel?.photo){if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e','shift','c'].includes(k))e.preventDefault();if(k==='arrowleft')photoDirector?.rotate(-12,0);if(k==='arrowright')photoDirector?.rotate(12,0);if(k==='arrowup')photoDirector?.rotate(0,-12);if(k==='arrowdown')photoDirector?.rotate(0,12);return;}
      if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){keys.add(k);e.preventDefault();}
      if(k==='shift'){if(travelWorld instanceof EgyptWorld&&travelWorld.riding||!(latest.current.travel?vitalityRunLocked(activeProgress(latest.current.travel.state).vitals):false)){runInput.current.shift(true);setRunning(runInput.current.running);}e.preventDefault();}
      if(k==='e'&&!e.repeat&&!latest.current.preview){e.preventDefault();latest.current.onInteract?.();}
      if(k==='c'&&!e.repeat){player!.yaw=-player!.root.rotation.y;poseChanged=true;e.preventDefault();}
      if(k==='escape')clear();
    };
    const keyup=(e:KeyboardEvent)=>{keys.delete(({KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d'} as Record<string,string>)[e.code]??e.key.toLowerCase());if(e.key==='Shift'){runInput.current.shift(false);setRunning(runInput.current.running);}};
    const wheel=(e:WheelEvent)=>{if(firstPerson||actionInputLocked()||!renderReady||(latest.current.paused||!!latest.current.cinematic))return;e.preventDefault();if(!latest.current.travel?.photo)player?.zoom(Math.max(-.7,Math.min(.7,e.deltaY*.006)));};
    const contextLost=(e:Event)=>{e.preventDefault();clear();setStatus('error');};
    window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);window.addEventListener('blur',clear);document.addEventListener('visibilitychange',clear);
    document.addEventListener('pointerlockchange',pointerLockChange);document.addEventListener('pointerlockerror',pointerLockError);document.addEventListener('keydown',releaseLockedPointer,true);
    el.addEventListener('blur',clear);el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',cancelPointer);el.addEventListener('lostpointercapture',cancelPointer);el.addEventListener('webglcontextlost',contextLost);el.addEventListener('wheel',wheel,{passive:false});
    const run=async()=>{
      try {
        const residentialCandidate=import.meta.env.DEV&&props.preview&&new URLSearchParams(location.search).get('residentialCandidate')==='1'&&['gangnam','apartment'].includes(props.place);
        const url=residentialCandidate?`/assets/life/residential-v1/${props.place}.json`:placeAssetUrl(props.place);
        const res=await fetch(url);if(!res.ok)throw Error('metadata');const meta:PlaceMeta=await res.json();if(dead)return;

        engine=new Engine(el,true,{preserveDrawingBuffer:true,stencil:true,adaptToDeviceRatio:false});
        // Isolate the travel material plugins from driver-specific UBO layout/cache failures.
        if(props.travel){engine.disableUniformBuffers=true;getStateObject(engine._gl).disableParallelShaderCompile=true;}
        engine.renderEvenInBackground=false;
        // Both tiers hold 30fps; ?perf=+high60 restores the old Quality cap for QA comparison only.
        const frameRate=(quality:GraphicsQuality)=>quality==='high'&&perfFlag('high60')?60:graphicsBudget[quality].maxFps;
        engine.maxFPS=frameRate(props.quality);
        // Reserve the extra outdoor shadow pass within a bounded pixel budget.
        engine.setHardwareScalingLevel(1/renderPixelRatio(props.quality,devicePixelRatio));
        // 3-13 (`stageArrays`): scene hook lists as plain arrays, so walking them each draw makes no garbage.
        if(perfFlag('stageArrays'))enableStageArrays();
        scene=new Scene(engine);scene.useRightHandedSystem=true;scene.skipPointerMovePicking=true;
        if(props.travel)installTravelLightBudget(scene);
        if(props.travel&&perfFlag('lightBindCache'))enableLightBindCache(scene);
        // 3-11 (`uniformNames`): before any light exists, so every light uniform buffer picks up the cached setters.
        if(props.travel&&perfFlag('uniformNames'))enableUniformNameCache();
        // 3-10 (`readySkip`): skip the per-draw readiness check while nothing it reads has changed.
        if(props.travel&&perfFlag('readySkip'))enableReadySkip(scene);
        // QA hosts only (?perf=1): frame intervals, CPU/GPU and draw calls by pass.
        const perfRecorder=perfFlag('recorder')?attachPerfRecorder(scene,{place:props.place,quality:()=>latest.current.quality,active:()=>renderReady&&!latest.current.paused&&!document.hidden&&!latest.current.renderCovered}):undefined;
        if(perfRecorder)scene.onDisposeObservable.add(()=>perfRecorder.dispose());
        if((import.meta.env.DEV||new URLSearchParams(location.search).has('metrics'))&&(props.place==='gangnam'||location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).has('qa'))){
          const instrument=new SceneInstrumentation(scene),frameTimes:number[]=[];let frameCount=0;
          engine.captureGPUFrameTime(true);
          scene.onAfterRenderObservable.add(()=>{
            frameTimes.push(engine!.getDeltaTime());if(frameTimes.length>180)frameTimes.shift();
            if(++frameCount%30===0){const sorted=[...frameTimes].sort((a,b)=>a-b);el.dataset.renderStats=JSON.stringify({fps:engine!.getFps(),medianFps:1000/sorted[Math.floor((sorted.length-1)*.5)],p95ms:sorted[Math.floor((sorted.length-1)*.95)],gpuMs:engine!.getGPUFrameTimeCounter().lastSecAverage/1e6,drawCalls:instrument.drawCallsCounter.current,activeIndices:scene!.getActiveIndices(),width:engine!.getRenderWidth(),height:engine!.getRenderHeight(),samples:frameTimes.length});}
          });
          scene.onDisposeObservable.add(()=>{engine?.captureGPUFrameTime(false);instrument.dispose();delete el.dataset.renderStats;});
        }
        scene.imageProcessingConfiguration.toneMappingEnabled=true;
        scene.imageProcessingConfiguration.toneMappingType=ImageProcessingConfiguration.TONEMAPPING_ACES;
        scene.imageProcessingConfiguration.exposure=1.06;scene.imageProcessingConfiguration.contrast=1.06;
        const lightingVariant=review?.lighting??'C';
        const egyptProfile=egyptSceneryProfiles[props.place];
        const environmentAssets=lightingVariant!=='A'?outdoorEnvironmentAssets(props.place):undefined;
        // Start decoder verification while the authored environment maps load.
        const ktx2Ready=configureKtx2(engine,meta.ktx2?.version===1);
        const outdoorEnvironment=environmentAssets?await OutdoorEnvironment.create(scene,environmentAssets):undefined;
        if(egyptProfile)scene.imageProcessingConfiguration.exposure=egyptProfile.exposure;
        if(dead){outdoorEnvironment?.dispose();return;}
        scene.environmentTexture=outdoorEnvironment?.maps[0]??new CubeTexture('/assets/cityhall/environment/sky',scene,['_px.jpg','_py.jpg','_pz.jpg','_nx.jpg','_ny.jpg','_nz.jpg']);
        scene.environmentIntensity=fixed?.42:.7;
        scene.fogMode=Scene.FOGMODE_EXP2;
        const hemi=new HemisphericLight('Daylight bounce',new Vector3(0,1,0),scene);hemi.diffuse=new Color3(.86,.92,1);hemi.groundColor=new Color3(.41,.36,.29);
        const sun=new DirectionalLight('Sun through windows',new Vector3(.55,-.72,.3).normalize(),scene);
        sun.shadowMinZ=.1;sun.shadowMaxZ=fixed?80:450;sun.autoCalcShadowZBounds=false;
        // Auto extents previously replaced these bounds with the entire ~1 km city.
        sun.autoUpdateExtends=false;
        // The travel library hub keeps one cached, world-anchored shadow map for the room and courtyard.
        const cachedShadowPlace=props.place==='cityhall'||(props.place==='library'&&!!props.travel);
        const shadowSpan=props.place==='cityhall'?220:fixed?props.place==='observatory'?16:props.place==='library'?(props.travel?10.5:9):props.place==='cafe'?8:14:90;
        sun.orthoLeft=-shadowSpan;sun.orthoRight=shadowSpan;sun.orthoTop=shadowSpan;sun.orthoBottom=-shadowSpan;
        camera=new UniversalCamera(firstPerson?'First person camera':'Third person camera',new Vector3(0,1.45,0),scene);camera.minZ=.045;camera.maxZ=props.place==='observatory'?20000:1500;camera.fov=.82;scene.activeCamera=camera;
        let activeQuality:GraphicsQuality=residentialQa?'standard':review?.quality??props.quality;
        // Travel uses authored irradiance, shadows, and contact geometry. The
        // SSAO MRT pass produced invalid WebGL outputs across scene changes.
        const skipTravelContact=!!props.travel;
        const regionalCasters=props.travel&&!props.preview?regionalBuildingShadowScope(props.place):undefined;
        const profileFor=(quality:GraphicsQuality,cascaded=false)=>renderProfile(props.place,quality,{travel:!!props.travel,fixed,width:el.clientWidth,cascaded});
        const shadowMapSize=(quality:GraphicsQuality,cascaded:boolean)=>profileFor(quality,cascaded).shadowSize;
        const shadowFilterQuality=(_quality:GraphicsQuality)=>ShadowGenerator.QUALITY_MEDIUM;
        // 2-3 (`shadowLite`): the Performance tier follows the camera with one shadow map.
        const liteShadows=(quality:GraphicsQuality)=>quality==='standard'&&props.place!=='cityhall'&&!fixed&&perfFlag('shadowLite');
        // Cached Seoul scenery must use a world-fixed projection.
        const cascadedFor=(quality:GraphicsQuality)=>props.place!=='cityhall'&&!fixed&&CascadedShadowGenerator.IsSupported&&!liteShadows(quality);
        // Keep the coverage and texel snapping in sync on shadow-heavy travel maps.
        const liteSize=props.travel&&(props.place.startsWith('sg_')||props.place==='ru_tiksi_town'||props.place==='gangnam'||props.place==='myeongdong')?1024:LITE_SHADOW.size;
        const shadowSizeFor=(quality:GraphicsQuality)=>liteShadows(quality)?liteSize:shadowMapSize(quality,cascadedFor(quality));
        let liteActive=false;
        let farCascade:ReturnType<typeof alternateFarCascade>|undefined;
        const createShadows=(quality:GraphicsQuality):ShadowGenerator=>{
          const cascaded=cascadedFor(quality),lite=liteShadows(quality);
          const size=shadowSizeFor(quality);
          liteActive=lite;
          const span=lite?LITE_SHADOW.span:shadowSpan;
          sun.orthoLeft=-span;sun.orthoRight=span;sun.orthoTop=span;sun.orthoBottom=-span;
          const result=cascaded
            ?props.place==='sg_rainforest'||props.place==='sg_kampong'?new StaticCascadeShadows(size,sun):new CascadedShadowGenerator(size,sun)
            :new ShadowGenerator(size,sun);
          if(result instanceof CascadedShadowGenerator){result.numCascades=2;result.shadowMaxZ=120;result.lambda=.72;result.stabilizeCascades=true;result.cascadeBlendPercentage=.15;result.depthClamp=true;result.freezeShadowCastersBoundingInfo=false;}
          result.usePercentageCloserFiltering=true;result.filteringQuality=shadowFilterQuality(quality);
          result.bias=result instanceof CascadedShadowGenerator?(props.place==='cityhall'?.006:.003):.00008;
          result.normalBias=fixed?.008:.04;
          // StaticCascadeShadows skips query-only copies itself; the single map must too.
          if(!(result instanceof StaticCascadeShadows))skipQueryOnlyCasters(result);
          if(lite){result.frustumEdgeFalloff=LITE_SHADOW.edgeFalloff;cullOutsideShadow(result);}
          else if(result instanceof CascadedShadowGenerator){
            // 2-1 (`shadowCullAll`): skip rigid casters outside each cascade in every place.
            if(perfFlag('shadowCullAll'))cullOutsideCascade(result);
            else if(regionalCasters)cullOutsideCascade(result,regionalCasters);
            else if(props.place==='sg_marina'||props.place==='sg_kampong')cullOutsideCascade(result);
            // 2-4 (`farCascadeAlternate`): the far cascade redraws every other frame.
            if(perfFlag('farCascadeAlternate'))farCascade=alternateFarCascade(result);
          }
          return result;
        };
        const fixedSunAnchor=props.place==='cityhall'?new Vector3(20,1,35):props.place==='library'&&props.travel?new Vector3(-3,1,1.5):undefined;
        const sunOffset=new Vector3(),liteForward=new Vector3(),liteCenter=new Vector3(),cameraAhead=new Vector3(0,0,1);
        const updateScenerySunPosition=()=>{
          if(liteActive&&camera){
            camera.getDirectionToRef(cameraAhead,liteForward);
            liteShadowCenter(camera.position,liteForward,sun.direction,liteSize,liteCenter);
            sun.direction.scaleToRef(150,sunOffset);liteCenter.subtractToRef(sunOffset,sun.position);return;
          }
          sun.direction.scaleToRef(fixed?30:150,sunOffset);
          (fixedSunAnchor??camera!.position).subtractToRef(sunOffset,sun.position);
        };
        let shadow=createShadows(activeQuality);
        const localShadows:ShadowGenerator[]=[];
        let playerSun:DirectionalLight|undefined,playerShadow:ShadowGenerator|undefined,playerSunBase=1;
        const configurePlayerQuality=()=>{
          if(!player)return;
          if(props.place==='cityhall'){
            for(const mesh of player.meshes)shadow.removeShadowCaster(mesh,false);
            if(activeQuality==='high'){
              if(!playerSun){
                playerSun=new DirectionalLight('Player sunlight',sun.direction.clone(),scene!);playerSun.renderPriority=4;playerSun.autoUpdateExtends=false;playerSun.autoCalcShadowZBounds=false;playerSun.shadowMinZ=.1;playerSun.shadowMaxZ=30;
                playerSun.orthoLeft=-6;playerSun.orthoRight=6;playerSun.orthoTop=6;playerSun.orthoBottom=-6;
                playerShadow=new ShadowGenerator(1024,playerSun);playerShadow.usePercentageCloserFiltering=true;playerShadow.filteringQuality=ShadowGenerator.QUALITY_MEDIUM;playerShadow.bias=.0003;playerShadow.normalBias=.015;
              }
              playerSun.setEnabled(true);player.setGraphicsQuality(activeQuality,playerShadow!);return;
            }
            playerSun?.setEnabled(false);
          }
          player.setGraphicsQuality(activeQuality,shadow);
        };
        const skyDome=MeshBuilder.CreateSphere('Atmospheric sky',{diameter:props.place==='observatory'?36000:2400,segments:24},scene);
        const skyMaterial=new ShaderMaterial('Atmospheric scattering',scene,'lifeAtmosphere',{attributes:['position'],uniforms:['worldViewProjection','horizon','zenith','sunDirection','sunlight','sunset','cloudCover','cloudTime','night','stormStrength','urbanNight','cityGlow']});
        skyMaterial.backFaceCulling=false;skyMaterial.disableDepthWrite=true;skyDome.material=skyMaterial;skyDome.isPickable=false;
        const pipelineSamples=(quality:GraphicsQuality)=>profileFor(quality).samples;
        const pipeline=new DefaultRenderingPipeline('Antialias',true,scene,[camera]);pipeline.fxaaEnabled=true;pipeline.samples=pipelineSamples(activeQuality);pipeline.imageProcessingEnabled=false;
        const highland=props.travel&&props.place==='rw_kinigi'?new HighlandEffort():undefined;
        const coldBreath=firstPerson&&props.travel&&['gangnam','ru_tiksi_town','ru_tiksi_station'].includes(props.place)?createColdBreath(scene):undefined;
        const fatigueVision=props.travel?new FatigueVision(camera):undefined;
        let streetReflections:SSRRenderingPipeline|undefined;
        const configureStreetReflections=(quality:GraphicsQuality)=>{
          if(props.place!=='gangnam'||engine!.webGLVersion<2)return;
          // The winter journey's snow and baked wet-road response do not need the
          // costly screen-space pass; preserve SSR for other Gangnam views.
          if(quality==='high'&&!props.travel&&!streetReflections){streetReflections=new SSRRenderingPipeline('Street screen reflections',scene!,[camera!]);streetReflections.strength=.6;streetReflections.maxSteps=64;streetReflections.ssrDownsample=1;streetReflections.blurDownsample=1;streetReflections.blurDispersionStrength=.08;streetReflections.enableSmoothReflections=true;}
          if(streetReflections)streetReflections.isEnabled=quality==='high'&&!props.travel;
        };
        if(props.place==='gangnam'){pipeline.bloomEnabled=true;pipeline.bloomThreshold=1.2;pipeline.bloomWeight=.16;pipeline.bloomKernel=32;pipeline.bloomScale=.5;configureStreetReflections(activeQuality);}
        if(props.place==='myeongdong'){pipeline.bloomEnabled=true;pipeline.bloomThreshold=1.2;pipeline.bloomWeight=.10;pipeline.bloomKernel=24;pipeline.bloomScale=.5;}
        if(props.place==='observatory'){pipeline.bloomThreshold=1.05;pipeline.bloomWeight=0;pipeline.bloomKernel=24;pipeline.bloomScale=.5;}
        const configureBloom=(quality:GraphicsQuality)=>{
          const visibleBloom=props.place==='gangnam'||props.place==='myeongdong'||props.place==='observatory'&&pipeline.bloomWeight>0;
          pipeline.bloomEnabled=visibleBloom;
        };configureBloom(activeQuality);
        // Contact shadows at 1:1 eye height. Bounded radius avoids dark outlines on whole rooms.
        let contactShading:SSAO2RenderingPipeline|undefined;const configureContact=(quality:GraphicsQuality)=>{const enabled=!skipTravelContact&&(quality==='high'||(!props.travel&&props.place!=='gangnam'))&&(fixed||lightingVariant==='D'||props.place==='gangnam'||props.place==='myeongdong')&&engine!.webGLVersion>=2;if(!enabled){contactShading?.dispose();contactShading=undefined;}else if(!contactShading){const ao=new SSAO2RenderingPipeline('Contact shading',scene!,{ssaoRatio:.5,blurRatio:.5},[camera!]);ao.radius=fixed?.22:.45;ao.totalStrength=fixed?.72:.35;ao.samples=fixed?12:8;ao.expensiveBlur=false;contactShading=ao;}pipeline.samples=pipelineSamples(quality);};configureContact(activeQuality);
        MeshoptCompression.Configuration={decoder:{url:'/assets/decoders/meshopt_decoder.js'}};
        // 12-08 (`meshoptSmall`): small compressed buffers decode without starting a decoder worker.
        if(perfFlag('meshoptSmall'))decodeSmallMeshoptInPlace();
        await ktx2Ready;if(dead)return;
        const farSpec=props.place==='gangnam'&&firstPerson?meta.farArchitecture:undefined;
        const roomIndexSpec=props.place==='cafe'&&firstPerson&&meta.roomIndexLod?.sourceUrl===meta.glb?meta.roomIndexLod:undefined;
        const roomSpec=props.place==='cafe'&&firstPerson&&!roomIndexSpec?meta.roomLod:undefined;
        const windowIndexSpec=props.place==='cityhall'&&firstPerson&&props.travel&&meta.windowIndexLod?.sourceUrl===meta.glb?meta.windowIndexLod:undefined;
        const windowSpec=props.place==='cityhall'&&firstPerson&&props.travel&&!windowIndexSpec?meta.windowLod:undefined;
        const baseIndexSpec=roomIndexSpec??windowIndexSpec;
        const rangeSpec=roomSpec??windowSpec;
        const travelState=latest.current.travel?.state;
        const restExterior=props.place==='apartment'&&firstPerson&&travelState?.mode==='country'&&travelState.kr.restVisit?
          meta.restExteriorLod:undefined;
        const khufuSpec=props.place==='eg_giza'&&firstPerson&&props.travel&&meta.khufuTextureLod?.fullUrl&&meta.khufuTextureLod.center&&
          canUseKtx2Image(engine.getCaps(),meta.khufuTextureLod.textureUrl)?meta.khufuTextureLod:undefined;
        const topologySpec=props.place==='eg_cairo'?meta.exactTopology:undefined;
        const gravelSpec=isNewMapPlace(props.place)?meta.gravelWebp:undefined;
        const gravelAlias=gravelSpec?.strategy==='image-alias'&&gravelSpec.sourceUrl===meta.glb?gravelSpec:undefined;
        const regionalSpec=isNewMapPlace(props.place)&&meta.regionalBaseColorWebp?.sourceUrl===meta.glb&&
          (!gravelSpec||gravelAlias)?meta.regionalBaseColorWebp:undefined;
        const khufuAlias=khufuSpec?.strategy==='image-alias'&&khufuSpec.sourceUrl===meta.glb?khufuSpec:undefined;
        const renderSpec=farSpec??rangeSpec??restExterior??(khufuAlias?undefined:khufuSpec)??topologySpec??(gravelAlias?undefined:gravelSpec);
        let baseRangeLod:IndexRangeLod|undefined;
        let container:Awaited<ReturnType<typeof LoadAssetContainerAsync>>|undefined;
        const loadIndexSidecar=async(meshes:AbstractMesh[],spec:IndexRangeSidecarSpec,parts:number,label:string)=>{
          const abort=new AbortController();
          const observer=scene!.onDisposeObservable.addOnce(()=>abort.abort());
          try{return await IndexRangeLod.fromSidecar(meshes,spec,abort.signal,parts,label);}
          catch(error){if(!dead)console.warn(label+' index variant unavailable; using original geometry',error);}
          finally{scene!.onDisposeObservable.remove(observer);}
        };
        const roadName=props.place.startsWith('rw_')?'RW path':'RU path';
        const validateRegionalTexture=(asset:NonNullable<typeof container>,name:string,url:string)=>{
          const material=asset.materials.find(item=>item.name===name);
          const texture=material instanceof PBRMaterial?material.albedoTexture:undefined;
          if(!(texture instanceof Texture)||!usesGravelTexture(texture.url,url)||!texture.isReady()||
             texture.getSize().width!==1254||texture.getSize().height!==1254)throw Error(`Regional WebP unavailable: ${name}`);
        };
        const variantUrl=renderSpec?.sourceUrl===meta.glb&&renderSpec.url!==meta.glb?renderSpec.url:undefined;
        const lite=props.travel&&activeQuality==='standard';
        const liteResources=lite?{preprocessUrlAsync:travelResource}:{};
        const mapOptions={pluginOptions:{gltf:liteResources}};
        const chosen=variantUrl??meta.glb;
        const compact=lite?travelModel(chosen):chosen;
        const selectedUrl=compact!==meta.glb||gravelAlias||regionalSpec?compact:undefined;
        if(selectedUrl){
          try{
            let aliased=false;
            if(gravelAlias||regionalSpec){
              container=await LoadAssetContainerAsync(selectedUrl,scene,{pluginOptions:{gltf:{...liteResources,onParsed:({json})=>{
                if(gravelAlias)aliased=bindRegionalGravelWebp(json,roadName,gravelAlias.textureUrl);
                for(const {materialName,sourceSha256,textureUrl} of regionalSpec?.slots??[]){
                  if(!bindRegionalBaseColorWebp(json,materialName,sourceSha256,textureUrl))throw Error(`Regional WebP source mismatch: ${materialName}`);
                }
              }}}});
            }else container=await LoadAssetContainerAsync(selectedUrl,scene,mapOptions);
            if(dead){container.dispose();return;}
            if(farSpec)farArchitecture=new GangnamFarArchitecture(container.meshes,farSpec);
            if(rangeSpec){
              baseRangeLod=new IndexRangeLod(container.meshes,rangeSpec,windowSpec?3:2,windowSpec?'Cityhall windows':'cafe room');
              baseRangeLod.useOriginalInPass(shadow.getShadowMap());
            }
            if(restExterior&&container.meshes.find(mesh=>mesh.name==='Exterior_ResidenceFrame')?.getTotalIndices()!==restExterior.triangles*3){
              throw Error('Invalid apartment exterior geometry');
            }
            if(gravelSpec&&(!gravelAlias||aliased))validateRegionalTexture(container,roadName,gravelSpec.textureUrl);
            for(const {materialName,textureUrl} of regionalSpec?.slots??[])validateRegionalTexture(container,materialName,textureUrl);
          }catch(error){
            container?.dispose();container=undefined;
            if(dead)return;
            console.warn('Authored render variant unavailable; using original geometry',error);
          }
        }
        if(!container){
          const clearAlias=khufuAlias?registerSceneKtx2Alias(scene,khufuAlias.fullUrl,khufuAlias.textureUrl):undefined;
          try{container=await LoadAssetContainerAsync(meta.glb,scene,mapOptions);}
          finally{clearAlias?.();}
        }
        if(dead){container.dispose();return;}
        if(baseIndexSpec){
          baseRangeLod=await loadIndexSidecar(container.meshes,baseIndexSpec,windowIndexSpec?3:2,windowIndexSpec?'Cityhall windows':'Cafe room');
          if(!dead)baseRangeLod?.useOriginalInPass(shadow.getShadowMap());
        }
        if(dead){container.dispose();return;}container.addAllToScene();
        if(props.place==='cafe'&&meta.glb==='/assets/life/cafe-seating-v5/cafe.glb')removeOldCafeLegs(container.meshes);
        if(props.place==='convenience'&&props.travel){
          const cups=container.meshes.find(mesh=>mesh.name==='GEN_Paper cups_CV paper');
          if(cups)cups.position.z-=.157;
        }
        const photoAlbedos=isEgyptPlace(props.place)?new OriginalAlbedoCapture(scene):undefined;
        let khufuLod:KhufuAlbedoLod|undefined;
        if(khufuSpec){
          const material=container.materials.find(material=>material.name==='EG Meshy Khufu limestone');
          if(material instanceof PBRMaterial){
            khufuLod=KhufuAlbedoLod.create(scene,material,khufuSpec);
            photoAlbedos?.register(material,khufuSpec.textureUrl,{url:khufuSpec.originalUrl,width:4096,height:4096});
          }
        }
        if(props.place==='gangnam')el.dataset.reducedBuildingNames=String(reduceGangnamBuildingNames(container.meshes));
        const [kit,interiorColliders]=await Promise.all([
          ArchitectureKit.create(scene,meta.architectureAssets??[],()=>dead),
          props.travel?loadInteriorDetails(scene,props.place,()=>dead):[],
        ]);
        architecture=kit;
        if(dead){architecture.dispose();return;}
        const libraryExterior=props.place==='library'&&!props.travel?await LibraryExterior.create(scene,()=>dead):undefined;
        if(dead){libraryExterior?.dispose();return;}
        scene.onDisposeObservable.add(()=>libraryExterior?.dispose());
        const worldMeshes=[...container.meshes,...architecture.meshes];
        if(props.place==='eg_giza'&&meta.pyramidLods){await attachGizaPyramidLods(scene,worldMeshes,meta.pyramidLods,()=>dead);if(dead)return;}
        if(props.place==='gangnam'||isNewMapPlace(props.place))for(const mesh of worldMeshes){mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();mesh.doNotSyncBoundingInfo=true;}
        if(regionalCasters)for(const mesh of container.meshes)if(isRegionalBuildingCaster(mesh))regionalCasters.add(mesh);
        const snowfall=props.place==='gangnam'?createSnow(scene):undefined;
        const roleMaterials=new Set(architecture.materialBindings.map(b=>b.material));
        const architectureMeshIds=new Set(architecture.meshes.map(m=>m.uniqueId));
        let distantLights:ObservatoryNightLights|undefined;
        let observatoryCity:AbstractMesh[]=[];
        let forestLod:IndexRangeLod|undefined;
        let skylineGlowMeshes:AbstractMesh[]=[];
        if(meta.cityGlb){
          const indexSpec=props.place==='observatory'&&meta.cityForestIndexLod?.sourceUrl===meta.cityGlb?meta.cityForestIndexLod:undefined;
          const spec=props.place==='observatory'&&!indexSpec?meta.cityForestLod:undefined;
          let city:Awaited<ReturnType<typeof LoadAssetContainerAsync>>|undefined;
          if(spec?.sourceUrl===meta.cityGlb&&spec.url!==meta.cityGlb){
            try{
              city=await LoadAssetContainerAsync(spec.url,scene);
              if(dead){city.dispose();return;}
              forestLod=new ObservatoryForestLod(city.meshes,spec);
            }catch(error){
              city?.dispose();city=undefined;
              if(dead)return;
              console.warn('Observatory forest draw ranges unavailable; using original city',error);
            }
          }
          if(!city&&lite&&travelModel(meta.cityGlb)!==meta.cityGlb){
            try{city=await LoadAssetContainerAsync(travelModel(meta.cityGlb),scene);}
            catch(error){if(dead)return;console.warn('Compact skyline unavailable',error);}
          }
          city??=await LoadAssetContainerAsync(meta.cityGlb,scene);
          if(!dead&&indexSpec)forestLod=await loadIndexSidecar(city.meshes,indexSpec,8,'Observatory forest');
          if(dead){city.dispose();return;}
          city.addAllToScene();
          if(props.place==='observatory'){
            distantLights=new ObservatoryNightLights(scene,city.meshes);
            observatoryCity=[...city.meshes,distantLights.mesh,distantLights.traffic.mesh];
            skylineGlowMeshes=city.meshes.filter(mesh=>/^WindowGlow/.test(mesh.material?.name??''));
          }
        }
        const views:View[]=meta.views??meta.viewpoints?.map(v=>({...v,fov:props.place==='cafe'?1.02:1.1}))??[];
        // Legacy entrance camera anchors were too close to the door jamb for an avatar.
        if(props.place==='library'){const entry=views.find(v=>v.id==='entrance');if(entry){entry.position=[-.7,1.465,2.4];entry.target=[-.4,1.1,-3.2];}}
        if(props.place==='observatory'){const entry=views.find(v=>v.id==='room');if(entry){entry.position=[-.6,1.45,-8.7];entry.target=[0,.5,-18];}}
        if(props.place==='observatory')views.push({id:'hero',position:[-.55,1.45,-10.4],target:[0,-40,-210],fov:.82});
        if(props.place==='namsan'){
          const height=(z:number)=>.17+(-280-z)*-.095;
          views.splice(0,views.length,{id:'trail',position:[16,height(118)+1.45,118],target:[0,111,245],fov:1.25},{id:'tower',position:[16,height(170)+1.45,170],target:[0,110,245],fov:1.1},{id:'view',position:[-33,height(191)+1.45,191],target:[0,139,245],fov:1.1});
          meta.spawn=views[0].position;meta.lookAt=views[0].target;meta.walkBounds??={minX:-38,maxX:38,minZ:112,maxZ:220};
        }
        world=thirdPersonWorld(props.place,meta);if(props.travel)world.colliders.push(...travelColliders(props.place),...interiorColliders);
        if(props.place==='rw_kinigi'&&interiorColliders.length){
          world.surfaceLevels=[...(world.surfaceLevels??[]),{id:'kinigi-deck',minX:-17.93,maxX:-6.07,minZ:4.01,maxZ:15.99,height:.19,relativeToTerrain:true}];
        }
        const nav=world.navObstacles??[];
        const movementRects=[...world.colliders,...nav.filter(v=>'width'in v)];
        const movementRings=[...world.collisionPolygons.map(p=>p.ring),...nav.flatMap(v=>'ring'in v?[v.ring]:[])];
        worldMeshes.push(...buildSpaceDetails(scene,props.place,world));
        if(props.travel&&props.place==='library'){
          // Generated shelf volumes replace the baked box books (same materials and room light).
          const shelf=rebuildLibraryShelfBooks(scene,container.meshes);
          if(shelf){
            for(const mesh of shelf.removed){for(const list of [worldMeshes,container.meshes]){const i=list.indexOf(mesh);if(i>=0)list.splice(i,1);}mesh.dispose(false,false);}
            worldMeshes.push(...shelf.added);
          }
        }
        if(isNewMapPlace(props.place)){
          const foliage=await loadFoliageAtlas(scene,regionalFoliageAtlas(props.place),true);
          if(dead){foliage?.dispose();return;}
          if(!foliage)throw Error('Regional foliage atlas unavailable');
          newMapScenery=new NewMapScenery(scene,props.place,world,worldMeshes,foliage,gravelSpec?.textureUrl,!!lite);
          newMapScenery.update(0,camera.position,activeQuality,shadow);
          worldMeshes.push(...newMapScenery.meshes);
        }
        if(isSingaporePlace(props.place)&&meta.heroAssets?.length){const sgScenery=await SingaporeScenery.create(scene,polishSingaporePlanting(props.place,meta.heroAssets),worldMeshes,shadow,()=>dead,props.place==='sg_rainforest');if(dead){sgScenery.dispose();return;}worldMeshes.push(...sgScenery.meshes);}
        if(isEgyptPlace(props.place)&&meta.egyptTrees?.length){
          const egyptScenery=await EgyptScenery.create(scene,meta.egyptTrees,shadow,()=>dead,photoAlbedos);
          if(dead){egyptScenery.dispose();return;}
          worldMeshes.push(...egyptScenery.meshes);
        }
        if(props.place==='eg_giza'&&meta.gizaPropAssets?.length&&meta.gizaProps?.length){gizaProps=await GizaPropScenery.create(scene,meta.gizaPropAssets,meta.gizaProps,()=>dead,props.travel&&!props.preview?photoAlbedos:undefined);if(dead){gizaProps.dispose();return;}gizaProps.update(0,camera.position,activeQuality,shadow);worldMeshes.push(...gizaProps.meshes);}
        const singaporeArchitecture=props.place==='sg_kampong'?new SingaporeArchitecture(scene,worldMeshes,meta.shopSigns):undefined;
        if(props.place==='sg_marina')worldMeshes.push(...marinaFrontage(scene));
        if(singaporeArchitecture){singaporeArchitecture.setLocale(language.current);worldMeshes.push(...singaporeArchitecture.meshes);}
        worldMeshes.push(...await loadWorldPolish(scene,props.place,()=>dead));if(dead)return;
        if(props.place==='eg_cairo')worldMeshes.push(...cairoPotterySupports(scene,worldMeshes));
        if(props.place==='eg_giza'){worldMeshes.push(...await loadSphinx(scene,shadow,()=>dead));if(dead)return;}
        player=new ThirdPersonPlayer(scene,camera,props.place,shadow,firstPerson);configurePlayerQuality();
        // The first-person hub never presents a body or hands. Destination scenes
        // load the chosen avatar normally, without delaying the library for its rig/textures.
        const invisibleHub=firstPerson&&props.place==='library'&&!!props.travel;
        if(!invisibleHub){try{await player.loadAvatar(props.avatar,shadow);}catch(error){console.warn('Temporary player avatar unavailable; using mannequin',error);}}
        else player.restoreCameraOcclusion();
        configurePlayerQuality();
        if(dead){player.dispose();return;}
        const garden=props.travel&&props.place==='library';
        scenery=await SceneryKit.create(scene,props.place,world,worldMeshes,shadow,()=>dead,garden?{...meta.sceneryAssets,...gardenAssets}:meta.sceneryAssets,meta.sceneryLods,meta.sceneryIndexLods,garden?libraryGardenBackdrop():[]);
        if(dead){scenery.dispose();player.dispose();return;}
        // Decorative props arrive progressively; the room and controls need not wait for them.
        void JourneyProps.create(scene,props.place,world,()=>shadow,()=>dead).then(kit=>{
          if(dead){kit.dispose();return;}
          journeyProps=kit;
          if(!firstPerson)for(const mesh of kit.meshes)if(/reading-chair|umbrella-basket/.test(mesh.name))cameraOccluders.add(mesh.uniqueId);
          if(renderReady)void kit.startLoadingLods();
        });
        const requested=props.place==='observatory'&&latest.current.travel?.state.mode==='free'?'hero':latest.current.view??stageView[latest.current.state.stage];
        const initial=views.find(v=>v.id===requested)??views[0]??{id:'start',position:meta.spawn??[0,1.45,0],target:meta.lookAt??[0,1.45,-5]};
        if(props.place==='namsan'&&meta.backdrop){namsanBackdrop=await NamsanBackdrop.create(scene,meta.backdrop,()=>dead);if(dead){namsanBackdrop?.dispose();return;}}
        const saved=props.preview?undefined:props.state.poses[props.place];
        const restored=resolveSavedPlayerPose(world,saved,{position:initial.position,target:initial.target});
        player.reset(vec(restored.position),restored.target,!!saved);if(saved&&(Math.abs(restored.position[0]-saved.position[0])>.001||Math.abs(restored.position[2]-saved.position[2])>.001))poseChanged=true;
        const changeView=(v:View)=>{
          if(latest.current.preview)player!.reset(vec(resolvePlayerSpawn(world!,v.position,initial.position)),v.target);
          else player!.lookAt(v.target);
          settlingUntil=elapsed+.2;poseChanged=true;
        };
        if(props.place==='cityhall')views.push({id:'return',position:[32,1.67,78],target:[39,1.4,82.4]});
        if(props.place==='myeongdong')views.push({id:'return',position:[0,1.45,35],target:[0,1.45,42]});
        const lightmap=meta.lightmap?new Texture(meta.lightmap,scene,false,false):undefined;
        if(lightmap){lightmap.coordinatesIndex=1;lightmap.gammaSpace=false;lightmap.level=.75;}
        const bakes=[meta.nightBake,meta.facadeBake,meta.architectureBake,meta.signatureBake];
        const [nightMap,facadeMap,architectureMap,signatureMap]=await Promise.all(bakes.map(async bake=>{
          if(!bake)return;
          const texture=await loadIrradianceBake(scene!,bake.texture);
          if(texture){texture.coordinatesIndex=1;texture.gammaSpace=false;texture.level=bake.scale;}
          return texture;
        }));
        if(dead)return;
        const signatureMaterials:PBRMaterial[]=[];
        const architectureMaterials:PBRMaterial[]=[];
        const facadeMaterials:PBRMaterial[]=[];
        if(props.place==='gangnam'){
          const windows=new Map<PBRMaterial,PBRMaterial>();
          for(const mesh of worldMeshes)if(/windows/i.test(mesh.name)&&mesh.material instanceof PBRMaterial&&/^GN (warm|office)$/.test(mesh.material.name)){
            const source=mesh.material;let material=windows.get(source);
            if(!material){material=source.clone(`Street upper windows ${source.name}`)!;material.emissiveColor=source.emissiveColor.scale(.38);windows.set(source,material);}
            mesh.material=material;
          }
        }
        const frontageMap=await loadIrradianceBake(scene,meta.frontageBake?.texture,meta.frontageBake?.variants);
        if(dead)return;
        if(frontageMap){frontageMap.coordinatesIndex=1;frontageMap.gammaSpace=false;}
        const frontageMaterials:PBRMaterial[]=[];
        const bakedMaterials:PBRMaterial[]=[];
        const bakedOcclusion=lightmap?.clone();if(bakedOcclusion)bakedOcclusion.level=1;
        const surfaceWeather:SurfaceWeather[]=[];
        const snowSurfaces:SnowSurface[]=[];
        const materialRecords:{mat:PBRMaterial;rough:number;color:Color3;emission:Color3;name:string}[]=[];
        const cityWindowLights:CityWindowLight[]=[];
        const facadeTextures=meta.facadeTextures?{
          stone:new Texture(meta.facadeTextures.stone,scene),
          plaster:new Texture(meta.facadeTextures.plaster,scene),
        }:undefined;
        for(const m of scene.materials)if(m instanceof PBRMaterial){
          if(roleMaterials.has(m)){m.maxSimultaneousLights=4;outdoorEnvironment?.attach(m);continue;}
          if(props.place==='myeongdong'){
            if(m.name==='stone'){m.albedoColor.set(.085,.095,.095);m.roughness=.85;}
            if(m.name.startsWith('V3 paving ')){
              const tone=Number(m.name.slice(-1))*.005;
              m.albedoColor.set(.145+tone,.155+tone,.157+tone);
            }
            if(facadeTextures&&m.name.startsWith('V3 wall ')){
              m.albedoTexture=/stone|brick|charcoal/.test(m.name)?facadeTextures.stone:facadeTextures.plaster;
            }
          }
          if(frontageMap&&m.name.startsWith('FrontageBaked ')){m.lightmapTexture=frontageMap;m.ambientTexture=null;new InteriorIrradiance(m);frontageMaterials.push(m);}
          if(props.place==='convenience'&&m.name==='CV floor')m.albedoColor.set(1,1,1);
          if(props.place==='observatory'&&m.name==='tile'){m.roughness=.78;m.metallic=0;}
          if(props.place==='cafe'&&/^(cement|olive|linen)$/.test(m.name))m.roughness=Math.max(.82,m.roughness??.82);
          if(meta.interiorRevision && /^(oak|oakLight)$/.test(m.name)) {
            m.albedoColor.multiplyInPlace(props.place==='library'?new Color3(.84,.76,.64):new Color3(.78,.65,.47));m.roughness=Math.max(.5,m.roughness??.5);
          }
          if(nightMap&&m.name.startsWith('NightBaked ')){m.lightmapTexture=nightMap;m.ambientTexture=null;m.directIntensity=0;m.environmentIntensity=.04;new InteriorIrradiance(m);bakedMaterials.push(m);}
          if(facadeMap&&m.name.startsWith('FacadeBaked ')){m.lightmapTexture=facadeMap;m.ambientTexture=null;m.directIntensity=0;new InteriorIrradiance(m);facadeMaterials.push(m);}
          if(architectureMap&&m.name.startsWith('ArchitectureBaked ')){m.lightmapTexture=architectureMap;m.ambientTexture=null;m.directIntensity=0;new InteriorIrradiance(m);architectureMaterials.push(m);}
          if(signatureMap&&m.name.startsWith('SignatureBaked ')){m.lightmapTexture=/ (stone|metal)$/.test(m.name)?signatureMap.clone():signatureMap;m.ambientTexture=null;m.directIntensity=0;new InteriorIrradiance(m);signatureMaterials.push(m);}
          if(props.place==='gangnam'&&/^SignatureBaked Tower Signature (stone|metal)$/.test(m.name))m.albedoColor.scaleInPlace(m.name.endsWith('stone')?.48:.65);
          // Flat occupancy proxies read as painted beige tiles. Keep them as dark glass;
          // authored rooms, ceiling lamps, signs and their irradiance remain untouched.
          if(props.place==='gangnam'&&/^(?:Tower (?:(?:V7|Signature) )?(?:warm|soft|cool)|Facade far (?:warm|cool)|Street upper windows GN (?:warm|office))$/.test(m.name)){
            m.albedoColor=new Color3(.025,.045,.065);m.emissiveColor=Color3.Black();m.metallic=.42;m.roughness=.24;
          }
          if(egyptProfile){
            if(/^EG (sand|soil|compacted sand visitor path)$/.test(m.name))new EgyptGroundSurface(m);
            const course=/^EG limestone course (\d)/.exec(m.name),facade=/^EG city facade (\d)/.exec(m.name);
            if(course){const tone=Number(course[1])*.026;m.albedoColor.set(.93+tone,.88+tone,.77+tone);}
            if(facade){const palette=['#ece0c9','#c4af95','#e0c6a4','#b7a08b','#d5cbb7','#dbc0a5','#bcc7bf'];m.albedoColor=Color3.FromHexString(palette[Number(facade[1])%palette.length]).toLinearSpace();}
            if(m.name==='EG mudbrick')m.albedoColor.set(.79,.68,.52);
            if(m.name==='EG compacted sand visitor path')m.albedoColor.set(.96,.94,.89);
          }
          if(props.place==='rw_kigali'&&m.name==='RW path'){m.albedoColor.set(.42,.45,.47);m.roughness=.85;}
          materialRecords.push({mat:m,rough:m.roughness??.65,color:m.albedoColor.clone(),emission:m.emissiveColor.clone(),name:m.name});
          if(props.place==='observatory'&&/^City\d+$/.test(m.name))cityWindowLights.push(new CityWindowLight(m));
          m.maxSimultaneousLights=props.travel?4:props.place==='gangnam'&&m.name.startsWith('H ')?10:6;m.environmentIntensity=1;
          if(props.place==='cityhall')configureExteriorCulling(m);
          outdoorEnvironment?.attach(m);
          if(props.place==='gangnam'&&/^(?:NightBaked )?GN asphalt/.test(m.name))new NightRoadSurface(m);
          const wetRoughness=rainSurfaces[props.place]?.[m.name];
          if(wetRoughness!==undefined)surfaceWeather.push(new SurfaceWeather(m,props.place,wetRoughness));
          const snowKind=props.place==='gangnam'?snowSurfaceKind(m.name):null;
          if(snowKind)snowSurfaces.push(new SnowSurface(m,snowKind==='road'));
          if(m.albedoTexture)m.albedoTexture.anisotropicFilteringLevel=8;
          if(m.bumpTexture)m.bumpTexture.anisotropicFilteringLevel=8;
          if(props.place==='observatory')m.useLogarithmicDepth=true;
          if(lightmap&&m.ambientTexture&&!/glass|lamp/i.test(m.name)&&!m.name.startsWith('Library exterior ')){m.lightmapTexture=lightmap;m.ambientTexture=bakedOcclusion!;m.ambientTextureStrength=.55;m.ambientTextureImpactOnAnalyticalLights=0;new InteriorIrradiance(m);}
          if(m.name==='glass'||m.name.includes('window_glass')){m.alpha=props.place==='observatory'?.018:.035;m.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHABLEND;m.backFaceCulling=false;m.roughness=.16;m.metallic=0;m.metallicF0Factor=.06;m.subSurface.isRefractionEnabled=false;}
        }
        // 3-7 (`buildingMerge`): each Myeongdong shop's single-colour meshes draw as one palette
        // mesh. It replaces its sources before shadows, picking and batching read the scene.
        const storefrontReflective=(name:string)=>/^(MD glass|V3 glass|V3 steel|V3 champagne|V3 paving [0-4])$/.test(name);
        let mergedReflective:PBRMaterial[]=[];const mergedMetal=new Set<AbstractMesh>();
        if(props.place==='myeongdong'&&props.travel&&perfFlag('buildingMerge')){
          // Rain-wet surfaces and night-glow targets change per material later, so they stay apart.
          const changing=new Set(prepareMaterialLightingTargets(materialRecords,props.place).weather.map(target=>target.record.name));
          const merge=mergeBuildingColours(scene,container.meshes,{building:mesh=>/^MD (\d\d) /.exec(mesh.name)?.[1],reflective:material=>storefrontReflective(material.name),
            keep:material=>changing.has(material.name)||rainSurfaces[props.place]?.[material.name]!==undefined,prepare:material=>outdoorEnvironment?.attach(material)});
          const replaced=new Set<AbstractMesh>(merge.sources);
          for(const list of [container.meshes,worldMeshes]){const kept=list.filter(mesh=>!replaced.has(mesh));list.length=0;list.push(...kept);}
          container.meshes.push(...merge.meshes);worldMeshes.push(...merge.meshes);
          for(const mesh of merge.sources)mesh.dispose(false,false);
          mergedReflective=merge.reflective;
          for(const mesh of merge.meshes)if(mesh.material&&merge.reflective.includes(mesh.material as PBRMaterial))mergedMetal.add(mesh);
        }
        for(const m of worldMeshes){
          const forestLeafCards=props.place==='sg_rainforest'&&m.name.includes('canopy cards');
          const newMapGround=isNewMapPlace(props.place)&&/^(RW|RU) (ridge terrain|ground|path|agricultural soil|coast)(\.|$)/.test(m.material?.name??'');
          m.isPickable=false;if(m instanceof Mesh)m.receiveShadows=!forestLeafCards;
          if(!newMapGround&&!m.metadata?.newMapPlanting&&!m.metadata?.gizaProp&&!forestLeafCards&&(m.isEnabled()||architectureMeshIds.has(m.uniqueId)) && m.getTotalVertices()>0 && !m.material?.needAlphaBlending() && !/^Architecture .* floor$/.test(m.material?.name??'') && !(props.place==='cafe'&&m.name.startsWith('MD ')) && !/Site|^Floor$|SeoulLawn|LawnBlades|NamsanGround/i.test(m.name))shadow.addShadowCaster(m,false);
        }
        for(const mesh of libraryExterior?.container.meshes??[])if(mesh.name.startsWith('Library exterior facade ')&&!mesh.material?.needAlphaBlending())shadow.addShadowCaster(mesh,false);
        for(const mesh of worldMeshes)if(mesh.getTotalVertices()>0&&!mesh.metadata?.newMapPlanting)pickableWorld.add(mesh.uniqueId);
        // Only the third-person follow camera uses these proxy meshes/ray trees.
        // Walking uses NavWorld, and photo visibility uses original scene meshes.
        if(!firstPerson){
        if(props.place==='myeongdong')for(const mesh of foliageCameraColliders(scene,scenery.meshes))cameraOccluders.add(mesh.uniqueId);
        for(const mesh of [...worldMeshes,...scenery.meshes])if(mesh.getTotalVertices()>0&&!/tree|shrub|grass|lawn|leaf|floor|ground|trail|slab|Sky/i.test(mesh.name)&&!mesh.material?.needAlphaBlending())cameraOccluders.add(mesh.uniqueId);
        // Forest leaves may brush the view; solid buttress roots and trunks must
        // stop the camera. Use their original bark triangles, without canopy boxes.
        if(props.place==='sg_rainforest')for(const mesh of forestBarkCameraMeshes(worldMeshes))cameraOccluders.add(mesh.uniqueId);
        if(props.place==='eg_giza'||props.place==='cityhall'||props.place==='gangnam'&&(props.travel||!!meta.cameraBuildingHeights)){
          cameraOccluders.clear();
          for(const mesh of cityhallCameraColliders(scene,world,props.place==='eg_giza'?'eg_giza':props.place==='gangnam'?'gangnam':'cityhall',meta.cameraBuildingHeights))cameraOccluders.add(mesh.uniqueId);
        }
        if(props.place==='cafe'||props.place==='observatory'){
          cameraOccluders.clear();
          for(const mesh of indoorCameraColliders(scene,world,props.place))cameraOccluders.add(mesh.uniqueId);
        }
        }

        if(props.travel)for(const mesh of heritageScenes(scene,props.place)){worldMeshes.push(mesh);shadow.addShadowCaster(mesh);if(mesh.material instanceof PBRMaterial)outdoorEnvironment?.attach(mesh.material);}

        if(backgroundCaps[props.place]){
          let people=isEgyptPlace(props.place)?meta.egyptResidents??[]:backgroundLayout(props.place,world);
          if(props.place==='gangnam'){
            const layout=await(await fetch('/assets/characters/climate-crowd-v1/gangnam-layout.json')).json() as {people:EgyptResidentSpec[]};
            people=layout.people.map(p=>{const at=resolvePlayerSpawn(world!,[p.at[0],0,p.at[1]],player!.position.asArray());return {...p,at:[at[0],at[2]]};});
            for(const mesh of worldMeshes)if(/^GEN_Pedestrian outfit /.test(mesh.name))mesh.setEnabled(false);
          }
          const initialWeather=weatherFor(latest.current.state);
          const season=props.seasonOverride??initialWeather.season;
          const rainy=latest.current.weatherOverride?latest.current.weatherOverride==='rain':initialWeather.rainIntensity>.12;
          if(!dead&&props.place!=='cityhall'&&people.length){
            nearbyResidents=new NearbyResidents(scene,visitorSlots(props.place,people));
            await nearbyResidents.select(visitorWardrobe(props.place,season,rainy));
            if(dead){nearbyResidents.dispose();return;}
            // On an initial load failure keep the map's original residents.
            if(!nearbyResidents.ready){nearbyResidents.dispose();nearbyResidents=undefined;}
          }
          backgroundResidents=await BackgroundResidents.create(scene,props.place,world,props.place==='cityhall'&&activeQuality==='high'?playerShadow!:shadow,()=>dead,people,activeQuality,season,props.place==='cityhall',rainy,!!nearbyResidents);
          backgroundResidents.setShadowCasting(props.place!=='cityhall'||activeQuality==='high');
          if(dead){backgroundResidents.dispose();return;}
          backgroundResidents.configureMaterials(material=>{material.maxSimultaneousLights=4;outdoorEnvironment?.attach(material);});
          // 3-1: skinned residents compile their colour and depth programs before reveal.
          await backgroundResidents.warm();if(dead)return;
        }
        if(props.place==='gangnam'){
          try{streetLife=await GangnamStreetLife.create(scene,()=>dead,activeQuality);}catch(error){console.warn('Optional street life unavailable',error);}
          if(dead){streetLife?.dispose();return;}
          await streetLife?.warm();if(dead){streetLife?.dispose();return;}
        }
        if(shadow instanceof CascadedShadowGenerator)shadow.freezeShadowCastersBoundingInfo=false;
        // Midnight has no sun shadow pass; street lamps provide local light without hundreds of shadow casters.
        if(props.place==='gangnam'){const map=shadow.getShadowMap();if(map)map.renderList=[];}
        // Pieces of one display book sit under differently rotated/scaled parents: slide each along world +Z (out of the shelf).
        const displayedBooks=worldMeshes.filter(m=>m.name.includes('Display_book')).map(mesh=>{
          const parent=mesh.parent;parent?.computeWorldMatrix(true);
          const out=parent?Vector3.TransformNormal(new Vector3(0,0,1),parent.getWorldMatrix().clone().invert()):new Vector3(0,0,1);
          return {mesh,position:mesh.position.clone(),out,pulled:0,index:Number(mesh.name.match(/Display_book(\d)/)?.[1]??-1)};
        });
        const carriedBookCovers=worldMeshes.filter(m=>/Checkout_book|Home_book/.test(m.name)&&/book\d/.test(m.material?.name??'')).map(mesh=>{
          const mat=(mesh.material as PBRMaterial).clone('Loaned book cover')!;mesh.material=mat;return mat;
        });
        const lamps=(meta.lights??(props.place==='cafe'?[{position:[1.8,2.4,-.8],intensity:6,color:[1,.85,.65]},{position:[-1.8,2.75,1],intensity:5,color:[1,.91,.8]}]:[])).map(l=>{
          const light=new SpotLight('Warm downlight',vec(l.position),l.target?vec(l.target).subtract(vec(l.position)).normalize():new Vector3(0,-1,0),Math.PI*.88,2,scene);light.diffuse=Color3.FromArray(l.color);light.intensity=l.intensity;light.range=l.range??(props.place==='gangnam'?16:props.place==='observatory'?6:8);return {light,base:props.place==='gangnam'?l.intensity*.65:l.intensity};
        });
        const billboardLights=(meta.billboardLights??[]).map(l=>{
          const light=new SpotLight('Billboard facade spill',vec(l.position),vec(l.target).subtract(vec(l.position)).normalize(),Math.PI*.72,2,scene);
          light.diffuse=Color3.FromArray(l.color);light.range=l.range;light.renderPriority=20;
          light.includedOnlyMeshes=worldMeshes.filter(mesh=>{
            if(!/^Tower (Signature|Media) /.test(mesh.material?.name??''))return false;
            mesh.computeWorldMatrix(true);const box=mesh.getBoundingInfo().boundingBox,p=light.position;
            const dx=Math.max(box.minimumWorld.x-p.x,0,p.x-box.maximumWorld.x),dy=Math.max(box.minimumWorld.y-p.y,0,p.y-box.maximumWorld.y),dz=Math.max(box.minimumWorld.z-p.z,0,p.z-box.maximumWorld.z);
            return dx*dx+dy*dy+dz*dz<l.range*l.range;
          });
          return {light,intensity:l.intensity};
        });
        if(props.place==='gangnam'&&!meta.nightBake){
          const staticCasters=worldMeshes.filter(m=>/Hero/i.test(m.name)&&m.getTotalVertices()>0&&!m.material?.needAlphaBlending()&&!/letter|sign|advertisement|upper/i.test(m.name));
          for(const {light} of lamps.slice(0,2)){const localShadow=new ShadowGenerator(768,light);localShadows.push(localShadow);localShadow.usePercentageCloserFiltering=true;localShadow.bias=.0003;localShadow.normalBias=.015;for(const mesh of staticCasters)localShadow.addShadowCaster(mesh,false);const map=localShadow.getShadowMap();if(map)map.refreshRate=0;}
        }
        // A box-projected local reflection contains the actual room; sky-only IBL makes indoor metal look outdoors.
        let probe:ReflectionProbe|undefined,lastReflectionState='';
        if(fixed){
          probe=new ReflectionProbe('Room reflections',128,scene,true,false);probe.position.copyFrom(camera.position);baseRangeLod?.useOriginalInPass(probe.cubeTexture);probe.renderList=worldMeshes.filter(m=>m.getTotalVertices()>0&&!/glass|lamp/i.test(m.name)&&!/metal|brass|steel/i.test(m.material?.name??''));probe.refreshRate=0;
          probe.cubeTexture.boundingBoxPosition=new Vector3(0,1.3,0);probe.cubeTexture.boundingBoxSize=new Vector3(props.place==='observatory'?24:props.place==='cafe'?8:props.place==='library'?10.8:6,props.place==='library'?3.6:3,props.place==='observatory'?24:props.place==='cafe'?10:props.place==='library'?9:6);
          if(props.place==='apartment'){probe.cubeTexture.boundingBoxPosition.set(0,1.55,0);probe.cubeTexture.boundingBoxSize.set(world.walkBounds.maxX-world.walkBounds.minX+.42,3.1,world.walkBounds.maxZ-world.walkBounds.minZ+.44);}
          // Keep floor on stable sky fill; metallic trims use local reflections without a recursive floor capture.
          for(const r of materialRecords)if(/metal|brass|steel/i.test(r.name))r.mat.reflectionTexture=probe.cubeTexture;
          // Babylon only schedules a probe once a reflective mesh is on screen; render it behind the loading cover instead of on the first look-around.
          scene.customRenderTargets.push(probe.cubeTexture);
        }
        if(props.place==='gangnam'){
          probe=new ReflectionProbe('Gangnam local light reflections',256,scene,true,true,true);probe.position.set(meta.spawn?.[0]??-52,3,meta.spawn?.[2]??-55);probe.refreshRate=0;
          if(farArchitecture){
            probe.cubeTexture.onBeforeBindObservable.add(()=>farArchitecture?.useOriginal());
            probe.cubeTexture.onAfterUnbindObservable.add(()=>farArchitecture?.update(camera!,engine!.getRenderHeight(),!!latest.current.travel?.photo,activeQuality==='standard'));
          }
          probe.renderList=worldMeshes.filter(m=>m.getTotalVertices()>0&&!/asphalt|glass|H brass|H metal|Tower Signature (blue|teal)/i.test(m.material?.name??''));
          for(const r of materialRecords)if(/^(?:NightBaked )?GN (asphalt|glass)|^H (glass|brass|metal)|^Tower Signature (blue|teal|silverglass)$/.test(r.name)){r.mat.reflectionTexture=probe.cubeTexture;r.mat.roughness=/asphalt/.test(r.name)?.27:/glass/.test(r.name)?.12:r.rough;}
        }
        // Runtime localized shop labels, never baked gameplay text in GLB textures.
        const labels:(()=>void)[]=[];
        const labelMaterials=new Map<string,StandardMaterial>();
        const addLabel=(position:number[],key:MessageKey,side=0,width=2.9,height=.42,color='#f3efe3',background='#263e3d',font?:'serif'|'sans',fontWeight?:number)=>{
          const normal=side?new Vector3(-side,0,0):new Vector3(0,0,1);
          const plane=createReadableSign(scene!,vec(position),normal,width,height);
          const styleKey=JSON.stringify([key,width,height,color,background,font,fontWeight]);
          const shared=labelMaterials.get(styleKey);
          if(shared){plane.material=shared;return plane;}
          // Match texture and physical aspect ratios, keeping Hangul/Latin glyphs unstretched.
          const {width:tw,height:th}=signTextureSize(width,height);
          const texture=new DynamicTexture('Localized sign',{width:tw,height:th},scene,false);
          const render=()=>{paintSign(texture.getContext(),tw,th,{key,width,height,color,background,font,weight:fontWeight},translate(language.current,key),language.current==='ko');texture.update(true);};
          render();labels.push(render);
          const material=new StandardMaterial('Sign paint',scene);material.diffuseTexture=texture;material.emissiveTexture=texture;material.emissiveColor=new Color3(.45,.45,.45);material.backFaceCulling=false;plane.material=material;labelMaterials.set(styleKey,material);return plane;
        };
        // 3-2: every authored sign in one mesh over one texture (Myeongdong had 94 draws).
        const signAtlas=perfFlag('signAtlas')?SignAtlas.create(scene,meta.signs??[],key=>translate(language.current,key as MessageKey),()=>language.current==='ko'):undefined;
        if(signAtlas)labels.push(()=>signAtlas.render());
        else for(const sign of meta.signs??[])addLabel(sign.position,sign.key,sign.side,sign.width,sign.height,sign.color,sign.background,sign.font,sign.weight);
        if(props.place==='myeongdong'){
          probe=new ReflectionProbe('Myeongdong storefront reflections',128,scene,true,true,true);
          probe.position.set(0,3,18);probe.refreshRate=0;
          probe.renderList=[...worldMeshes.filter(m=>m.getTotalVertices()>0&&!/glass|steel|champagne|paving/i.test(m.material?.name??'')&&!mergedMetal.has(m)),...scene.meshes.filter(m=>m.name==='Readable world sign')];
          probe.cubeTexture.boundingBoxPosition=new Vector3(0,7,10);
          probe.cubeTexture.boundingBoxSize=new Vector3(11,20,80);
          for(const r of materialRecords)if(storefrontReflective(r.name))r.mat.reflectionTexture=probe.cubeTexture;
          for(const material of mergedReflective)material.reflectionTexture=probe.cubeTexture;
        }
        if(props.place==='cityhall'){addLabel([-36.53,2.97,35.4],'life.place.convenience',-1,4.4,.44);addLabel([39.12,2,82.4],props.state.scenario==='korea_journey'?'life.place.myeongdong':'life.return',-1,2,.4);}
        if(props.place==='namsan'&&props.state.scenario!=='korea_journey'){
          const x=18.6,z=116.8,y=groundHeight(world,z,x);
          const marker=addLabel([x,y+1.83,z],'life.return',0,1.5,.34);marker.billboardMode=Mesh.BILLBOARDMODE_Y;
          const markerTexture=(marker.material as StandardMaterial).diffuseTexture as DynamicTexture;markerTexture.uScale=-1;markerTexture.uOffset=1;
          const post=MeshBuilder.CreateCylinder('Return waymarker post',{height:1.65,diameter:.04,tessellation:12},scene);post.position.set(x,y+.825,z);post.isPickable=false;
          const paint=new StandardMaterial('Waymarker metal',scene);paint.diffuseColor=colour('#294a40');post.material=paint;shadow.addShadowCaster(post,false);
        }
        // The entry shares its center and footprint with the navigation destination.
        const libraryEntry=getDestination({...latest.current.state,stage:'plaza_outbound'},props.place);
        let libraryPortal:Mesh|undefined;
        if(libraryEntry){
          libraryPortal=MeshBuilder.CreateTorus('Library entry portal',{diameter:libraryEntry.radius*2,thickness:.09,tessellation:64},scene);
          libraryPortal.position.set(libraryEntry.position[0],groundHeight(world,libraryEntry.position[2],libraryEntry.position[0])+.08,libraryEntry.position[2]);
          const paint=new StandardMaterial('Library portal light',scene);paint.disableLighting=true;paint.emissiveColor=colour('#74e6d3');libraryPortal.material=paint;libraryPortal.isPickable=false;
          const sign=addLabel([libraryEntry.position[0],groundHeight(world,libraryEntry.position[2],libraryEntry.position[0])+2.7,libraryEntry.position[2]],'life.portal.library',0,3.4,.42);
          sign.parent=libraryPortal;sign.position.subtractInPlace(libraryPortal.position);sign.billboardMode=Mesh.BILLBOARDMODE_Y;sign.isPickable=false;
          const signTexture=(sign.material as StandardMaterial).diffuseTexture as DynamicTexture;signTexture.uScale=-1;signTexture.uOffset=1;
        }
        let meterPosition: Vector3 | undefined;
        let renderMeter: ((weather?:ReturnType<typeof lifeWeather>)=>void) | undefined;
        if (props.place === 'apartment') {
          const meter=vec(meta.meterPosition??[.52,.936,-1.65]);
          const body=MeshBuilder.CreateBox('Outdoor receiver case',{width:.44,height:.28,depth:.07},scene);body.position.copyFrom(meter);
          const casing=new PBRMaterial('Meter ceramic case',scene);casing.albedoColor=colour('#dedfd7');casing.roughness=.64;casing.metallic=0;body.material=casing;body.receiveShadows=true;body.isPickable=false;shadow.addShadowCaster(body);
          const face=MeshBuilder.CreatePlane('Outdoor weather display',{width:.405,height:.238,sideOrientation:Mesh.DOUBLESIDE},scene);face.position.copyFrom(meter.add(new Vector3(0,0,.043)));meterPosition=face.position;
          pickableWorld.add(face.uniqueId);
          const display=new DynamicTexture('Outdoor meter digits',{width:1024,height:600},scene,false,Texture.BILINEAR_SAMPLINGMODE);display.hasAlpha=false;
          const lcd=new StandardMaterial('Unlit readable LCD',scene);lcd.disableLighting=true;lcd.emissiveColor=Color3.White();lcd.diffuseTexture=display;face.material=lcd;
          const meterReadout=createWeatherMeterReadout();
          renderMeter=(weather)=>{
            const f=weather??(latest.current.preview?previewWeatherFrame(latest.current.seasonOverride??'summer',latest.current.timeOverride??14,latest.current.weatherOverride==='rain'):weatherFor(latest.current.state));
            const locale=language.current;
            const values=meterReadout(locale,f.temperatureC,f.humidityPct);
            if(!values)return;
            const ctx=display.getContext();
            ctx.fillStyle='#d8e7d7';ctx.fillRect(0,0,1024,600);ctx.fillStyle='#122e2e';
            const label=(key:MessageKey,y:number)=>{
              const text=translate(locale,key);
              ctx.font='500 48px sans-serif';
              ctx.font=`500 ${Math.min(48,48*920/Math.max(1,ctx.measureText(text).width))}px sans-serif`;
              ctx.fillText(text,42,y);
            };
            label('life.meter.outdoor',70);label('life.meter.humidity',361);
            ctx.font='600 174px monospace';
            ctx.fillText(values.temperatureText,36,251);ctx.fillText(values.humidityText,36,548);
            display.update();
          };
          renderMeter();
        }
        redraw.current=()=>{labels.forEach(fn=>fn());renderMeter?.();if(props.place==='myeongdong')probe?.cubeTexture.resetRefreshCounter();};
        const routeGuide=new RouteGuide(scene);
        const rainPaths=Array.from({length:props.place==='library'?420:160},()=>[new Vector3(),new Vector3()]);
        const rain=MeshBuilder.CreateLineSystem('Rain in outdoor air',{lines:rainPaths,updatable:true},scene);rain.color=new Color3(.66,.77,.83);rain.alpha=.38;
        const dropletMat=new PBRMaterial('Rain beads',scene);dropletMat.albedoColor=new Color3(.83,.90,.96);dropletMat.alpha=.14;dropletMat.metallic=.2;dropletMat.roughness=.10;
        const drops:Mesh[]=[];
        if(!props.travel&&['apartment','library','convenience','cafe'].includes(props.place))for(let i=0;i<60;i++){
          const d=MeshBuilder.CreateSphere('Glass rain bead',{diameter:1,segments:6},scene);d.scaling.set(.006+((i*31)%7)/1000,.025+((i*17)%12)/1000,.008);d.material=dropletMat;d.isPickable=false;
          if(props.place==='apartment')d.position.set(Math.sin(i*5.23)*(meta.windowWidth??2.8)/2,.82+(i%19)/19*1.8,meta.windowPlaneZ??-1.94);
          else if(props.place==='library')d.position.set((meta.bounds?.[0]??-3.1)-.34,.84+(i%19)/19*1.77,Math.sin(i*5.23)*1.9);
          else if(props.place==='cafe')d.position.set(-3.93,.55+(i%19)/19*2.1,Math.sin(i*5.23)*4.65);
          else d.position.set(Math.sin(i*5.23)*1.13,.25+(i%19)/19*2.1,1.44);
          drops.push(d);
        }
        if(props.travel){
          const onTravelMeshes=(meshes:AbstractMesh[])=>{for(const mesh of meshes){if(!firstPerson)cameraOccluders.add(mesh.uniqueId);shadow.addShadowCaster(mesh,false);}};
          travelWorld=isNewMapPlace(props.place)?new NewMapWorld(scene,player,world,props.place,camera,worldMeshes,onTravelMeshes,activeQuality):isEgyptPlace(props.place)?new EgyptWorld(scene,player,world,props.place,camera,worldMeshes,onTravelMeshes,activeQuality):new TravelWorld(scene,player,world,props.place,camera,worldMeshes,onTravelMeshes,activeQuality,latest.current.travel?.state??props.travel.state);
          await travelWorld.ready;if(dead)return;
        }
        const snowBanks=props.place==='gangnam'?new SnowAccumulation(scene,[...worldMeshes,...scene.meshes.filter(m=>m.name.startsWith('Travel '))]):undefined;
        if(props.travel)photoDirector=new PhotoDirector(scene,camera,player,props.place,()=>travelWorld instanceof EgyptWorld?travelWorld.navigationPosition:player!.position);
        if(props.travel)for(const mesh of addWindowScenery(scene,props.place))if(!/garden lawn|meadow/.test(mesh.name))shadow.addShadowCaster(mesh,false);
        // The cached city projection stays anchored in world coordinates.
        if(cachedShadowPlace&&!(shadow instanceof CascadedShadowGenerator)){const map=shadow.getShadowMap();if(map)map.refreshRate=0;}
        const squallCloth=isSingaporePlace(props.place)?createSquallCloth(scene,props.place):undefined;
        const singaporeMaterials=isSingaporePlace(props.place)?new SingaporeMaterials(scene):undefined;
        const travelWeatherEffects=props.travel?new TravelWeatherEffects(scene,props.place,world,meta.weather):undefined;
        const groundDrift=props.place==='ru_tiksi_town'||props.place==='ru_tiksi_station'?new GroundSnowDrift(scene,world,props.place,{terrainTexture:travelWeatherEffects?.terrainHeightTexture}):undefined;
        if(groundDrift)scene.onDisposeObservable.add(()=>groundDrift.dispose());
        const egyptDust=props.place==='eg_giza'?new EgyptDust(scene):undefined;
        if(egyptDust)scene.onDisposeObservable.add(()=>egyptDust.dispose());
        const stormSheets=egyptDust||groundDrift?new StormSheets(scene,world,props.place):undefined;
        if(stormSheets)scene.onDisposeObservable.add(()=>stormSheets.dispose());
        if(travelWeatherEffects)scene.onDisposeObservable.add(()=>travelWeatherEffects.dispose());
        const observatoryDepth=firstPerson&&props.travel&&observatoryCity.length?
          ObservatoryDepth.create(scene,camera,skyDome,observatoryCity,world.walkBounds):undefined;
        const withOriginalGeometry=async(capture:()=>Promise<Blob>)=>{
          const restore:(()=>void)[]=[];
          try{
            observatoryDepth?.useOriginal();forestLod?.useOriginal();farArchitecture?.useOriginal();baseRangeLod?.useOriginal();
            if(scenery)restore.push(scenery.geometryLods.holdOriginal());
            if(streetLife?.geometryLods)restore.push(streetLife.geometryLods.holdOriginal());
            if(camera&&journeyProps)restore.push(journeyProps.holdOriginal(camera.position,latest.current.seasonOverride??weatherFor(latest.current.state).season));
            return await capture();
          }finally{for(const release of restore.reverse())release();}
        };
        controls={
          createClinicScene(){
            if(!engine||dead||props.place!=='rw_kinigi')throw Error('No active highland scene');
            return new Scene(engine);
          },
          async capturePhoto(){
            if(!scene||!photoDirector||!renderReady)throw Error('photo unavailable');
            const capture=()=>withOriginalGeometry(()=>photoDirector!.capture(el));
            return photoAlbedos?photoAlbedos.capture(capture):capture();
          },
          interact(){if(latest.current.travel){latest.current.onInteract?.();return true;}const action=pickAction(hover?.x??el.clientWidth/2,hover?.y??el.clientHeight/2);if(!action)return false;latest.current.onWorldAction(action);return true;},
          view(id){if(latest.current.cinematic)return;const v=views.find(v=>v.id===id);if(v)changeView(v);},
          focusDestination(){if(latest.current.cinematic||actionInputLocked())return;const dest=(latest.current.travel?latest.current.travel.destination:getDestination(latest.current.state,props.place));if(dest){player!.lookAt(latest.current.travel?routeProgress(route,player!.position.asArray(),lastTravelDestination===dest.id?route.at(-1)??dest.position:dest.position).aim:dest.position);poseChanged=true;el.focus({preventScroll:true});}},
          getPose(){return player!.getPose();},
          getMountedState(){return travelWorld instanceof EgyptWorld?travelWorld.mountedState:undefined;},
          canPrefetchKtx2(url){return !dead&&!!engine&&canUseKtx2Image(engine.getCaps(),url);},
          zoom(delta){if(latest.current.cinematic||actionInputLocked())return;player!.zoom(delta);},
          recenter(){if(latest.current.cinematic||actionInputLocked())return;player!.yaw=-player!.root.rotation.y;el.focus({preventScroll:true});},
          async capture(){
            if(dead||!scene||!engine||!renderReady)throw Error('capture');
            const capture=()=>withOriginalGeometry(()=>{
              scene!.render();return new Promise<Blob>((resolve,reject)=>el.toBlob(blob=>blob?resolve(blob):reject(Error('capture')),'image/jpeg',.93));
            });
            return photoAlbedos?photoAlbedos.capture(capture):capture();
          },
        };
        // Include materials created after the base asset pass (crowd and weather meter).
        if(outdoorEnvironment)for(const material of scene.materials)if(material instanceof PBRMaterial)outdoorEnvironment.attach(material);
        controlsRef.current=controls;
        let baseFov=camera.fov;let inputActionNonce:number|undefined;
        const resolutionGuard=new ResolutionGuard();
        const resize=()=>{if(review){engine?.setHardwareScalingLevel(1);engine?.setSize(review.width,review.height);}else {engine?.setHardwareScalingLevel(1/(renderPixelRatio(activeQuality,devicePixelRatio)*(activeQuality==='standard'?resolutionGuard.scale:1)));engine?.resize();}if(camera){baseFov=review?.fov??(fixed?(props.place==='library'||props.place==='cafe'?(el.clientWidth<600?1.04:.86):props.place==='observatory'?(el.clientWidth<600?.98:.82):(el.clientWidth<600?1.05:.94)):(el.clientWidth<600?.95:props.place==='gangnam'?.94:.78));travelWorld?.setBaseFov(baseFov);if(!latest.current.cinematic&&!actionInputLocked())camera.fov=baseFov;}};observer=new ResizeObserver(resize);observer.observe(el);resize();
        let scenicId:CinematicId|undefined,scenicTime=0,scenicEnded=false;
        const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
        let lastRead=-1,lastRoute=-10,lastPose=-1,lastFrom=[Infinity,Infinity],route:number[][]=[],lastStage=props.state.stage,lastRain=false,lastTravelDestination='',lastTargetX=NaN,lastTargetZ=NaN;
        let lastLightingFrame='',lastNight=0,lightingUpdates=0;
        let cachedShadowKey='';
        let lastResidentWardrobe:ReturnType<typeof crowdWardrobe>|undefined;
        const updateWorldMeshVisibility=prepareWorldMeshVisibility(worldMeshes);
        const materialLighting=prepareMaterialLightingTargets(materialRecords,props.place);
        // Free visits otherwise build the navigation grid on their first input.
        configureShadeIndex({partialRanges:perfFlag('shadeIndexAll')});
        // Prepare every material family, including carried props, behind loading.
        // Forest cell batches repeatedly ray-test 500–4,000 triangles under
        // CPU slowdown; index those exact surfaces as well as the hero trees.
        const cameraIntersections=!firstPerson&&(props.place==='eg_cairo'||props.place==='eg_siwa'||props.place==='sg_rainforest'||props.place==='sg_marina'||props.place==='sg_kampong')?staticCameraRay(scene.meshes.filter(m=>cameraOccluders.has(m.uniqueId)),props.place==='sg_rainforest'||props.place==='eg_cairo'||props.place==='sg_kampong'?1_500:12_000):undefined;
        let shadeIntersections=isEgyptPlace(props.place)||props.place==='sg_rainforest'||props.place==='sg_kampong'?staticShadeRay(shadow.getShadowMap()?.renderList??[]):undefined;
        // 1-0: every other place builds its shade index in the worker instead of native picking.
        const usesShadeWorker=props.place==='cityhall'||props.place==='apartment'||props.place==='cafe'||(perfFlag('shadeIndexAll')&&!shadeIntersections);
        const shadeSampler=perfFlag('shadeSpread')?new GroundShadeSampler():undefined;
        let shadeWorldBounds=usesShadeWorker;
        let shadeWorker:ReturnType<typeof prepareShadeInWorker>|undefined;
        let shadeWorkerTimer:ReturnType<typeof setTimeout>|undefined;
        scene.onDisposeObservable.addOnce(()=>{clearTimeout(shadeWorkerTimer);shadeWorker?.dispose();});
        let shadeTrace:((sample:{start:number;duration:number;shade:boolean})=>void)|undefined;
        const getCityhallShadeWorkerStatus=()=>shadeWorker?.status;
        const inspectCityhallShade=(mode:'native'|'indexed'|'bounds'|'worker',record:typeof shadeTrace)=>{
          if(!usesShadeWorker)throw Error('Shade inspection requires a place with the shade worker');
          const casters=shadow.getShadowMap()?.renderList??[],started=performance.now();
          clearTimeout(shadeWorkerTimer);
          shadeWorker?.dispose();
          shadeWorker=mode==='worker'?prepareShadeInWorker(casters):undefined;
          shadeIntersections=mode==='indexed'?staticShadeRay(casters):undefined;
          shadeWorldBounds=mode==='bounds'||mode==='worker';
          shadeTrace=record;
          return {casters:casters.length,preparationMs:performance.now()-started};
        };
        const compareCityhallShade=(positions:readonly (readonly [number,number,number])[])=>{
          if(!usesShadeWorker||!scene||!player)throw Error('Shade comparison requires a place with the shade worker');
          const casters=shadow.getShadowMap()?.renderList??[],excluded=new Set(player.meshes);
          const direction=sun.direction.clone();
          const measured=positions.map(position=>{
            const feet=Vector3.FromArray(position);
            const native=inGroundShade(scene!,feet,direction,casters,excluded);
            const bounds=inGroundShade(scene!,feet,direction,casters,excluded,undefined,true);
            const worker=shadeWorker?inGroundShade(scene!,feet,direction,casters,excluded,undefined,true,readyIndexedShade):undefined;
            return {position,feet,native,bounds,worker};
          });
          const accelerated=staticShadeRay(casters);
          return measured.map(({feet,...record})=>({...record,indexed:inGroundShade(scene!,feet,direction,casters,excluded,accelerated)}));
        };
        const regionalBatching=isNewMapPlace(props.place)&&!!props.travel;
        const cityBatching=props.place==='myeongdong';
        const libraryBatching=props.place==='library'&&!!props.travel;
        const batchQuery=new URLSearchParams(location.search);
        const gangnamBatchReview=props.place==='gangnam'&&location.hostname==='127.0.0.1'&&
          batchQuery.has('qa')&&batchQuery.get('staticBatch')==='1'&&firstPerson;
        if(gangnamBatchReview)enabledMeshRoster=new EnabledMeshRoster(scene);
        // 3-3 (`gangnamBatch`): Gangnam's buildings arrive merged per sector and material, so
        // no 32 m cell held four meshes of one material; 128 m cells merge them across sectors.
        const gangnamBatching=props.place==='gangnam'&&!!props.travel&&!props.preview&&perfFlag('gangnamBatch');
        const baseCasters=shadow.getShadowMap()?.renderList??[];
        const farPartNames=new Set(farSpec?.parts.map(part=>part.name));
        const staticBaseMeshes=libraryBatching?container.meshes.filter(mesh=>!/Display_book|Checkout_book/.test(mesh.name)&&mesh.subMeshes?.length===1):gangnamBatchReview||gangnamBatching?container.meshes.filter(mesh=>!farPartNames.has(mesh.name)&&mesh.subMeshes?.length===1):container.meshes;
        // Static room/architecture rendering can batch independently of caster membership.
        const batchSources=regionalBatching||gangnamBatchReview||gangnamBatching||libraryBatching?staticBaseMeshes:baseCasters;
        const shadowBatches=regionalBatching||props.place==='sg_kampong'||cityBatching||gangnamBatchReview||gangnamBatching||libraryBatching?new StaticShadowBatches(scene,batchSources,
          regionalBatching||cityBatching||gangnamBatchReview||gangnamBatching||libraryBatching?{staticMeshes:new Set(staticBaseMeshes),cellSize:regionalBatching||gangnamBatching?128:32,maxGeometryBytes:16*1024*1024,quickCheck:perfFlag('batchCheck'),lightSet:perfFlag('batchLightSet'),providerLite:perfFlag('batchProviderLite'),
           // 3-9 (`gangnamWideBatch`): most buildings left after the 128 m pass share a material with
           // fewer than three neighbours in their cell; 384 m cells group them (arrival −40 draws, −62 with `batchLightSet`).
           ...gangnamBatching&&perfFlag('gangnamWideBatch')?{wide:{cellSize:384,maxGeometryBytes:4*1024*1024}}:{}}:
          {quickCheck:perfFlag('batchCheck'),lightSet:perfFlag('batchLightSet'),providerLite:perfFlag('batchProviderLite')}):undefined;
        if(shadowBatches&&gangnamBatchReview)shadowBatches.enabled=false;
        // 2-2 (`shadowMerge`): the shadow pass draws the remaining opaque rigid casters merged
        // per cell across materials; casters already in a per-material batch keep it.
        const shadowMerge=perfFlag('shadowMerge')&&props.travel&&!props.preview?new ShadowOnlyBatches(scene,shadowBatches?baseCasters.filter(mesh=>!shadowBatches.covers(mesh)):baseCasters,
          {observeUnfrozen:true,quickCheck:perfFlag('batchCheck'),...regionalBatching||cityBatching||gangnamBatching||libraryBatching?{staticMeshes:new Set(staticBaseMeshes)}:{},
           // 3-8 (`cityShadowMerge`): Myeongdong's shop façades and walls (up to 20,000 vertices)
           // join the per-cell depth meshes too, stored compactly within a 16 MB budget.
           ...cityBatching&&perfFlag('cityShadowMerge')?{maxMeshVertices:20_000,maxGeometryBytes:16*1024*1024,compact:true}:{}}):undefined;
        const bindShadowBatches=()=>{
          shadowBatches?.bind(shadow);if(shadowMerge?.stats.groups)shadowMerge.bind(shadow);
        };
        bindShadowBatches();
        const fineDetails=props.travel?new FineDetailLod(scene,staticBaseMeshes):undefined;
        fineDetails?.setOriginal(activeQuality==='high');fineDetails?.bind(shadow);
        const shadeWorkerAllowed=()=>{
          if(!usesShadeWorker||!props.travel||props.preview||props.travel.state.mode==='free')return false;
          const query=new URLSearchParams(location.search);
          return !(location.hostname==='127.0.0.1'&&query.has('qa')&&query.get('shade')==='manual');
        };
        // 1-5 (`shadeEarly`): build the ground-shade indexes under the loading screen,
        // so the first seconds after reveal do not fall back to native triangle picking.
        if(perfFlag('shadeEarly')&&shadeWorkerAllowed())shadeWorker=prepareShadeInWorker(shadow.getShadowMap()?.renderList??[],{spread:perfFlag('shadeIndexAll')});
        // The library hub opens country cards directly; hands stay lazy there.
        if(!props.travel||props.place!=='library')player.prepareFirstPersonHands();
        const prepareSingapore=isSingaporePlace(props.place)||isEgyptPlace(props.place);
        // These dense streets stream optional geometry into a light-heavy scene.
        // Let local/cached geometry settle before the first visible shader pass.
        // A slow optional request must never block entry on a mobile connection.
        const streetWarm=!!props.travel&&perfFlag('streetWarm')&&(props.place==='gangnam'||props.place==='myeongdong');
        if(streetWarm){
          let timer:number|undefined;
          const pending=[scenery?.geometryLods.startLoading(),streetLife?.geometryLods?.startLoading()];
          try{await Promise.race([Promise.allSettled(pending),new Promise(resolve=>{timer=window.setTimeout(resolve,1800);})]);}
          finally{window.clearTimeout(timer);}
          if(dead)return;
        }
        // 1-5 (`prewarmAll`): every place compiles each material variant, hidden ones
        // included, and the shadow depth programs under the loading screen.
        // The café switches between the window, reflective counter and seating area.
        // Compile those variants while the loading cover is still visible.
        const prewarmAll=perfFlag('prewarmAll')||(!!props.travel&&props.place==='cafe'&&perfFlag('cafeWarm'));
        if(prepareSingapore||prewarmAll){
          if(prepareSingapore){
            if(latest.current.travel){travelWorld?.update(latest.current.travel,0,true,language.current);singaporeMaterials?.update(latest.current.travel.weather,0);}
            const pose=player.getPose().position;findRoute(world,pose,pose);
          }
          const representatives=new Map<string,AbstractMesh>();
          for(const mesh of scene.meshes)if(mesh.material&&mesh.getTotalVertices()>0){const key=mesh.material.uniqueId+':'+mesh.numBoneInfluencers+':'+!!mesh.skeleton+(prewarmAll?':'+mesh.getClassName()+':'+!!mesh.hasThinInstances:'');representatives.set(key,mesh);}
          // Extra warm-up is best effort: a variant that fails here compiles on first use as before.
          const optional=(work:Promise<void>)=>work.catch(()=>undefined);
          const compiling=[...representatives.values()].map(mesh=>prepareSingapore?mesh.material!.forceCompilationAsync(mesh):optional(mesh.material!.forceCompilationAsync(mesh)));
          if(prewarmAll)for(const light of scene.lights){const generator=light.getShadowGenerator?.() as {forceCompilationAsync?(options?:object):Promise<void>}|null;if(generator?.forceCompilationAsync)compiling.push(optional(generator.forceCompilationAsync()));}
          await Promise.all(compiling);
          if(dead)return;
        }
        // 12-08 (`revealLights`): every later glTF load raises each scene material's light limit to
        // the scene's light count (Babylon's loader does this), which recompiled the whole library
        // in the first second after the reveal. Apply that same limit now so the reveal shows the
        // final lighting and later loads change nothing.
        const settleLightLimits=()=>{const count=scene!.lights.length;for(const material of scene!.materials){const m=material as typeof material&{maxSimultaneousLights?:number};if(m.maxSimultaneousLights!==undefined&&m.maxSimultaneousLights<count)m.maxSimultaneousLights=count;}};
        const revealLights=perfFlag('revealLights')&&!!props.travel&&props.place==='library';
        // 12-08 (`revealAssets`): the library hub's archive models finish loading before reveal.
        if(perfFlag('revealAssets')&&travelWorld instanceof TravelWorld){await travelWorld.settleArchiveAssets();if(dead)return;}
        if(revealLights)settleLightLimits();
        // 3-11 (`outlineWarm`): compile the interaction focus outline before reveal.
        if(perfFlag('outlineWarm')&&travelWorld instanceof TravelWorld){await travelWorld.prewarmOutline();if(dead)return;}
        // 3-11 (`sightGrid`): index interaction sight triangles before reveal.
        if(perfFlag('sightGrid')&&travelWorld instanceof TravelWorld){await travelWorld.prewarmSight();if(dead)return;}
        if(gizaProps){await gizaProps.warm();if(dead)return;}
        if(groundDrift){await groundDrift.prepare();if(dead)return;}
        let readyFrames=0;
        // 12-08 (`revealWarm`): once the first library hub is ready, draw one frame under the cover
        // with frustum clipping off so the main camera pass builds every shader and program now
        // instead of in the first frames after the reveal; then wait for two ordinary frames.
        const revealWarm=perfFlag('revealWarm')&&!!props.travel&&(props.place==='library'||streetWarm||props.place==='cafe'&&perfFlag('cafeWarm'))&&!prepareSingapore;
        let revealWarmed=!revealWarm;
        const warmCameraPass=()=>{if(revealLights)settleLightLimits();const skip=scene!.skipFrustumClipping;scene!.skipFrustumClipping=true;try{scene!.render();}finally{scene!.skipFrustumClipping=skip;}};
        const announceReady=()=>{if(dead||renderReady)return;if(residentialCamera){engine!.setHardwareScalingLevel(1);engine!.setSize(1280,720,true);el.dataset.residentialReady=new URLSearchParams(location.search).get('reviewToken')??'ready';}renderReady=true;
        if(props.place==='gangnam'&&firstPerson&&!enabledMeshRoster)enabledMeshRoster=new EnabledMeshRoster(scene!);
        if(props.place==='sg_rainforest'){
          const queryMeshes=new Set(worldMeshes.filter(mesh=>mesh.metadata?.queryOnly&&mesh.layerMask===0));
          if(queryMeshes.size)enabledMeshRoster=new EnabledMeshRoster(scene!,{renderOnly:true,omitFromRender:queryMeshes});
        }else if(props.place==='eg_giza'&&gizaProps){
          enabledMeshRoster=new EnabledMeshRoster(scene!,{renderOnly:true});
        }
        setStatus('ready');latest.current.onReady(controls!);
        if(shadeWorkerAllowed()){
          // With an early pass (1-5), this one only queues casters that arrived since.
          const early=shadeWorker;
          shadeWorkerTimer=setTimeout(()=>{
            if(dead)return;
            const late=prepareShadeInWorker(shadow.getShadowMap()?.renderList??[],{spread:perfFlag('shadeIndexAll')});
            shadeWorker=early?{dispose(){early.dispose();late.dispose();},get status(){const a=early.status,b=late.status;return {scheduled:a.scheduled+b.scheduled,prepared:a.prepared+b.prepared,pending:a.pending+b.pending};}}:late;
          },0);
        }
        if(import.meta.env.DEV||(location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).has('qa')))(window as unknown as {lifeDebug?:unknown}).lifeDebug={inputState:()=>({paused:latest.current.paused,ready:renderReady,keys:[...keys],locked:actionInputLocked(),busy:travelWorld?.busy,photo:!!latest.current.travel?.photo,hidden:document.hidden,seated:!!latest.current.travel&&isTravelSeated(latest.current.travel.state)}),getTravelState:()=>latest.current.travel?.state,getWeatherFrame:()=>latest.current.travel?.weather,getColdReaction:()=>latest.current.travel?.coldReaction?.(),scene,camera,world,meta,controls,player,travelWorld,scenery,namsanBackdrop,crowd,backgroundResidents,nearbyResidents,signAtlas,gizaProps,newMapScenery,streetLife,architecture,review,outdoorEnvironment,distantLights,observatoryDepth,forestLod,roomLod:roomSpec||roomIndexSpec?baseRangeLod:undefined,windowLod:windowSpec||windowIndexSpec?baseRangeLod:undefined,khufuLod,farArchitecture,framePacer,fatigueVision,get renderProfile(){return profileFor(activeQuality,shadow instanceof CascadedShadowGenerator);},get enabledMeshRoster(){return enabledMeshRoster;},shadowBatches,shadowMerge,get farCascade(){return farCascade;},fineDetails,groundDrift,readySkip:()=>readySkipStats(scene!),graphicsQuality:()=>activeQuality,getRouteWorld:()=>travelWorld instanceof EgyptWorld?travelWorld.routeWorld:world,routeTo:(point:number[])=>travelWorld instanceof EgyptWorld?travelWorld.findRoute(point):findRoute(world!,player!.position.asArray(),point),qa:{currentStep,hotDrinkPending,TUTORIAL_START,TUTORIAL_WALK_TARGET,lapTarget,pendingActivity,isPhotoMission,photoSubjects,findRoute,inspectCityhallShade,compareCityhallShade,getCityhallShadeWorkerStatus,shadeCoverage:()=>({worker:shadeWorker?.status,custom:!!shadeIntersections,...shadeCoverage(shadow.getShadowMap()?.renderList??[])})},samplePerformance:(durationMs:number,captureGpu=true)=>import('./architectureMetrics').then(({sampleArchitecture})=>sampleArchitecture(scene!,durationMs,captureGpu)),teleport:(x:number,z:number)=>{if(player&&world){const p=resolvePlayerSpawn(world,[x,0,z],player.position.asArray());player.position.copyFrom(vec(p));poseChanged=true;}},getState:()=>latest.current.state};
        // Optional geometry must not add loader pending-data before the first
        // ready latch. The original scene remains usable while these arrive.
        if(!streetWarm){void scenery?.geometryLods.startLoading();void streetLife?.geometryLods?.startLoading();}
        void journeyProps?.startLoadingLods();
        if(perfRecorder&&(window as unknown as {lifeDebug?:object}).lifeDebug)Object.assign((window as unknown as {lifeDebug:object}).lifeDebug,{perf:perfRecorder});
        if(residentialQa)void import('./ResidentialQa').then(({startResidentialQa})=>startResidentialQa((window as any).lifeDebug,el));
        };
        let lastBodyBreath=0;
        const localRooms=newMapRooms[props.place]??[];
        let cameraRoomId:string|undefined;
        let smoothSpeed=0,exposureClock=0,footIndex=0,walkClock=0;let walkFrom:Vector3|undefined;
        player.setFootstepListener(event=>{
          const bridge=latest.current.travel;if(!bridge||!renderReady||latest.current.paused||bridge.photo||document.hidden)return;
          const protectedSpace=protectionAt(newMapRooms[props.place]??[],player!.position.asArray());
          const roof=protectedSpace.blocksRain||props.place==='sg_kampong'&&(player!.position.x<-5.8||player!.position.x>5.7);
          const surface=protectedSpace.indoors?'wood':props.place==='eg_giza'||props.place==='eg_siwa'?'earth':fixed||props.place==='sg_rainforest'?'wood':props.place==='gangnam'||props.place==='ru_tiksi_town'||props.place==='ru_tiksi_station'?'snow':props.place==='namsan'&&bridge.weather.season==='autumn'?'leaves':props.place==='rw_musanze'||props.place==='rw_kinigi'||props.place==='ru_tiksi_tundra'?((bridge.weather.wetness??0)>.2?'mud':'earth'):!roof&&(bridge.weather.rainIntensity>0||(bridge.weather.wetness??0)>.2)?'wet':'stone';
          bridge.onEffect?.(-1,`foot:${props.place}:${++footIndex}:${surface}`);
          if(new URLSearchParams(location.search).has('metrics'))el.dataset.lastFootfall=JSON.stringify({...event,time:performance.now(),surface});
        });
        // Pace before the engine updates its clock: 24 fps needs alternating
        // display intervals on 60 Hz screens, while movement stays time based.
        const framePacer=new FramePacer(),guardResolution=perfFlag('resolutionGuard'),idleTickWork=perfFlag('idleTicks');
        // 1-4: one footprint ray per skipped display tick; the exposure tick finishes any rest.
        let idleShade:(()=>void)|undefined;
        const skippedTick=idleTickWork?()=>{if(!dead&&!document.hidden)idleShade?.();}:undefined;
        // Keep stationary menus cheap. Pickup and tasting still animate in a paused world.
        const targetRate=()=>{
          const view=latest.current.travel?.serving;
          const active=view&&(!serving||serving.token!==view.token||serving.needsPlayRate(view));
          return latest.current.paused&&!active?15:frameRate(latest.current.quality);
        };
        engine.maxFPS=undefined;engine.customAnimationFrameRequester=pacedFrameRequester(framePacer,targetRate,window.requestAnimationFrame.bind(window),window.cancelAnimationFrame.bind(window),skippedTick);
        engine.runRenderLoop(()=>{
          if(dead||!scene||!engine||!camera)return;
          if(document.hidden||(renderReady&&latest.current.renderCovered)){perfRecorder?.suspend();last=performance.now();return;}
          // Menus keep a responsive preview without rendering at full speed.
          const requestedQuality=residentialQa?'standard':review?.quality??latest.current.quality;
          if(activeQuality!==requestedQuality){
            activeQuality=requestedQuality;
            const cascaded=shadow instanceof CascadedShadowGenerator;
            if(cascaded!==cascadedFor(activeQuality)||shadow.mapSize!==shadowSizeFor(activeQuality)||shadow.filteringQuality!==shadowFilterQuality(activeQuality)){
              const casters=shadow.getShadowMap()?.renderList?.slice()??[];
              shadowBatches?.unbind();shadowMerge?.unbind();farCascade?.dispose();farCascade=undefined;shadow.dispose();shadow=createShadows(activeQuality);baseRangeLod?.useOriginalInPass(shadow.getShadowMap());
              for(const caster of casters)if(!caster.isDisposed())shadow.addShadowCaster(caster,false);
              bindShadowBatches();fineDetails?.bind(shadow);
            }else{
              // The existing target retains its caster bindings, so the new
              // quality can render fresh shadows without rebuilding the map.
              shadow.getShadowMap()?.resetRefreshCounter();
            }
            if(cachedShadowPlace&&!(shadow instanceof CascadedShadowGenerator)){const map=shadow.getShadowMap();if(map)map.refreshRate=0;}
            const localShadowSize=768;
            for(const localShadow of localShadows){
              if(localShadow.mapSize!==localShadowSize)localShadow.mapSize=localShadowSize;
              localShadow.getShadowMap()?.resetRefreshCounter();
            }
            configurePlayerQuality();configureStreetReflections(activeQuality);configureContact(activeQuality);configureBloom(activeQuality);backgroundResidents?.setQuality(activeQuality,props.place==='cityhall'&&activeQuality==='high'?playerShadow!:shadow);backgroundResidents?.setShadowCasting(props.place!=='cityhall'||activeQuality==='high');streetLife?.setQuality(activeQuality);resize();
          }
          const now=performance.now(),frameInterval=now-last,frameSeconds=Math.max(0,frameInterval/1000),realDt=Math.min(.15,frameSeconds);last=now;
          const motion=latest.current.travel?.sensory;
          const slow=motion==='off'?0:motion==='reduced'?.35:1;
          const dt=highland?realDt*(1-(1-highland.pace)*slow):realDt;
          // Redraw the cached hub shadow only when its casters or the book's step change.
          if(props.place==='library'&&props.travel){const hub=latest.current.travel?.state,key=[shadow.getShadowMap()?.renderList?.length??0,hub?.mode,hub?.hubIndex].join('|');if(key!==cachedShadowKey){cachedShadowKey=key;shadow.getShadowMap()?.resetRefreshCounter();}}
          if(review)elapsed=review.fixedSeconds;else if((!latest.current.paused||latest.current.travel?.dialogue&&!isNewMapPlace(props.place))&&!document.hidden)elapsed+=dt;
          if(!player||!world)return;
          const actionNonce=latest.current.travel?.request?.nonce;if(actionNonce!==inputActionNonce){inputActionNonce=actionNonce;if(actionNonce!==undefined)clear();}
          const frameStart=player.position.clone();
          const state=latest.current.state;libraryPortal?.setEnabled(!latest.current.travel&&state.stage==='plaza_outbound');const velocity={x:0,z:0};
          const canWalk = renderReady && !actionInputLocked() && !travelWorld?.busy && !latest.current.travel?.photo &&
            !(latest.current.travel && isTravelSeated(latest.current.travel.state)) &&
            !latest.current.paused && !latest.current.cinematic && !document.hidden;
          if(canWalk){
            const k=(key:string,arrow:string)=>keys.active(key,now)||keys.active(arrow,now)||pad.current.active(key,now)?1:0;
            const direction=cameraMovement(player.yaw,k('w','arrowup')-k('s','arrowdown')+stick.current.y,k('d','arrowright')-k('a','arrowleft')+stick.current.x);
            const locked=!(travelWorld instanceof EgyptWorld&&travelWorld.riding)&&(latest.current.travel?vitalityRunLocked(activeProgress(latest.current.travel.state).vitals):false);if(locked&&runInput.current.running){runInput.current.clear();setRunning(false);}
            const effectiveRunning=runInput.current.running&&!locked;
            runBlend+=((effectiveRunning?1:0)-runBlend)*(1-Math.exp(-dt*9));
            const moving=!!(direction.x||direction.z);const thermal=latest.current.travel?.state.mode==='country'?vitalitySpeed(activeProgress(latest.current.travel.state).vitals):1;
            const desired=latest.current.travel?playerSpeed(!!fixed,effectiveRunning)*thermal:(fixed?1.7:movementSpeed(props.place,false))*(1+runBlend*.5);
            const desiredYaw=-Math.atan2(direction.x,-direction.z),turnError=Math.abs(Math.atan2(Math.sin(desiredYaw-player.root.rotation.y),Math.cos(desiredYaw-player.root.rotation.y)));const turning=latest.current.travel&&!firstPerson?turnMovementFactor(turnError):1;
            smoothSpeed=approachSpeed(smoothSpeed,moving?desired*turning:0,dt);const speed=smoothSpeed;
            if(!(travelWorld instanceof EgyptWorld&&travelWorld.move(direction,dt,effectiveRunning,latest.current.travel?.followRide?route:undefined))){
            let q=direction.x||direction.z
              ?stepPlayer(world,player.position,{x:direction.x*speed*dt,z:direction.z*speed*dt},dt)
              :player.position;
            if(latest.current.travel&&props.place==='gangnam'&&!activeProgress(latest.current.travel.state).crossingStarted&&!activeProgress(latest.current.travel.state).completed.includes('crossing')&&inCrossing(q)&&!inCrossing(player.position))q=player.position;
            velocity.x=(q.x-player.position.x)/Math.max(dt,.001);velocity.z=(q.z-player.position.z)/Math.max(dt,.001);
            if(Math.hypot(velocity.x,velocity.z)>.01)poseChanged=true;
            player.position.set(q.x,groundHeight(world,q.z,q.x),q.z);
            }
          }
          // Consume both held and released edges once per frame, including
          // blocked frames so a tap during an interaction never moves later.
          keys.sampled();pad.current.sampled();
          if(firstPerson)player.updateFirstPersonGroundHeight(canWalk&&!player.riding&&latest.current.travel?.sensory!=='off'?dt:0);
          if(libraryPortal?.isEnabled()&&renderReady&&!latest.current.preview&&!(latest.current.paused||!!latest.current.cinematic)&&elapsed>=settlingUntil&&Math.hypot(player.position.x-libraryPortal.position.x,player.position.z-libraryPortal.position.z)<=libraryEntry!.radius)latest.current.onEnter();

          if(review){const shot=architectureCameras[review.camera];camera.position.copyFromFloats(shot.position[0],shot.position[1],shot.position[2]);camera.setTarget(Vector3.FromArray([...shot.target]));}
          else {
            const active=latest.current.cinematic;
            if(active!==scenicId){if(scenicId)camera.fov=baseFov;scenicId=active;scenicTime=latest.current.state.cinematicTime??0;scenicEnded=false;clear();}
            // Restore any cutaway wall and the follow camera before applying a scenic shot.
            if(!photoDirector?.active&&!latest.current.travel?.photo){
              const room=localRooms.length?retainedRoom(localRooms,player.position.asArray(),cameraRoomId):undefined;
              cameraRoomId=room?.id;
              const bounds=fixed?{...world.walkBounds,ceilingY:props.place==='library'?3.6:props.place==='observatory'?3.4:3.1}:room?.kind==='interior'?{...world.walkBounds,ceilingY:room.ceilingY}:undefined;
              if(firstPerson){if(!latest.current.paused||!actionInputLocked())player.frameFirstPerson(baseFov,undefined,bounds?.ceilingY);}
              else player.updateCamera(latest.current.paused?0:dt,cameraOccluders,(z,x)=>groundHeight(world!,z,x),bounds,cameraIntersections);
            }
            if(active&&renderReady){
              if(scenicSequences[active].place!==props.place){if(!scenicEnded){scenicEnded=true;latest.current.onCinematicEnd?.(active);}}
              else {
                if(!latest.current.paused&&!document.hidden)scenicTime+=frameSeconds;
                if(Math.floor(scenicTime)>(latest.current.state.cinematicTime??0)&&scenicTime<scenicDuration(active))latest.current.onCinematicProgress?.(active,Math.floor(scenicTime));
                player.restoreCameraOcclusion();
                const shot=sampleScenicShot(active,scenicTime,reducedMotion.matches);
                if(active==='rain_arrival'&&scenicTime<5)shot.position[0]+=(meta.bounds?.[0]??-3.1)+3.1;
                camera.position.copyFrom(vec(shot.position));camera.setTarget(vec(shot.target));camera.fov=shot.fov;
                if(scenicTime>=scenicDuration(active)&&!scenicEnded){scenicEnded=true;latest.current.onCinematicEnd?.(active);}
              }
            }
          }
          if(latest.current.travel&&renderReady)singaporeMaterials?.update(latest.current.travel.weather,latest.current.paused?0:dt);
          if(latest.current.travel&&renderReady)player.setWardrobe(latest.current.travel.outfit,latest.current.travel.request?.kind==='clothe');
          if(latest.current.travel&&renderReady)travelWorld?.update(latest.current.travel,dt,latest.current.paused||document.hidden,language.current);
          velocity.x=(player.position.x-frameStart.x)/Math.max(dt,.001);velocity.z=(player.position.z-frameStart.z)/Math.max(dt,.001);if(Math.hypot(velocity.x,velocity.z)>.01)poseChanged=true;
          const effectiveRunning=runInput.current.running&&!travelWorld?.busy&&!(travelWorld instanceof EgyptWorld&&travelWorld.riding)&&!((latest.current.travel?vitalityRunLocked(activeProgress(latest.current.travel.state).vitals):false));
          player.animate(dt,velocity,effectiveRunning,(latest.current.paused||!!latest.current.cinematic)||document.hidden);
          const bridge=latest.current.travel;
          if(bridge){
            const amount=bridge.sensory==='off'?0:bridge.sensory==='reduced'?.25:1;
            const effect=vitalityEffectStrength(activeProgress(bridge.state).vitals),cause=vitalityCause(activeProgress(bridge.state).vitals);
            const fatigue=vitalitySensoryPlan(activeProgress(bridge.state).vitals,bridge.sensory??'full');
            fatigueVision?.update(fatigue.blur,dt,bridge.state.mode!=='country'||!!bridge.photo||latest.current.paused||!!latest.current.cinematic||document.hidden,fatigue.heat);
            player.setHeat(bridge.state.mode==='country'&&!bridge.photo&&!latest.current.paused&&!latest.current.cinematic&&!document.hidden?fatigue.heat:0);
            if(highland&&canWalk&&!bridge.request&&!bridge.dialogue){
              const before=highland.stage;
              const underRoof=protectionAt(localRooms,player.position.asArray()).blocksRain;
              const stage=highland.advance(realDt,Math.hypot(velocity.x,velocity.z)>.05,effectiveRunning,underRoof);
              if(before==='slow'||stage==='slow'||stage==='faint'){
                bridge.onHillFade?.(motion==='off'?0:highland.fade);
              }
              if(before!==stage){
                if(stage==='slow')warmClinic();
                bridge.onHillStage?.(stage);
                if(stage==='faint')highland.recovered();
              }
            }
            const coldVisible=!bridge.photo&&!bridge.dialogue&&!latest.current.cinematic&&!latest.current.paused&&!document.hidden;
            const cold=coldVisible?bridge.coldReaction?.()??0:0;
            player.setCold(Math.max(cold,bridge.state.mode==='country'&&cause==='cold'&&coldVisible?effect:0)*amount);
            coldBreath?.update(cold*amount,dt);
            player.setFatigue(bridge.state.mode==='country'&&!bridge.photo&&!latest.current.cinematic?vitalityPoseStrength(activeProgress(bridge.state).vitals,bridge.sensory):0);
            const breathSerial=bridge.bodyBreathSerial?.()??0;
            if(breathSerial!==lastBodyBreath){lastBodyBreath=breathSerial;player.syncFatigueBreath();}
            // Only the guided trip consumes stamina or advances weather objectives.
            if(bridge.state.mode==='country'&&renderReady&&!latest.current.paused&&!bridge.photo&&!document.hidden){
              walkFrom??=frameStart.clone();walkClock+=dt;if(walkClock>=.1){bridge.onWalkSample?.(props.place,walkFrom.asArray(),player.position.asArray(),walkClock,effectiveRunning);walkFrom=player.position.clone();walkClock=0;}
              exposureClock+=dt;
              const shaded=bridge.weather.rainIntensity<.05,sampler=shadeTrace?undefined:shadeSampler;
              const shadeScene=scene,shadePlayer=player,shadeQuery=():GroundShadeQuery=>({scene:shadeScene,feet:shadePlayer.position,sunDirection:sun.direction,casters:shadow.getShadowMap()?.renderList??[],excluded:new Set(shadePlayer.meshes),
               intersects:shadeIntersections,filterWorldBounds:shadeWorldBounds,indexed:shadeWorker?readyIndexedShade:undefined});
              if(sampler){if(!shaded){sampler.reset();idleShade=undefined;}else if(exposureClock<.25){if(idleTickWork)idleShade=()=>sampler.step(shadeQuery());else sampler.step(shadeQuery());}}
              if(exposureClock>=.25){
                const shadeStart=shadeTrace?performance.now():0;
                idleShade=undefined;
                const shade=shaded&&(sampler?sampler.take(shadeQuery()):inGroundShade(scene,player.position,sun.direction,shadow.getShadowMap()?.renderList??[],new Set(player.meshes),shadeIntersections,shadeWorldBounds,shadeWorker?readyIndexedShade:undefined));
                shadeTrace?.({start:shadeStart,duration:performance.now()-shadeStart,shade});
                const moving=Math.hypot(velocity.x,velocity.z)>=.05;bridge.onExposure?.(props.place,player.position.asArray(),Math.min(exposureClock,1),shade,!moving,effectiveRunning,moving);exposureClock=0;
              }
            }else{
              exposureClock=0;walkClock=0;walkFrom=undefined;shadeSampler?.reset();idleShade=undefined;
              // Skipping inactive telemetry must not reset active walking acceleration.
              if(!renderReady||latest.current.paused||bridge.photo||document.hidden)smoothSpeed=0;
            }
          }

          const libraryOutsideShot=!!libraryExterior&&latest.current.cinematic==='rain_arrival'&&scenicTime>=5;
          libraryExterior?.setExteriorShot(libraryOutsideShot);
          if(libraryExterior){
            const span=libraryOutsideShot?55:shadowSpan;
            sun.orthoLeft=-span;sun.orthoRight=span;sun.orthoTop=span;sun.orthoBottom=-span;
            for(const root of container.rootNodes)root.setEnabled(!libraryOutsideShot);
            player.root.setEnabled(!libraryOutsideShot);
            for(const mesh of [...(journeyProps?.meshes??[]),...(scenery?.meshes??[])])mesh.isVisible=!libraryOutsideShot;
          }
          if(streetShot){camera.position.copyFrom(vec(streetShot.position));camera.setTarget(vec(streetShot.target));player.root.setEnabled(false);}
          singaporeArchitecture?.setLocale(language.current);
          architecture?.update(camera.position);
          const sceneWeather=weatherFor(latest.current.state);
          const sceneSeason=latest.current.seasonOverride??sceneWeather.season;
          scenery?.update(player.position,now/1000,sceneSeason,!!latest.current.travel?.photo);
          streetLife?.geometryLods?.setPinned(!!latest.current.travel?.photo);
          journeyProps?.update(camera.position,sceneSeason,!!latest.current.travel?.photo);
          crowd?.update(review?0:dt,camera.position,(latest.current.paused||!!latest.current.cinematic)||document.hidden);
          const clothingView=latest.current.travel?.state.mode==='country'&&currentStep(latest.current.travel.state).kind==='clothe';
          // Scenic looks sweep the camera around the player, so a passer-by standing beside them would fill the frame.
          const lookRequest=latest.current.travel?.request,lookView=latest.current.travel?.state.mode==='country'&&!!lookRequest&&['inspect','view'].includes(lookRequest.kind)&&!lookRequest.travelAction&&!lookRequest.water;
          const viewClearance=clothingView||lookView;
          if(backgroundResidents){
            const rainy=latest.current.weatherOverride?latest.current.weatherOverride==='rain':sceneWeather.rainIntensity>.12;
            const wardrobe=nearbyResidents||props.place==='cityhall'?visitorWardrobe(props.place,sceneSeason,rainy):crowdWardrobe(props.place,sceneSeason);
            if(wardrobe!==lastResidentWardrobe){
              lastResidentWardrobe=wardrobe;
              if(nearbyResidents)void nearbyResidents.select(wardrobe);
              else void backgroundResidents.setWardrobe(wardrobe,scene);
            }
          }
          backgroundResidents?.update(review?0:dt,camera.position,(latest.current.paused||!!latest.current.cinematic)||document.hidden,player.position,isEgyptPlace(props.place)&&latest.current.travel?.state.eg.egypt?.mount.mode==='riding',latest.current.weatherOverride?latest.current.weatherOverride==='rain':sceneWeather.rainIntensity>.12,streetLife?.walkingPositions,viewClearance);
          fineDetails?.setOriginal(activeQuality==='high'||!!latest.current.travel?.photo);
          gizaProps?.update(dt,camera.position,activeQuality,shadow,{fov:camera.fov,height:engine.getRenderHeight(),
           locked:!!(latest.current.travel?.photo||photoAlbedos?.isCapturing||latest.current.paused)});
          newMapScenery?.update(document.hidden||latest.current.paused?0:dt,camera.position,activeQuality,shadow,reducedMotion.matches?0:latest.current.travel?.sensory==='off'?0:latest.current.travel?.sensory==='reduced'?.3:1+(latest.current.travel?.weather.gustStrength??0));
          streetLife?.update(review?0:dt,camera.position,player.position,(latest.current.paused||!!latest.current.cinematic)||document.hidden,travelWorld?.trafficStop??false,viewClearance);
          if(nearbyResidents&&backgroundResidents)nearbyResidents.update(review||latest.current.paused||latest.current.cinematic||document.hidden?0:dt,camera.position,[...backgroundResidents.visibleAnchors,...streetLife?.visibleAnchors??[]]);
          const weather=latest.current.preview?previewWeatherFrame(latest.current.seasonOverride??'summer',latest.current.timeOverride??14,latest.current.weatherOverride==='rain'):sceneWeather;
          if(squallCloth){
            const level=latest.current.travel?.sensory;
            squallCloth(weather,latest.current.paused||document.hidden?0:dt,level==='off'?0:reducedMotion.matches||level==='reduced'?.22:1);
          }
          snowfall?.update(camera.position,elapsed,weather.snowIntensity??0,activeQuality);
          snowBanks?.update(weather.season==='winter');
          const rainAmount=latest.current.weatherOverride?(latest.current.weatherOverride==='rain'?1:0):weather.rainIntensity;
          const raining=rainAmount>0;
          const overcast=latest.current.weatherOverride?(raining?1:0):clamp((weather.cloudCover-.2)/.75);
          const stormStrength=smooth(overcast)*(.65+.35*clamp(rainAmount/.8));
          skyMaterial.setFloat('cloudTime',elapsed);
          const lightingFrame=[latest.current.timeOverride??state.minute,latest.current.seasonOverride??weather.season,rainAmount,overcast,latest.current.travel?.weather.wetness,activeQuality,review?renderReady:undefined].join('|');
          if(lastStage!==state.stage||lastRain!==raining||lightingFrame!==lastLightingFrame){
            lastLightingFrame=lightingFrame;
            if(import.meta.env.DEV)el.dataset.lightingUpdates=String(++lightingUpdates);
            lastRain=raining;
            const clockMinute=latest.current.timeOverride===undefined?(latest.current.cinematic==='autumn_dusk'?duskMinute(scenicTime):state.minute):latest.current.timeOverride*60;
            let finalExposure=scene.imageProcessingConfiguration.exposure;
            const minute=props.place==='gangnam'?gangnamLightingMinute(clockMinute):clockMinute;
            const season=latest.current.seasonOverride??weather.season;
            renderMeter?.(weather);
            const visit=weather.visitId?visitProfiles[weather.visitId as keyof typeof visitProfiles]:undefined;
            const newSun=isNewMapPlace(props.place)&&visit?solarPosition(visit.dateTime,props.place==='ru_tiksi_station'?71.58:visit.latitude,props.place==='ru_tiksi_station'?128.92:visit.longitude):undefined;
            const dusk=newSun?smooth(clamp((12-newSun.elevationDeg)/18)):smooth(clamp((minute-(season==='winter'?16*60+45:17*60))/75)),night=newSun?smooth(clamp(-newSun.elevationDeg/12)):smooth(clamp((minute-(season==='winter'?17*60+20:18*60+15))/45));
            const scenicDusk=props.place==='observatory'&&season==='autumn'?Math.max(dusk,smooth(clamp((minute-990)/85))):dusk;
            const daySky=season==='winter'?colour('#b9c5cb'):colour('#a9c9dd');
            const sky=Color3.Lerp(Color3.Lerp(daySky,colour(props.place==='observatory'?'#d9a77b':'#c6a994'),scenicDusk),colour('#182c43'),night);
            const actualSky=Color3.Lerp(sky,Color3.Lerp(colour('#3c4b54'),colour('#101b29'),night),stormStrength*.92);
            const skyTop=Color3.Lerp(Color3.Lerp(colour('#8eb9d4'),colour('#758c9e'),scenicDusk),colour('#0d1c33'),night);
            sun.direction.set(.58,-(.72*(1-dusk)+.13*dusk),fixed?.4:-.4).normalize();updateScenerySunPosition();
            skyMaterial.setColor3('horizon',actualSky);skyMaterial.setColor3('zenith',Color3.Lerp(skyTop,Color3.Lerp(colour('#26333e'),colour('#0b1420'),night),stormStrength*.94));skyMaterial.setVector3('sunDirection',sun.direction.scale(-1));skyMaterial.setFloat('sunlight',(1-night)*(1-overcast*.88));skyMaterial.setFloat('sunset',props.place==='observatory'?scenicDusk*(1-night):0);skyMaterial.setFloat('cloudCover',latest.current.weatherOverride?(raining?.95:.3):weather.cloudCover);skyMaterial.setFloat('cloudTime',elapsed);skyMaterial.setFloat('night',night);skyMaterial.setFloat('stormStrength',stormStrength);skyMaterial.setFloat('urbanNight',props.place==='gangnam'?night:0);skyMaterial.setFloat('cityGlow',props.place==='observatory'?night*(1-stormStrength*.75):0);
            scene.clearColor=new Color4(actualSky.r,actualSky.g,actualSky.b,1);scene.fogColor=actualSky;
            scene.fogDensity=props.place==='observatory'?.000090-night*.000035:fixed?0:raining?.003:.0012;
            if(egyptProfile){
              const horizon=Color3.Lerp(colour(egyptProfile.horizon),colour('#182c43'),night);
              skyMaterial.setColor3('horizon',horizon);skyMaterial.setColor3('zenith',Color3.Lerp(colour(egyptProfile.zenith),colour('#0d1c33'),night));
              scene.fogColor=horizon;scene.fogDensity=egyptProfile.fogDensity;scene.clearColor=new Color4(horizon.r,horizon.g,horizon.b,1);
              sun.direction.copyFromFloats(...egyptProfile.sunDirection).normalize();sun.position.copyFrom(camera.position.subtract(sun.direction.scale(150)));skyMaterial.setVector3('sunDirection',sun.direction.scale(-1));
              hemi.groundColor=colour(egyptProfile.ground).scale(.48);
            }
            if(props.place==='sg_rainforest'){scene.fogColor=colour('#789478');scene.fogDensity=weather.phase==='after_shower'?.0035:.008;}
            scene.shadowsEnabled=!(props.travel&&props.place==='gangnam'&&night>.9);
            sun.diffuse=Color3.Lerp(colour(props.place==='namsan'&&season==='autumn'?'#ffe0a9':'#fff2d6'),colour('#ffb673'),dusk);if(raining)sun.diffuse=colour('#cad8e0');
            sun.intensity=(fixed?(lightmap?.75:1.5):2.3)*(1-night*.98)*(1-overcast*.8);if(props.place==='cityhall')playerSunBase=sun.intensity;
            hemi.intensity=(fixed?(lightmap?.26:.45):.38)*(1-night*.65)*(1-overcast*.12);hemi.diffuse=Color3.Lerp(props.place==='namsan'&&season==='autumn'?new Color3(1,.93,.82):new Color3(.90,.94,1),new Color3(.54,.64,.86),night);
            scene.environmentIntensity=(props.place==='library'?.24:props.place==='cafe'?.23:props.place==='observatory'?.20:fixed?.36:.50)*(1-night*(props.place==='observatory'?.45:.72));
            if(egyptProfile){sun.diffuse=colour(egyptProfile.sun);sun.intensity=2.15*(1-night*.98)*(1-overcast*.8);hemi.intensity=.24*(1-night*.65);scene.environmentIntensity=.66*(1-night*.72);}
            if(props.place==='library'){
              // Window-led daylight, quieter ambient fill, localized warm reading lamps.
              sun.direction.set(.80,-(.60*(1-dusk)+.22*dusk),.16).normalize();
              sun.intensity=.95*(1-night*.98)*(1-overcast*.82);
              hemi.intensity=.18*(1-night*.5);
              finalExposure=1.0;
            }
            if(props.place==='convenience'){
              hemi.intensity=.58;hemi.diffuse.set(.96,.98,1);hemi.groundColor.set(.58,.60,.63);
              scene.environmentIntensity=.26;finalExposure=1.10;
            }
            if(props.place==='cafe'){
              sun.direction.set(.78,-(.65*(1-dusk)+.18*dusk),.25).normalize();
              sun.intensity=.9*(1-night*.98)*(1-overcast*.85);
              hemi.intensity=.19*(1-night*.55);
            }
            if(props.place==='observatory'){
              // Keep the geographic skyline legible after sunset: the window
              // accents need an actual city silhouette behind them.
              hemi.intensity=.16+night*.09;
              sun.intensity=.85*(1-night*.92)*(1-overcast*.8);
              distantLights?.update(night);
              for(const light of cityWindowLights)light.amount=night*(activeQuality==='high'?1:.72);
              for(const mesh of skylineGlowMeshes)mesh.setEnabled(night>.01);
              pipeline.bloomWeight=observatoryNight(night).bloom;
              configureBloom(activeQuality);
            }
            if(props.place==='gangnam'){sun.intensity=2*(1-night)*(1-overcast*.8);hemi.intensity=.22*(1-night)+.025*night;scene.environmentIntensity=.3*(1-night)+.035*night;finalExposure=.9;}
            outdoorEnvironment?.update(night,overcast,dusk,season==='winter');
            if(outdoorEnvironment&&(lightingVariant==='C'||lightingVariant==='D')){
              sun.intensity=2.0*(1-night*.98)*(1-overcast*.8);
              hemi.intensity=.24*(1-night*.65)*(1-overcast*.12);
              scene.environmentIntensity=.72;
              finalExposure=1.08;
            }
            if(egyptProfile){
              // Desert ground bounce lights the vertical stone courses. Keep the
              // per-place art profile after the shared exterior quality preset.
              sun.intensity=2.2*(1-night*.98)*(1-overcast*.8);hemi.intensity=.40*(1-night*.65)*(1-overcast*.12);
              scene.environmentIntensity=.84*(1-night*.72);finalExposure=egyptProfile.exposure;
            }
            if(lightmap)lightmap.level=(props.place==='library'?.62:props.place==='cafe'?.58:props.place==='observatory'?.40:.45)*(1-night*(props.place==='observatory'?.60:.84))*(1-overcast*.28);
            for(const {light,base} of lamps)light.intensity=base*(props.place==='library'||props.place==='cafe'?(.28+.40*night):props.place==='observatory'?(.28+.40*night):(.5+.80*night));
            // Heavy overcast must affect illumination as well as the sky. Apply after
            // place-specific lighting so the library and plaza cannot override the storm.
            sun.intensity*=1-stormStrength*.55;
            hemi.intensity*=1-stormStrength*.48;
            hemi.diffuse=Color3.Lerp(hemi.diffuse,colour('#899dac'),stormStrength*.50);
            scene.environmentIntensity*=1-stormStrength*.64;
            const baseExposure=props.place==='library'||props.place==='cafe'?1:props.place==='observatory'?.98+.10*night:outdoorEnvironment&&(lightingVariant==='C'||lightingVariant==='D')?1.08:1.06;
            // Babylon notifies every image-processing material when exposure
            // changes. Darken direct and bounced light instead for squalls.
            const attenuation=1-stormStrength*.12;
            if(singaporeMaterials){
              sun.intensity*=attenuation;
              hemi.intensity*=attenuation;
              scene.environmentIntensity*=attenuation;
              finalExposure=baseExposure;
            }else finalExposure=baseExposure*attenuation;
            if(props.place==='library'){const light=libraryLighting(night,overcast,stormStrength);sun.intensity=light.sun;hemi.intensity=light.fill;scene.environmentIntensity=light.environment;finalExposure=light.exposure;if(lightmap)lightmap.level=light.irradiance;for(const {light:lamp,base} of lamps)lamp.intensity=base*light.lamp;}
            if(lightmap)lightmap.level*=1-stormStrength*.48;
            if(props.place!=='observatory')scene.fogDensity=Math.max(scene.fogDensity,stormStrength*(fixed?.0018:props.travel&&raining?.014:.005));
            if(props.travel&&props.place.startsWith('sg_')&&weather.phase==='after_shower'){
              // Direct sunshine returns while surfaces and the air remain moist.
              sun.diffuse=colour('#fff0ce');sun.intensity*=1.24;
            }
            if(newSun){
              sun.direction.copyFromFloats(...newSun.lightDirection).normalize();sun.position.copyFrom(camera.position.subtract(sun.direction.scale(150)));
              sun.intensity=newSun.elevationDeg>0?Math.max(.85,Math.sin(newSun.elevationDeg*Math.PI/180)*3.1)*(1-overcast*.75):0;
              sun.diffuse=colour('#fff1dd');
              skyMaterial.setVector3('sunDirection',sun.direction.scale(-1));skyMaterial.setFloat('sunlight',newSun.elevationDeg>0?1-overcast*.8:0);
              const polar=props.place.startsWith('ru_')&&season==='winter';
              const horizon=colour(polar?'#718aa8':'#b6cbd4'),zenith=colour(polar?'#293e62':'#739aaa');
              skyMaterial.setColor3('horizon',horizon);skyMaterial.setColor3('zenith',zenith);skyMaterial.setFloat('night',polar?.55:0);
              scene.fogColor=horizon;scene.clearColor=new Color4(horizon.r,horizon.g,horizon.b,1);
              const snowAir=(weather.groundSnowDrift??0)*(latest.current.travel?.sensory==='off'?0:latest.current.travel?.sensory==='reduced'?.25:1);
              scene.fogDensity=.0007+snowAir*.021;
              hemi.intensity=polar?.32:props.place==='rw_kigali'?.13:.18;hemi.diffuse=colour(polar?'#a6bdd8':'#e6eef2');scene.environmentIntensity=polar?.5:props.place==='rw_kigali'?.42:.58;finalExposure=polar?1.06:1.14;
            }
            if(egyptDust&&egyptProfile){
              const sensory=latest.current.travel?.sensory??'full';
              const dust=(weather.dustIntensity??0)*(sensory==='off'?0:sensory==='reduced'?.25:1);
              // Suspended dust veils the sky as well as distant buildings.
              skyMaterial.setColor3('horizon',Color3.Lerp(colour(egyptProfile.horizon),colour('#b49a72'),dust*.9));
              skyMaterial.setColor3('zenith',Color3.Lerp(colour(egyptProfile.zenith),colour('#c2af8c'),dust*.75));
              sun.intensity*=1-dust*.4;
              skyMaterial.setFloat('sunlight',(1-overcast*.8)*(1-dust*.55));
            }
            // Electric reading lights retain their warm output while daylight falls.
            architecture?.setNight(night);
            for(const target of materialLighting.weather){
              const r=target.record;
              if(target.rwandaGround){const wet=weather.wetness??0;r.mat.roughness=Math.max(.28,r.rough*(1-wet*.45));r.mat.albedoColor=r.color.scale(1-wet*.16);}
              if(target.nightAmbient&&state.scenario==='korea_journey'){
                const {exterior}=target;
                r.mat.environmentIntensity=1-night*(exterior?(props.place==='observatory'?.62:.92):.65);
                r.mat.albedoColor=r.color.scale(1-night*(props.place==='gangnam'?.15:exterior?.36:.32));
                if(r.name==='Windows')r.mat.emissiveColor=colour('#ffd396').scale(night*.9);
              }
              if(target.architectureGlow)r.mat.emissiveColor=r.emission.scale(night);
              if((target.windowGlow||target.lampGlow)&&!(state.scenario==='korea_journey'&&props.place==='observatory'&&r.name==='Windows'))r.mat.emissiveColor=r.emission.scale(target.windowGlow?night*4:.45+night*1.3);
              if(props.place==='observatory'&&r.name==='Windows')r.mat.emissiveColor=colour('#ffdcaa').scale(observatoryNight(night).windows);
              if(props.place==='observatory'&&r.name==='WindowGlowWarm')r.mat.emissiveColor.set(2.6*night,1.3*night,.58*night);
              if(props.place==='observatory'&&(r.name==='WindowGlowSoft'||r.name==='WindowGlowCool'))r.mat.emissiveColor.set(2.0*night,1.78*night,1.40*night);
              if(props.place==='observatory'&&r.name==='WindowGlowHighlight')r.mat.emissiveColor.set(3.8*night,2.7*night,1.12*night);
              if(props.place==='observatory'&&r.name==='WindowGlowCrown')r.mat.emissiveColor.set(3.0*night,1.45*night,.60*night);
              if(target.observatoryCity){
                const ambient=(.004+Number(r.name.slice(4))%4*.001)*night;
                r.mat.albedoColor=r.color.scale(1-night*.76);
                r.mat.emissiveColor.set(ambient,ambient*1.15,ambient*1.35);
              }
              if(target.observatoryForest)r.mat.albedoColor=r.color.scale(1-night*.54);
              if(props.place==='observatory'&&r.name==='tile')r.mat.albedoColor=r.color.scale(1-night*.40);
              if(props.place==='observatory'&&r.name==='Road')r.mat.emissiveColor.set(.22*night,.11*night,.035*night);
              if(target.wetmat){r.mat.roughness=raining?.38:r.rough;r.mat.albedoColor=r.color.scale(raining?profileFor(activeQuality).wetAlbedo:1);}
              if(target.namsanLeaf){r.mat.albedoColor=season==='autumn'?r.color:colour('#698940');r.mat.emissiveColor=r.mat.albedoColor.scale(.035);}
              else if(target.deciduous){if(season==='autumn')r.mat.albedoColor=Color3.Lerp(r.color,colour('#966541'),.52);else r.mat.albedoColor=r.color;}
            }
            if(props.place==='gangnam'){
              const lighting=gangnamNightLighting(night);
              streetLife?.setNight(night);
              lastNight=night;
              sun.intensity=lighting.sun*(1-overcast*.8);hemi.intensity=lighting.fill;
              scene.environmentIntensity=lighting.environment;finalExposure=lighting.exposure;
              scene.fogDensity=lighting.fogDensity;scene.fogColor=new Color3(.025,.036,.065);
              if(nightMap)nightMap.level=meta.nightBake!.scale*lighting.bakedWeight;
              if(signatureMap)signatureMap.level=meta.signatureBake!.scale*lighting.bakedWeight;
              for(const m of signatureMaterials){m.directIntensity=lighting.directWeight;m.environmentIntensity=.16+.84*lighting.directWeight;if(m.lightmapTexture!==signatureMap)m.lightmapTexture!.level=meta.signatureBake!.scale*lighting.bakedWeight*.28;}
              if(architectureMap)architectureMap.level=meta.architectureBake!.scale*lighting.bakedWeight;
              for(const m of architectureMaterials){m.directIntensity=lighting.directWeight;m.environmentIntensity=.16+.84*lighting.directWeight;}
              if(facadeMap)facadeMap.level=meta.facadeBake!.scale*lighting.bakedWeight;
              for(const m of facadeMaterials){m.directIntensity=lighting.directWeight;m.environmentIntensity=.12+.88*lighting.directWeight;}
              for(const {record:r,intensity} of materialLighting.gangnamFacades){
                r.mat.environmentIntensity=intensity;r.mat.albedoColor=r.color;
                r.mat.emissiveColor=r.emission.scale(night);
              }
              for(const r of materialLighting.gangnamBillboards)r.mat.emissiveColor=r.emission.scale(.35+1.15*night);
              for(const m of bakedMaterials){m.directIntensity=lighting.directWeight;m.environmentIntensity=/asphalt/.test(m.name)?.7:.04+.96*lighting.directWeight;}
              for(const r of materialLighting.gangnamHardware)r.mat.environmentIntensity=.85;
              for(const r of materialLighting.gangnamWindows)r.mat.emissiveColor=r.emission.scale(night);
            }
            const clarity=profileFor(activeQuality);
            hemi.intensity*=clarity.fillMultiplier;scene.environmentIntensity*=clarity.environmentMultiplier;
            scene.imageProcessingConfiguration.contrast=clarity.contrast;
            scene.imageProcessingConfiguration.exposure=finalExposure;
            if(cachedShadowPlace)shadow.getShadowMap()?.resetRefreshCounter();
            if(frontageMap){frontageMap.level=meta.frontageBake!.scale*(.65+.35*night);for(const material of frontageMaterials){material.directIntensity=.20*(1-night);material.environmentIntensity=.12;}}
            for(const surface of surfaceWeather)surface.amount=latest.current.travel?.weather.wetness??rainAmount;
            for(const surface of snowSurfaces)surface.amount=weather.season==='winter'?1:0;
            updateWorldMeshVisibility(season,state.stage==='home_end'&&state.borrowedBook!==null);
            for(const d of drops)d.setEnabled(raining&&!props.travel);
            for(const mat of carriedBookCovers)mat.albedoColor=colour(bookColors[state.borrowedBook??state.selectedBook]);
            if(probe && lastStage!==state.stage)probe.refreshRate=0;
            const reflectionState=[Math.round(night*4),Math.round(overcast*4),season].join('|');
            if(probe&&props.place==='myeongdong'&&reflectionState!==lastReflectionState){
              probe.cubeTexture.resetRefreshCounter();lastReflectionState=reflectionState;
            }
          }
          for(const book of displayedBooks){
            const target=state.selectedBook===book.index&&state.stage==='library_select'?.12:0;
            if(book.pulled===target)continue;
            book.pulled=Math.abs(target-book.pulled)<1e-4?target:book.pulled+(target-book.pulled)*(1-Math.exp(-dt*14));
            const p=book.position,o=book.out,k=book.pulled;book.mesh.position.set(p.x+o.x*k,p.y+o.y*k,p.z+o.z*k);
          }
          rain.setEnabled(raining&&!props.travel);rain.alpha=(libraryExterior?.88:.62)*rainAmount;
          distantLights?.animate(review?0:dt,activeQuality,latest.current.travel?.sensory??(reducedMotion.matches?'reduced':'full'),latest.current.paused||document.hidden);
          libraryExterior?.updateRain(rainPaths,elapsed,rainAmount);
          if(raining&&!props.travel){
            for(let i=0;!libraryExterior&&i<rainPaths.length;i++){
              let x=camera.position.x+Math.sin(i*7.77)*14,z=camera.position.z+Math.sin(i*3.97)*14;
              let floor=world?groundHeight(world,z,x):0;
              if(fixed){if(props.place==='apartment'){z=(meta.windowPlaneZ??-1.94)-1-Math.abs(Math.sin(i)*8);x=Math.sin(i*3)*9;}else if(props.place==='library'){if(i%2===0){x=-5.65-Math.abs(Math.sin(i)*7);z=Math.sin(i*3)*4.2;}else{z=4.75+Math.abs(Math.sin(i)*8);x=Math.sin(i*3)*6;}}else if(props.place==='convenience'){z=3+Math.abs(Math.sin(i)*8);x=Math.sin(i*3)*7;}else if(props.place==='cafe'){if(i%4===0){x=Math.sin(i*3)*3.6;z=6.15+Math.abs(Math.sin(i)*6);}else{x=-4.4-Math.abs(Math.sin(i)*10);z=Math.sin(i*3)*8;}}else floor=-300;}
              const covered=!fixed&&isRainSheltered(props.place,x,z);
              const y=covered?-100:floor+((i*.827-elapsed*6.6)%10+10)%10;
              rainPaths[i][0].set(x,y,z);rainPaths[i][1].set(x+.09,y-.52,z+.06);
            }
            MeshBuilder.CreateLineSystem('Rain',{lines:rainPaths,instance:rain});
          }
          if(world&&!latest.current.preview){
            const dest=(latest.current.travel?latest.current.travel.destination:getDestination(state,props.place));
            const actor=travelWorld instanceof EgyptWorld?travelWorld.navigationPosition:player.position;
            if(!dest){
              if(route.length)route=[];
              lastTravelDestination='';
            }else if(lastTravelDestination!==dest.id||lastTargetX!==dest.position[0]||lastTargetZ!==dest.position[2]||lastStage!==state.stage||
              elapsed-lastRoute>1.1&&(!route.length||Math.hypot(actor.x-lastFrom[0],actor.z-lastFrom[1])>1.5)){
              const reuse=latest.current.travel?.followRide&&lastTravelDestination===dest.id&&lastTargetX===dest.position[0]&&lastTargetZ===dest.position[2]&&onGuidedTrail(route,actor.asArray());
              if(!reuse)route=travelWorld instanceof EgyptWorld&&travelWorld.riding?travelWorld.findRoute(dest.position):
                latest.current.travel?findApproachRoute(world,actor.asArray(),dest):findRoute(world,actor.asArray(),dest.position);
              lastFrom=[actor.x,actor.z];lastRoute=elapsed;lastTravelDestination=dest.id;
              lastTargetX=dest.position[0];lastTargetZ=dest.position[2];
            }
            if(now/1000-lastRead>.2)routeGuide.update(route,actor.asArray(),route.at(-1)??dest?.position,world,!latest.current.cinematic&&!latest.current.paused,['library','cafe','observatory'].includes(props.place));
          }
          if(now/1000-lastRead>.2){lastRead=now/1000;
            if(import.meta.env.DEV)el.dataset.cameraState=JSON.stringify({place:props.place,firstPerson,player:player.position.asArray(),camera:camera.position.asArray(),target:camera.getTarget().asArray(),visiblePlayerMeshes:player.meshes.filter(m=>m.isVisible).length,stage:state.stage,minute:state.minute});
            if(import.meta.env.DEV&&streetLife)el.dataset.streetLife=JSON.stringify(streetLife.stats);
            if(import.meta.env.DEV&&billboardLights.length)el.dataset.billboardLighting=JSON.stringify(billboardLights.map(({light})=>({intensity:light.intensity,affectedMeshes:light.includedOnlyMeshes.length,range:light.range})));
            const action=pickAction(hover?.x??el.clientWidth/2,hover?.y??el.clientHeight/2);
            setFocusedObject(action?interactionLabel(action):null);el.style.cursor=document.pointerLockElement===el?'none':action?'pointer':pointer!==null?'grabbing':'grab';
            const dest=!latest.current.preview?(latest.current.travel?latest.current.travel.destination:getDestination(state,props.place)):null;
            const actor=travelWorld instanceof EgyptWorld?travelWorld.navigationPosition:player.position;
            const direct=dest?Math.hypot(dest.position[0]-actor.x,dest.position[2]-actor.z):0;
            near=!!dest&&(dest.contains?.(actor.asArray())??direct<=dest.radius);
            const guidance=dest&&latest.current.travel?routeProgress(route,actor.asArray(),route.at(-1)??dest.position):null;
            const distance=guidance?.distance??direct;
            const aim=guidance?.aim;
            const waypoint=aim?new Vector3(aim[0],groundHeight(world!,aim[2],aim[0])+1.65,aim[2]):null;
            const projected=waypoint?Vector3.Project(waypoint,Matrix.Identity(),scene.getTransformMatrix(),camera.viewport.toGlobal(el.clientWidth,el.clientHeight)):null;
            const inFront=waypoint?Vector3.Dot(waypoint.subtract(camera.globalPosition),camera.getForwardRay().direction)>0:false;
            const bearing=aim?Math.atan2(aim[0]-actor.x,actor.z-aim[2])-(firstPerson&&!player.riding?player.yaw:-player.root.rotation.y):undefined;
            const destinationAnchor=dest&&projected?{id:dest.id,bearing,x:inFront?projected.x/el.clientWidth:Vector3.TransformCoordinates(waypoint!,camera.getViewMatrix()).x<0?0:1,y:projected.y/el.clientHeight,front:inFront&&projected.z>=0&&projected.z<=1}:undefined;
            latest.current.onReadout({destinationAnchor,crossingClear:streetLife?.crossingClear??true,position:travelWorld instanceof EgyptWorld?travelWorld.navigationPosition.asArray():player.getPose().position,yaw:firstPerson&&!player.riding?player.yaw:-player.root.rotation.y,distance,near,route,fps:framePacer?.fps??engine.getFps(),ready:renderReady,settled:elapsed>=settlingUntil,stage:state.stage,map:world,meterAnchor:meterPosition?Vector3.Project(meterPosition,Matrix.Identity(),scene.getTransformMatrix(),camera.viewport.toGlobal(el.clientWidth,el.clientHeight)).asArray():undefined});
            if(travelWorld instanceof EgyptWorld&&(import.meta.env.DEV||new URLSearchParams(location.search).has('metrics')))el.dataset.egyptActor=JSON.stringify(travelWorld.metrics);
          }
          // 3-12 (`poseLowRate`): in travel each saved pose re-renders the whole HUD and writes the save.
          // While walking send it every 4 s; once the player stops, within a second as before.
          // Pause, menus and leaving the page still save the live pose.
          const poseEvery=latest.current.travel&&perfFlag('poseLowRate')&&Math.hypot(velocity.x,velocity.z)>.01?4:1;
          if(!latest.current.preview && poseChanged && elapsed-lastPose>poseEvery){latest.current.onPose(controls!.getPose());poseChanged=false;lastPose=elapsed;}
          // Follow walking every frame, including while the weather frame is unchanged.
          for(const {light,intensity} of billboardLights)light.intensity=intensity*lastNight*(Vector3.DistanceSquared(camera.position,light.position)<180*180?1:0);
          if(props.place!=='cityhall'||shadow instanceof CascadedShadowGenerator)updateScenerySunPosition();
          if(playerSun&&activeQuality==='high'){
            playerSun.direction.copyFrom(sun.direction);playerSun.diffuse.copyFrom(sun.diffuse);
            sun.direction.scaleToRef(12,sunOffset);
            playerSun.position.copyFrom(player.position).addInPlaceFromFloats(0,.8,0).subtractInPlace(sunOffset);
            playerSun.intensity=playerSunBase*.35;sun.intensity=playerSunBase*.65;
          }

          namsanBackdrop?.update(camera.position,latest.current.seasonOverride??weather.season,latest.current.timeOverride!==undefined?latest.current.timeOverride*60:state.minute,overcast);
          farArchitecture?.update(camera,engine!.getRenderHeight(),!!latest.current.travel?.photo,activeQuality==='standard');
          forestLod?.update(camera.position,camera.fov,engine!.getRenderHeight(),!!latest.current.travel?.photo);
          baseRangeLod?.update(camera.position,camera.fov,engine!.getRenderHeight(),!!latest.current.travel?.photo);
          khufuLod?.update(camera.position,camera.fov,engine!.getRenderHeight(),!!(latest.current.travel?.photo||photoAlbedos?.isCapturing||latest.current.paused));
          photoDirector?.update(latest.current.travel?.photo,!!latest.current.travel&&isTravelSeated(latest.current.travel.state),dt,latest.current.travel?.onPhotoFrame,reducedMotion.matches);
          if(travelWeatherEffects)travelWeatherEffects.update(weather,camera,player.position,(latest.current.travel?activeProgress(latest.current.travel.state).umbrella.open:false),document.hidden||latest.current.paused?0:dt,activeQuality);
          if(groundDrift){const level=latest.current.travel?.sensory??'full';groundDrift.update((weather.groundSnowDrift??0)*(level==='off'?0:level==='reduced'?.4:1),camera.position,camera.getDirection(Vector3.Right()),camera.getDirection(Vector3.Up()),dt,latest.current.paused||document.hidden,activeQuality);}
          if(stormSheets){const level=latest.current.travel?.sensory??'full';stormSheets.update(((weather.dustIntensity??0)+(weather.groundSnowDrift??0))*(level==='off'?0:level==='reduced'?.25:1),camera,latest.current.paused||document.hidden?0:dt,activeQuality);}
          if(egyptDust){const sensory=latest.current.travel?.sensory??'full';egyptDust.update((weather.dustIntensity??0)*(sensory==='off'?0:sensory==='reduced'?.25:1),camera,latest.current.paused?0:dt,activeQuality);}
          observatoryDepth?.update(!!latest.current.travel?.photo);
          const sample=latest.current.travel?.serving;
          const showDishes=foodJourneyEnabled&&latest.current.travel?.state.mode==='free'&&!sample;
          if(showDishes&&!dishes&&world){
            dishes=[];
            const diningRoom=scene,layout=world;
            void import('../travel/foodJourney/display').then(({createDisplays})=>{
              if(!dead)dishes=createDisplays(diningRoom,layout,props.place);
            }).catch(()=>{ /* The menu remains available without display decorations. */ });
          }
          if(dishes)for(const dish of dishes){
            const visible=showDishes&&Vector3.DistanceSquared(camera.position,dish.position)<225;
            if(visible!==dish.isEnabled())dish.setEnabled(visible);
          }
          if(sample?.token!==servingToken){
            serving?.dispose();serving=undefined;servingToken=sample?.token;
            if(sample){
              const activeScene=scene,activeCamera=camera,activePlayer=player;
              void import('../travel/foodJourney/props').then(({ServingProp})=>{
                if(!dead&&servingToken===sample.token)serving=new ServingProp(activeScene,activeCamera,activePlayer,sample.token,sample);
              }).catch(()=>{if(!dead&&servingToken===sample.token)sample.report(sample.token,'failed');});
            }
          }
          if(sample)serving?.update(sample,dt);
          skyDome.position.copyFrom(camera.position);lastStage=state.stage;scene.render();
          if(guardResolution&&activeQuality==='standard'&&renderReady&&!review&&resolutionGuard.update(now,frameInterval,performance.now()-now,!latest.current.paused&&!latest.current.cinematic&&!latest.current.travel?.photo))resize();
          if(!renderReady){if(!scene.isReady(true))readyFrames=0;else if(!revealWarmed){revealWarmed=true;warmCameraPass();readyFrames=0;}else readyFrames++;if(readyFrames>=(prepareSingapore?5:revealWarm?2:1))announceReady();}
        });
        observatoryDepth?.update(!!latest.current.travel?.photo);
        scene.render();if(!prepareSingapore&&revealWarmed&&scene.isReady(true))announceReady();
      }catch(e){if(!dead){console.error('Life scene failed',e);setStatus('error');latest.current.onLoadError?.();}}
    };void run();
    return()=>{
      if(controls && !props.preview)props.onPose(controls.getPose());
      dead=true;serving?.dispose();engine?.stopRenderLoop();observer?.disconnect();clear();photoDirector?.dispose();farArchitecture?.dispose();namsanBackdrop?.dispose();travelWorld?.dispose();architecture?.dispose();nearbyResidents?.dispose();streetLife?.dispose();crowd?.dispose();backgroundResidents?.dispose();gizaProps?.dispose();newMapScenery?.dispose();player?.dispose();scenery?.dispose();journeyProps?.dispose();controlsRef.current=null;redraw.current=null;clearInput.current=null;scene?.dispose();
      // A new place has its own canvas. Retire only detached contexts so a late
      // shader callback cannot query programs of the next scene. React StrictMode
      // can re-run effects on the same connected canvas, which must stay usable.
      if(engine&&props.travel&&!el.isConnected)(engine.getCreationOptions() as EngineOptions).loseContextOnDispose=true;
      engine?.dispose();
      window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',clear);
      document.removeEventListener('pointerlockchange',pointerLockChange);document.removeEventListener('pointerlockerror',pointerLockError);document.removeEventListener('keydown',releaseLockedPointer,true);
      el.removeEventListener('blur',clear);el.removeEventListener('pointerdown',down);el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',cancelPointer);el.removeEventListener('lostpointercapture',cancelPointer);el.removeEventListener('webglcontextlost',contextLost);el.removeEventListener('wheel',wheel);
      if(import.meta.env.DEV||(location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).has('qa')))delete (window as unknown as {lifeDebug?:unknown}).lifeDebug;
    };
  },[props.avatar,props.place,props.preview,props.state.scenario,retry,firstPerson,ThirdPersonPlayer,TravelWorld]);
  const MoveControls=perfFlag('hudLean')?LifeMoveControls:LifeMoveControlsPlain;
  return <div className="life-canvas-wrap"><canvas key={props.travel?props.place:'preview'} ref={canvas} tabIndex={0} aria-label={t(firstPerson?'life.firstPerson.canvas':'third.canvas')} data-place={props.place}/>
    {focusedObject&&!props.paused&&<div className="life-object-hint" aria-live="polite"><span>{t(focusedObject)}</span><small>{t('life.interaction.hint')}</small></div>}
    {status!=='ready'&&<div className={'life-loading'+(status==='error'?' is-error':'')} role="status"><span>{t(status==='error'?'life.loadError':'life.loading')}</span>{status==='error'&&<button onClick={()=>setRetry(n=>n+1)}>{t('life.retry')}</button>}</div>}
    {status==='ready'&&<MoveControls disabled={!!props.travel?.request||props.paused||!!props.cinematic} runLocked={props.travel?vitalityRunLocked(activeProgress(props.travel.state).vitals):false}
      showRun={!(props.place==='eg_giza'&&props.travel?.state.eg.egypt?.mount.mode==='riding')} travel={!!props.travel} running={running} input={moveInput}/>}
  </div>;
}
