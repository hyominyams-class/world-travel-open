import { useLocale } from '../i18n';
import { interactionLabel } from '../i18n/journey';
import { useEffect, useRef, useState } from 'react';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Culling/ray';
import '@babylonjs/loaders/glTF';
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';
import type { JourneySessionContract, JourneyWorldMeta, SeasonProfile, WorldInteraction, JourneyZone } from '../journey/contracts';
import { groundHeight, exposureAt, nearbyInteractions, nextDestination } from '../journey/worldLogic';
import { moveWithSliding } from './cityhallGeometry';

export interface SceneReadout { nearby:WorldInteraction[]; destination?:WorldInteraction; distance:number; bearing:number; indoors:boolean; shade:number; position:number[]; fps:number }
export interface JourneyPose { position:number[];target:number[] }
export interface JourneyControls { getPose():JourneyPose; focusDestination():void; setMode(mode:'walk'|'orbit'):void; viewpoint(id:string):void; aimTower():void; capture():Promise<Blob>; }
interface Props { metadataUrl?:string; inspection?:boolean; pose?:JourneyPose; zone:JourneyZone; spawn?:string; profile:SeasonProfile; session:JourneySessionContract; resting:boolean; onReady(meta:JourneyWorldMeta,controls:JourneyControls):void; onReadout(value:SceneReadout):void; onInteract(item:WorldInteraction):void; }
const rgb = (a:number[])=>Color3.FromArray(a);
function hash(name:string) { let n=2166136261; for(const c of name) n=Math.imul(n^c.charCodeAt(0),16777619)>>>0; return n/4294967295; }

export default function JourneyScene(props:Props) {
  const { locale } = useLocale();
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const refreshLabels = useRef<(() => void) | null>(null);
  useEffect(() => { refreshLabels.current?.(); }, [locale]);
  const canvas=useRef<HTMLCanvasElement>(null), latest=useRef(props), pad=useRef(new Set<string>());
  latest.current=props;
  const [status,setStatus]=useState('loading'),[retry,setRetry]=useState(0);
  useEffect(()=>{
    const element=canvas.current!; let disposed=false, engine:Engine|undefined, scene:Scene|undefined;
    const keys=new Set<string>(); let meta:JourneyWorldMeta, walk:UniversalCamera, orbit:ArcRotateCamera;
    let yaw=0,pitch=0,currentMode:'walk'|'orbit'='walk',pointer:number|null=null,lastX=0,lastY=0;
    let observer:ResizeObserver|undefined;
    const session=props.session;
    session.setPaused('transfer',true);setStatus('loading');
    const clear=()=>{keys.clear();pad.current.clear();pointer=null;};
    const blur=()=>{clear();session.setPaused('hidden',true);};
    const focus=()=>session.setPaused('hidden',document.hidden);
    const visibility=()=>{clear();session.setPaused('hidden',document.hidden);};
    const keyDown=(e:KeyboardEvent)=>{
      if(e.target instanceof HTMLElement && ['INPUT','SELECT','TEXTAREA','BUTTON'].includes(e.target.tagName))return;
      if(e.key==='Escape'){clear();return;}
      if(currentMode!=='walk'||session.getSnapshot().simulation.paused)return;
      const k=e.key.toLowerCase();
      if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){keys.add(k);e.preventDefault();}
      if(k==='e'&&!e.repeat&&meta){const near=nearbyInteractions(meta,walk.position);const dest=nextDestination(meta,session.getSnapshot());const item=near.find(v=>v.id===dest?.id)??near[0];if(item)latest.current.onInteract(item);}
    };
    const keyUp=(e:KeyboardEvent)=>keys.delete(e.key.toLowerCase());
    const down=(e:PointerEvent)=>{if(currentMode!=='walk'||session.getSnapshot().simulation.paused)return;pointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;element.setPointerCapture(e.pointerId);element.focus({preventScroll:true});};
    const move=(e:PointerEvent)=>{if(pointer!==e.pointerId)return;yaw+=(e.clientX-lastX)*.004;pitch=Math.max(-1.05,Math.min(1.42,pitch-(e.clientY-lastY)*.003));lastX=e.clientX;lastY=e.clientY;};
    const up=(e:PointerEvent)=>{if(pointer===e.pointerId)pointer=null;};
    const lost=(e:Event)=>{e.preventDefault();clear();session.setPaused('transfer',true);setStatus('error');};
    window.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);window.addEventListener('blur',blur);window.addEventListener('focus',focus);document.addEventListener('visibilitychange',visibility);
    element.addEventListener('pointerdown',down);element.addEventListener('pointermove',move);element.addEventListener('pointerup',up);element.addEventListener('pointercancel',up);element.addEventListener('webglcontextlost',lost);
    const run=async()=>{
      try{
        const res=await fetch(props.metadataUrl??`/assets/journey/${props.zone}.json`);if(!res.ok)throw Error('map');meta=await res.json();
        if(meta.schemaVersion!==1||meta.id!==props.zone)throw Error('schema');if(disposed)return;
        engine=new Engine(element,true,{preserveDrawingBuffer:true,stencil:true});engine.setHardwareScalingLevel(1/Math.min(devicePixelRatio,1.35));
        scene=new Scene(engine);scene.useRightHandedSystem=true;scene.skipPointerMovePicking=true;
        const p=props.profile;
        scene.clearColor=new Color4(...p.skyColor,1);scene.fogMode=Scene.FOGMODE_EXP2;scene.fogDensity=p.fogDensity;scene.fogColor=rgb(p.fogColor);
        scene.imageProcessingConfiguration.toneMappingEnabled=true;scene.imageProcessingConfiguration.exposure=1.13;
        scene.environmentTexture=new CubeTexture('/assets/cityhall/environment/sky',scene,['_px.jpg','_py.jpg','_pz.jpg','_nx.jpg','_ny.jpg','_nz.jpg']);
        scene.environmentIntensity=.7;
        const hemi=new HemisphericLight('Seasonal skylight',new Vector3(0,1,0),scene);hemi.intensity=p.ambientIntensity;hemi.diffuse=rgb(p.skyColor).scale(.25).add(new Color3(.75,.75,.75));hemi.groundColor=rgb(p.groundColor).scale(.6);
        const sun=new DirectionalLight('Seasonal sunlight',Vector3.FromArray(p.sunDirection).normalize(),scene);sun.diffuse=rgb(p.sunColor);sun.intensity=p.sunIntensity*2.2;
        sun.orthoLeft=-90;sun.orthoRight=90;sun.orthoTop=90;sun.orthoBottom=-90;sun.shadowMinZ=1;sun.shadowMaxZ=460;sun.autoCalcShadowZBounds=false;
        const shadow=new ShadowGenerator(2048,sun);shadow.usePercentageCloserFiltering=true;shadow.bias=.0003;shadow.normalBias=.1;
        walk=new UniversalCamera('Walk',Vector3.FromArray(props.pose?.position??meta.spawns?.[props.spawn??'']?.position??meta.spawn),scene);walk.minZ=.12;walk.maxZ=1450;walk.fov=1.1;
        const aim=(target:number[])=>{const d=Vector3.FromArray(target).subtract(walk.position);yaw=Math.atan2(d.x,-d.z);pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));};
        aim(props.pose?.target??meta.spawns?.[props.spawn??'']?.lookAt??meta.lookAt);
        orbit=new ArcRotateCamera('Landscape',meta.orbit.alpha,meta.orbit.beta,meta.orbit.radius,Vector3.FromArray(meta.orbit.target),scene);orbit.minZ=.2;orbit.maxZ=2000;orbit.lowerRadiusLimit=props.zone==='cafe'?3:50;orbit.upperRadiusLimit=props.zone==='namsan'?700:350;orbit.upperBetaLimit=1.45;orbit.panningSensibility=0;
        scene.activeCamera=walk;
        MeshoptCompression.Configuration={decoder:{url:'/assets/decoders/meshopt_decoder.js'}};
        const container=await LoadAssetContainerAsync(meta.glb,scene);
        if(disposed){container.dispose();return;}container.addAllToScene();
        let leafCount=0;
        const tinted=new Map<string,PBRMaterial>();
        for(const mesh of container.meshes){
          mesh.isPickable=false;mesh.receiveShadows=true;
          const mat=mesh.material;
          const name=mesh.name;
          const leaf=name.includes('DECIDUOUS_LEAVES')||(/TREE_|Tree_/.test(name)&&/leaf/i.test(mat?.name??''));
          const evergreen=name.includes('EVERGREEN_CANOPY');
          if(leaf){leafCount++;const treeSeed=name.match(/LEAVES_(\d+)/)?.[1]??name;mesh.setEnabled(p.deciduousCoverage>.1&&hash(treeSeed)<p.deciduousCoverage);}
          if(name.includes('SPRING_BLOSSOMS'))mesh.setEnabled(p.id==='spring');
          if(name.includes('AUTUMN_LITTER'))mesh.setEnabled(p.id==='autumn');
          if(mat instanceof PBRMaterial && !(mesh instanceof InstancedMesh)){
            mat.environmentIntensity=.85;
            const ground=/NamsanGround|Lawn|Grass/i.test(name)&&!/Trail/.test(name);
            const tint=leaf?p.deciduousColor:evergreen?p.evergreenColor:ground?p.groundColor:null;
            if(tint){const key=mat.uniqueId+':'+(leaf?'leaf':evergreen?'pine':'ground');let copy=tinted.get(key);if(!copy){copy=mat.clone(key)!;copy.albedoColor=rgb(tint);tinted.set(key,copy);}mesh.material=copy;}
          }
          if(mesh.getTotalVertices()>0&&!/Ground|Street|Trail|Outside|LITTER|Plaza/i.test(name))shadow.addShadowCaster(mesh,false);
        }
        if(props.zone==='cafe')for(const x of [-3,3]){const light=props.inspection?new SpotLight('Cafe pendant',new Vector3(1.9,2.55,x*.65),new Vector3(0,-1,0),Math.PI*.8,2,scene):new PointLight('Cafe lamp',new Vector3(x,3.5,0),scene);light.intensity=props.inspection?9:18;light.range=props.inspection?8:11;light.diffuse=new Color3(1,.84,.62);}
        const markers=(props.inspection?[]:meta.interactions).map(item=>{
          const ring=MeshBuilder.CreateTorus('Place '+item.id,{diameter:item.targetZone?3:1.4,thickness:.07,tessellation:32},scene);
          ring.position=Vector3.FromArray(item.position);ring.position.y=groundHeight(meta,ring.position.z)+.07;
          const mat=new StandardMaterial('Wayfinding',scene);mat.diffuseColor=Color3.FromHexString(item.targetZone?'#367d88':'#c19746');mat.emissiveColor=mat.diffuseColor.scale(.3);ring.material=mat;
          const label=MeshBuilder.CreatePlane('Label '+item.id,{width:5.8,height:.8},scene);label.position=ring.position.add(new Vector3(0,3,0));label.billboardMode=Mesh.BILLBOARDMODE_ALL;
          const tex=new DynamicTexture('Sign '+item.id,{width:768,height:112},scene,false);const redraw = () => {
            const text = interactionLabel(localeRef.current, item);
            const ctx = tex.getContext();
            ctx.font = 'bold 43px sans-serif';
            const size = Math.max(12, Math.min(43, Math.floor(43 * 720 / Math.max(1, ctx.measureText(text).width))));
            tex.drawText(text,null,73,`bold ${size}px sans-serif`,'#ffffff','#284e47',true);
          }; redraw();
          const lm=new StandardMaterial('Label material',scene);lm.diffuseTexture=tex;lm.emissiveTexture=tex;lm.disableLighting=true;label.material=lm;
          return {item,ring,label,redraw};
        });
        refreshLabels.current = () => markers.forEach(marker => marker.redraw());
        const rainLines=Array.from({length:140},()=>[new Vector3(),new Vector3()]);
        const rain=MeshBuilder.CreateLineSystem('Rain',{lines:rainLines,updatable:true},scene);rain.color=new Color3(.67,.78,.85);rain.alpha=.5;
        const controls:JourneyControls={
          getPose(){return {position:walk.position.asArray(),target:walk.getTarget().asArray()};},
          focusDestination(){const dest=nextDestination(meta,session.getSnapshot());if(dest){aim([dest.position[0],groundHeight(meta,dest.position[2])+1.5,dest.position[2]]);element.focus({preventScroll:true});}},
          setMode(mode){clear();currentMode=mode;session.setPaused('overview',mode==='orbit');if(mode==='orbit'){scene!.activeCamera=orbit;orbit.attachControl(element,true);}else{orbit.detachControl();scene!.activeCamera=walk;}element.focus({preventScroll:true});},
          viewpoint(id){const view=meta.viewpoints.find(v=>v.id===id);if(view){walk.position.copyFromFloats(view.position[0],view.position[1],view.position[2]);aim(view.target);controls.setMode('walk');}},
          aimTower(){if(meta.tower)aim(meta.tower.anchors[1]);},
          async capture(){
            if(!meta.tower||currentMode!=='walk')throw Error('산책 화면에서 타워를 바라봐요.');
            const anchors=meta.tower.anchors.map(a=>Vector3.Project(Vector3.FromArray(a),Matrix.IdentityReadOnly,scene!.getTransformMatrix(),walk.viewport.toGlobal(engine!.getRenderWidth(),engine!.getRenderHeight())));
            const framed=anchors.filter(v=>v.z>0&&v.z<1&&v.x>0&&v.x<engine!.getRenderWidth()&&v.y>0&&v.y<engine!.getRenderHeight());
            if(framed.length<2)throw Error('타워 전망대를 화면 가운데에 담아 주세요.');
            const distance=Vector3.Distance(walk.position,Vector3.FromArray(meta.tower.position));if(distance>155)throw Error('타워 광장에 조금 더 가까이 가요.');
            scene!.render();return await new Promise<Blob>((resolve,reject)=>element.toBlob(b=>b?resolve(b):reject(Error('사진을 찍지 못했어요. 다시 시도해 주세요.')),'image/jpeg',.91));
          }
        };
        let elapsed=0,lastRead=0,lastLight=0,lastT=performance.now();
        observer=new ResizeObserver(()=>engine?.resize());observer.observe(element);
        session.setPaused('intro',false);session.setPaused('transfer',false);session.setPaused('hidden',document.hidden);setStatus('ready');latest.current.onReady(meta,controls);
        if(import.meta.env.DEV)(window as unknown as {journeyDebug?:unknown}).journeyDebug={scene,walk,meta,session,controls,leafCount,teleport:(x:number,z:number)=>{walk.position.set(x,groundHeight(meta,z)+1.65,z);}};
        engine.runRenderLoop(()=>{
          if(disposed||!scene||!engine)return;
          const now=performance.now(),dt=Math.min((now-lastT)/1000,.1);lastT=now;elapsed+=dt;
          const snapshot=session.getSnapshot();let distance=0;
          if(currentMode==='walk'&&!snapshot.simulation.paused){
            const k=(...values:string[])=>values.some(v=>keys.has(v)||pad.current.has(v))?1:0;
            let f=k('w','arrowup')-k('s','arrowdown'),s=k('d','arrowright')-k('a','arrowleft');const norm=Math.hypot(f,s)||1;f/=norm;s/=norm;
            const speed=(props.zone==='cafe'?2:4.8)*snapshot.simulation.movementMultiplier*dt;
            const target=moveWithSliding(walk.position,{x:(Math.sin(yaw)*f+Math.cos(yaw)*s)*speed,z:(-Math.cos(yaw)*f+Math.sin(yaw)*s)*speed},meta.walkBounds,meta.colliders,meta.collisionPolygons.map(p=>p.ring));
            distance=Math.hypot(target.x-walk.position.x,target.z-walk.position.z);walk.position.set(target.x,groundHeight(meta,target.z)+1.65,target.z);
          }
          walk.setTarget(walk.position.add(new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))));
          const exposure=exposureAt(meta,walk.position,distance>.001,distance,latest.current.resting&&distance<.001);if(exposure.shade&&exposure.rainBlock===0)exposure.shade*=Math.max(.3,p.deciduousCoverage);session.advance(dt,exposure);
          if(elapsed-lastLight>.4){
            lastLight=elapsed;const weather=snapshot.simulation.weather,cloud=props.inspection?.08:weather.cloudCoverPct/100;
            sun.intensity=p.sunIntensity*(.35+Math.min(1,(props.inspection?650:weather.shortwaveWm2)/650)*2.0)*(1-.6*cloud);
            hemi.intensity=p.ambientIntensity*(props.inspection?.72:.9+.2*cloud);
            const c=Color3.Lerp(rgb(p.skyColor),new Color3(.67,.71,.73),cloud*.65);scene.clearColor=new Color4(c.r,c.g,c.b,1);scene.fogColor=Color3.Lerp(rgb(p.fogColor),c,cloud*.5);
            sun.position.copyFrom(walk.position.subtract(sun.direction.scale(200)));
          }
          const rainAmount=snapshot.simulation.weather.precipitationMm;
          rain.setEnabled(!props.inspection&&rainAmount>.015&&currentMode==='walk');
          if(rain.isEnabled()){
            for(let i=0;i<rainLines.length;i++){
              const x=walk.position.x+Math.sin(i*12.99)*19,z=walk.position.z+Math.sin(i*78.23)*19;
              const y=groundHeight(meta,z)+((i*.763-elapsed*8)%15+15)%15;
              const blocked=exposureAt(meta,{x,z},false,0,false).rainBlock>.9;
              rainLines[i][0].set(x,blocked?-100:y,z);rainLines[i][1].set(x+.1,blocked?-100:y-.8,z+.04);
            }
            MeshBuilder.CreateLineSystem('Rain',{lines:rainLines,instance:rain});
          }
          if(elapsed-lastRead>.25){lastRead=elapsed;const current=session.getSnapshot(),dest=nextDestination(meta,current);
            for(const m of markers){const d=Math.hypot(m.item.position[0]-walk.position.x,m.item.position[2]-walk.position.z);const show=currentMode==='walk'&&d<65;m.label.setEnabled(show);m.ring.setEnabled(show);}
            const dx=(dest?.position[0]??walk.position.x)-walk.position.x,dz=(dest?.position[2]??walk.position.z)-walk.position.z;
            latest.current.onReadout({nearby:nearbyInteractions(meta,walk.position),destination:dest,distance:Math.hypot(dx,dz),bearing:Math.atan2(dx,-dz)-yaw,indoors:exposure.indoors,shade:exposure.shade,position:walk.position.asArray(),fps:engine.getFps()});
          }
          scene.render();
        });
      }catch(error){if(!disposed){console.error('Journey scene',error);setStatus('error');session.setPaused('transfer',true);}}
    };void run();
    return()=>{refreshLabels.current=null;disposed=true;clear();session.setPaused('transfer',true);session.setPaused('overview',false);observer?.disconnect();engine?.stopRenderLoop();scene?.dispose();engine?.dispose();window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);window.removeEventListener('blur',blur);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',visibility);element.removeEventListener('pointerdown',down);element.removeEventListener('pointermove',move);element.removeEventListener('pointerup',up);element.removeEventListener('pointercancel',up);element.removeEventListener('webglcontextlost',lost);if(import.meta.env.DEV)delete (window as unknown as {journeyDebug?:unknown}).journeyDebug;};
  },[props.zone,props.spawn,props.profile,props.session,props.pose,props.metadataUrl,props.inspection,retry]);
  return <div className="journey-canvas-wrap"><canvas ref={canvas} tabIndex={0} aria-label="서울 기후 탐험 3D 화면" />{status!=='ready'&&<div className="journey-load" role="status"><strong>{status==='error'?'풍경을 불러오지 못했어요':'다음 풍경으로 가는 중…'}</strong>{status==='error'&&<button onClick={()=>setRetry(v=>v+1)}>다시 열기</button>}</div>}<div className="journey-pad" aria-label="이동 방향">{[['w',ArrowUp,'앞으로'],['a',ArrowLeft,'왼쪽으로'],['s',ArrowDown,'뒤로'],['d',ArrowRight,'오른쪽으로']].map(([key,Icon,label])=>{const I=Icon as typeof ArrowUp;return <button key={key as string} aria-label={label as string} data-direction={key} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pad.current.add(key as string);}} onPointerUp={()=>pad.current.delete(key as string)} onPointerCancel={()=>pad.current.delete(key as string)} onLostPointerCapture={()=>pad.current.delete(key as string)}><I size={20}/></button>;})}</div></div>;
}
