import {Engine} from '@babylonjs/core/Engines/engine';
import {Scene} from '@babylonjs/core/scene';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {Camera} from '@babylonjs/core/Cameras/camera';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color';
import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import '@babylonjs/loaders/glTF';
import type {DressingFrame,Outfit} from './wardrobe';

function ease(t:number){
 const v=Math.max(0,Math.min(1,t));
 return v*v*(3-2*v);
}

export function createWardrobe(canvas:HTMLCanvasElement,frame:()=>DressingFrame&{outfit?:Outfit},ready:()=>void,fail:()=>void){
 const engine=new Engine(canvas,true,{alpha:true,stencil:false});
 const scene=new Scene(engine);
 scene.useRightHandedSystem=true;
 scene.clearColor=new Color4(0,0,0,0);
 const camera=new FreeCamera('Wardrobe',new Vector3(0,0,3),scene);
 camera.setTarget(Vector3.Zero());
 camera.mode=Camera.ORTHOGRAPHIC_CAMERA;
 camera.minZ=.01;
 const light=new HemisphericLight('Softbox',new Vector3(-.3,.6,1),scene);
 light.intensity=1.28;
 light.groundColor=new Color3(.53,.56,.62);
 const resize=()=>{
  engine.resize();
  const ratio=canvas.clientWidth/Math.max(1,canvas.clientHeight);
  const h=Math.max(.78,.59/Math.max(.1,ratio));
  camera.orthoTop=h;camera.orthoBottom=-h;
  camera.orthoLeft=-h*ratio;camera.orthoRight=h*ratio;
 };
 const observer=new ResizeObserver(resize);
 observer.observe(canvas);resize();
 let dead=false;
 async function load(){
  const [layers,grip]=await Promise.all(['layers','grip'].map(id=>LoadAssetContainerAsync('/assets/travel/wardrobe/'+id+'-v1.glb',scene)));
  if(dead){layers.dispose();grip.dispose();return;}
  layers.addAllToScene();grip.addAllToScene();
  const garment=new TransformNode('Clothes',scene);
  layers.rootNodes[0].parent=garment;
  const pieces=layers.meshes.filter(m=>m.getTotalVertices());
  const hands=[-1,1].map(side=>{
   const wrist=new TransformNode('Wrist pivot',scene);
   const root=grip.rootNodes[0].clone('Grip',wrist)!;
   const parts=root.getChildMeshes();
   const fingers=parts.filter(m=>m.material?.name.startsWith('Skin')||m.material?.name==='Arm');
   const glove=new StandardMaterial('Knit',scene);
   glove.specularColor.set(.08,.08,.08);
   const knit=parts.find(m=>m.material?.name==='Wool')!;
   knit.material=glove;
   const cuff=parts.find(m=>m.material?.name==='Cuff')!;
   const cloth=new StandardMaterial('Sleeve',scene);
   cloth.specularColor.set(.08,.08,.08);cuff.material=cloth;
   // Cloned meshes otherwise share their morph targets between hands.
   const curls=parts.flatMap(part=>{
    if(!part.morphTargetManager)return [];
    part.morphTargetManager=part.morphTargetManager.clone();
    return [part.morphTargetManager.getTarget(0)];
   });
   return {side,wrist,fingers,glove,knit,cloth,curls};
  });
  grip.rootNodes[0].setEnabled(false);
  const shades=new TransformNode('Sunglasses',scene);
  const black=new StandardMaterial('Acetate',scene);black.diffuseColor.set(.085,.13,.16);black.specularColor.set(.18,.21,.22);
  for(const side of [-1,1]){
   const lens=MeshBuilder.CreateSphere('Lens',{diameterX:.22,diameterY:.165,diameterZ:.032,segments:16},scene);
   lens.material=black;lens.parent=shades;lens.position.x=.132*side;
   const arm=MeshBuilder.CreateBox('Temple',{width:.018,height:.025,depth:.24},scene);
   arm.position.set(.237*side,.025,.11);arm.parent=shades;arm.material=black;
  }
  const bridge=MeshBuilder.CreateBox('Bridge',{width:.092,height:.02,depth:.02},scene);
  bridge.parent=shades;bridge.material=black;bridge.position.y=.02;
  let last='',announced=false;
  const start=performance.now();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  engine.runRenderLoop(()=>{
   if(dead||document.hidden)return;
   const {id,egypt,gloves,t,outfit}=frame();
   const layer=egypt?'linen':id==='rw_layer'?'shell':id.startsWith('ru')?'parka':'coat';
   const reach=ease(t/.32),pull=ease((t-.21)/.79);
   const yaw=reduced.matches?0:(1-reach)*(.24*Math.sin((performance.now()-start)*.0014)-.08);
   if(last!==id){
    for(const m of pieces)m.setEnabled(m.name.startsWith(layer));
    last=id;
   }
   garment.setEnabled(!gloves);
   garment.position.set(0,.055-1.95*pull,0);
   garment.rotation.set(-.09-.28*pull,yaw,0);
   garment.scaling.setAll(1+.95*pull);
   shades.setEnabled(egypt);
   shades.parent=garment;
   shades.position.set(.09,.12,.15);
   shades.scaling.setAll(.36);
   shades.rotation.z=-.17;
   for(const {side,wrist,fingers,glove,knit,cloth,curls} of hands){
    const on=gloves||!!outfit?.gloves;
    fingers.forEach(m=>m.setEnabled(!on));
    knit.setEnabled(on);
    glove.diffuseColor.copyFromFloats(.19,.24,layer==='parka'?.43:.29);
    const sleeve=gloves&&outfit?.layer?outfit.layer:layer;
    const colors:Record<string,string>={coat:'#285158',parka:'#305598',ru_coat:'#305598',shell:'#627961',rw_layer:'#627961',linen:'#dfc9a8',eg_prepare:'#dfc9a8'};
    cloth.diffuseColor.copyFrom(Color3.FromHexString(colors[sleeve]));
    for(const curl of curls)curl.influence=.001+(gloves?.3:.62)*reach;
    const scale=(gloves?2.25:1.48)+.68*pull;
    wrist.scaling.set(side*scale,scale,scale);
    wrist.setEnabled(gloves||t>0);
    wrist.rotation.set(-.18,-side*.28,side*(gloves?.09:.48));
    wrist.position.set(side*((gloves?.235:.34)+.23*pull),
     (gloves?-.13:-1.22+1.02*reach)-1.6*pull,.62);
   }
   scene.render();
   if(!announced&&scene.isReady()){announced=true;ready();}
  });
 }
 load().catch(error=>{if(!dead){console.error(error);fail();}});
 return ()=>{dead=true;observer.disconnect();scene.dispose();engine.dispose();};
}
