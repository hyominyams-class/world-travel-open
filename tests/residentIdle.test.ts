import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {Scene} from '@babylonjs/core/scene';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import '@babylonjs/loaders/glTF';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {PlazaMotion,castModelUrl,plazaLooks} from '../src/life/seoulCast';
import {ResidentIdle} from '../src/life/ResidentIdle';

it('keeps feet planted and prop contact unchanged during upper-body idle for every outfit',async()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 try{
  for(const id of Object.values(plazaLooks).flat()){
   const bytes=readFileSync('public'+castModelUrl(id));
   const asset=await LoadAssetContainerAsync(new Uint8Array(bytes),scene,{pluginExtension:'.glb'});
   const entries=asset.instantiateModelsToScene(n=>id+' '+n,false,{doNotInstantiate:false});
   const motion=new PlazaMotion(entries,entries.rootNodes.flatMap(n=>n.getChildMeshes()));
   const nodes=scene.transformNodes.filter(n=>n.name.startsWith(id+' '));
   const bone=(suffix:string)=>nodes.find(n=>n.name.endsWith(suffix))!;
   const male=id.replace(/^EG/,'').startsWith('M');
   const rig=bone(male?'Seoul':'Sora');
   const hand=bone(male?'Hand.R':'RightHand');
   const foot=bone(male?'Foot.L':'LeftFoot');
   const head=bone('Head'),spine=bone('Spine');
   const props=rig.getChildTransformNodes(true).filter(n=>!n.name.endsWith('Hips')&&!n.name.includes('SeoulLOD'));
   const position=(n:typeof hand)=>Vector3.TransformCoordinates(n.computeWorldMatrix(true).getTranslation(),rig.computeWorldMatrix(true).clone().invert());
   const idle=new ResidentIdle(rig);
   motion.pose(false,2.8,0);
   const contact=props.map(p=>Vector3.Distance(position(hand),position(p)));
   const planted=position(foot),before=position(head);
   idle.apply(1.38,'Look');
   expect(Vector3.Distance(planted,position(foot)),id).toBeLessThan(.00001);
   expect(Vector3.Distance(before,position(head)),id).toBeGreaterThan(.0001);
   for(const [i,prop] of props.entries()){
    expect(Math.abs(contact[i]-Vector3.Distance(position(hand),position(prop))),id+' '+prop.name).toBeLessThan(.00001);
   }
   motion.pose(false,3.4,0);
   const base=position(head),rotation=spine.rotationQuaternion!.clone();
   expect(nodes.filter(n=>n.name.includes('SeoulLOD')).every(n=>n.position.lengthSquared()===0),id).toBe(true);
   for(let k=0;k<40;k++)motion.pose(false,3.4,0);
   expect(Vector3.Distance(base,position(head)),id+' repeat').toBeLessThan(.00001);
   expect(spine.rotationQuaternion!.equalsWithEpsilon(rotation,.00001),id+' repeat').toBe(true);
   motion.reset();
   motion.bindActor('different walker');
   motion.pose(false,3.4,0);
   expect(Vector3.Distance(base,position(head)),id+' variation').toBeGreaterThan(.00001);
   // Camera holders (M01, M03 and the M01-based EGM2) shift their feet while shooting.
   if(male&&!['M01','M03','EGM2'].includes(id)){
    const footStart=position(foot);
    for(let t=3.5;t<16;t+=.1){
     motion.pose(false,t,0);
     expect(Vector3.Distance(footStart,position(foot)),id+' resting foot').toBeLessThan(.005);
    }
   }
   entries.dispose();asset.dispose();
  }
 }finally{scene.dispose();engine.dispose()}
},60000);
