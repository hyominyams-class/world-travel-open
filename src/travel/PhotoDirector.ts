import {Matrix,Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector';
import {Ray} from '@babylonjs/core/Culling/ray';
import type {Scene} from '@babylonjs/core/scene';
import type {UniversalCamera} from '@babylonjs/core/Cameras/universalCamera';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import type {ThirdPersonPlayer} from '../life/ThirdPersonPlayer';
import type {Place} from '../life/state';
import {photoSubjects,photoFraming,photoMissionInReach,type PhotoRequest,type PhotoFrame} from './photo';

/** Owns the lens only. Never changes the actor's position, yaw, seat, or items. */
export class PhotoDirector {
 private request?:PhotoRequest;
 private saved?:{position:Vector3;rotation:Vector3;quaternion:Quaternion|null;fov:number};
 private hidden=new Map<AbstractMesh,boolean>();
 private aim=Vector3.Zero();private desired=Vector3.Zero();private origin=Vector3.Zero();
 private yaw=0;private pitch=0;private previousAlign=-1;
 private lastReport=0;private lastFrame:PhotoFrame={ready:false,reason:'loading'};
 private queryKey='';
 constructor(private scene:Scene,private camera:UniversalCamera,private player:ThirdPersonPlayer,private place:Place,private navigationPosition?:()=>Vector3){}
 get active(){return !!this.request;}
 private matchesSubject(mesh:AbstractMesh,match:RegExp){if(match.test(mesh.name))return true;for(let node=mesh.parent;node;node=node.parent)if(match.test(node.name))return true;return false;}
 private hide(mesh:AbstractMesh){if(!this.hidden.has(mesh))this.hidden.set(mesh,mesh.isVisible);mesh.isVisible=false;}
 private unobstructed(mesh:AbstractMesh){
  if(!mesh.isEnabled()||!mesh.isVisible||mesh.getTotalVertices()===0||mesh.layerMask===0)return false;
  // CPU picking sees a rectangular leaf card, including its transparent gaps.
  // Treat these porous foreground sprays as framing; opaque trunks and walls
  // still have to leave at least one ray to the actual mission subject clear.
  if(mesh.name.includes('canopy cards')&&mesh.material?.needAlphaTesting())return false;
  if(/glass|rain|snow|sky|target|route|destination|light|puff|breath|water flow/i.test(mesh.name)||mesh.material?.alpha!==undefined&&mesh.material.alpha<.5)return false;
  return !this.player.meshes.includes(mesh)&&!mesh.isDescendantOf(this.player.root);
 }
 rotate(dx:number,dy:number){if(!this.active)return;this.yaw+=dx*.003;this.pitch=Math.max(-.8,Math.min(.75,this.pitch+dy*.003));this.targetFromAngles();this.aim.copyFrom(this.desired);}
 private targetFromAngles(){this.desired.copyFrom(this.origin).addInPlace(new Vector3(Math.sin(this.yaw)*Math.cos(this.pitch)*100,-Math.sin(this.pitch)*100,-Math.cos(this.yaw)*Math.cos(this.pitch)*100));}
 update(request:PhotoRequest|undefined,seated:boolean,dt:number,report?:(frame:PhotoFrame)=>void,reduced=false){
  if(!request){if(this.request)this.restore();return;}
  if(!this.request){
   this.player.restoreCameraOcclusion();
   this.saved={position:this.camera.position.clone(),rotation:this.camera.rotation.clone(),quaternion:this.camera.rotationQuaternion?.clone()??null,fov:this.camera.fov};
   if(this.player.riding)this.origin.copyFrom(this.player.eyePosition());else this.origin.copyFrom(this.player.position).addInPlace(new Vector3(0,seated?1.22:1.6,0));
   if(request.mission==='rain_window')this.origin.addInPlace(new Vector3(.5,.20,.12));
   this.camera.position.copyFrom(this.origin);this.camera.fov=.92;
   this.aim.copyFrom(this.origin).addInPlace(this.camera.getForwardRay().direction.scale(100));this.previousAlign=-1;
  }
  this.request=request;
  if(this.previousAlign!==request.align){
   this.previousAlign=request.align;
   this.desired.copyFrom(request.mission?Vector3.FromArray([...photoSubjects[request.mission].aim]):this.origin.add(this.camera.getForwardRay().direction.scale(100)));
   const d=this.desired.subtract(this.origin);this.yaw=Math.atan2(d.x,-d.z);this.pitch=-Math.atan2(d.y,Math.hypot(d.x,d.z));
  }
  Vector3.LerpToRef(this.aim,this.desired,reduced?1:1-Math.exp(-dt*12),this.aim);
  this.camera.position.copyFrom(this.origin);this.camera.setTarget(this.aim);
  for(const mesh of this.player.root.getChildMeshes())this.hide(mesh);
  for(const mesh of this.player.meshes)this.hide(mesh);
  for(const mesh of this.scene.meshes)if(/^(Route |Indoor target |Travel destination|Player contact|Player ground|Player foot contact)/.test(mesh.name)){this.hide(mesh);}
  this.lastReport+=dt;if(this.lastReport>.1){this.lastReport=0;this.lastFrame=this.evaluate(false);report?.(this.lastFrame);}
 }
 evaluate(force=true):PhotoFrame {
  const mission=this.request?.mission;if(!mission)return {ready:true,reason:'ready'};
  const position=this.navigationPosition?.()??this.player.position;
  const key=[mission,this.scene.meshes.length,...this.camera.position.asArray(),...this.camera.rotation.asArray(),...position.asArray(),this.camera.fov].map(v=>typeof v==='number'?v.toFixed(4):v).join('|');
  if(!force&&key===this.queryKey)return this.lastFrame;this.queryKey=key;
  const def=photoSubjects[mission],meshes=this.scene.meshes.filter(m=>this.matchesSubject(m,def.match)&&m.getTotalVertices()>0&&m.isEnabled());
  const point=Vector3.FromArray([...def.aim]);
  this.camera.getViewMatrix(true);this.camera.getProjectionMatrix(true);this.scene.updateTransformMatrix(true);
  const p=Vector3.Project(point,Matrix.Identity(),this.scene.getTransformMatrix(),this.camera.viewport.toGlobal(1,1));
  const front=Vector3.Dot(point.subtract(this.camera.position),this.camera.getForwardRay().direction)>0;
  const points=mission==='rain_window'?[point,point.add(new Vector3(0,.025,0)),point.add(new Vector3(0,-.025,0))]:[point,point.add(new Vector3(0,.7,0)),point.add(new Vector3(0,-.6,0))];
  // This subject is a kilometre-wide city, not a single facade. A narrow window
  // mullion must not reject the visible city on either side of the centre ray.
  if(mission==='autumn_seoul')points.push(point.add(new Vector3(-300,0,0)),point.add(new Vector3(300,0,0)));
  let visible=0;
  for(const target of points){
   const projected=Vector3.Project(target,Matrix.Identity(),this.scene.getTransformMatrix(),this.camera.viewport.toGlobal(1,1));
   const offset=target.subtract(this.camera.position),distance=offset.length();
   if(Vector3.Dot(offset,this.camera.getForwardRay().direction)<=0||projected.x<.03||projected.x>.97||projected.y<.03||projected.y>.97)continue;
   const hit=this.scene.pickWithRay(new Ray(this.camera.position,offset.normalize(),mission==='autumn_seoul'?9000:distance+80),m=>this.unobstructed(m)||this.matchesSubject(m,def.match)&&m.isEnabled()&&m.isVisible&&m.getTotalVertices()>0);if(hit?.pickedMesh&&this.matchesSubject(hit.pickedMesh,def.match))visible++;
  }
  // The target box is intentionally compact: scenery is framed, not pixel-scored.
  const rect={x:Math.min(.51,Math.max(.05,p.x-.22)),y:Math.min(.53,Math.max(.07,p.y-.20)),width:.44,height:.40};
  return this.lastFrame=photoFraming({inZone:this.place===def.place&&photoMissionInReach(mission,position.asArray()),available:meshes.length>0,visible:visible>0,center:{x:p.x,y:p.y},rect,front});
 }
 async capture(canvas:HTMLCanvasElement){
  if(!this.active)throw Error('photo inactive');
  const frame=this.evaluate();if(!frame.ready)throw Error('photo subject not framed');
  this.scene.render();return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?.size?resolve(blob):reject(Error('photo capture failed')),'image/jpeg',.9));
 }
 private restore(){
  for(const [mesh,visible]of this.hidden)if(!mesh.isDisposed())mesh.isVisible=visible;this.hidden.clear();
  if(this.saved){this.camera.position.copyFrom(this.saved.position);this.camera.rotation.copyFrom(this.saved.rotation);this.camera.rotationQuaternion=this.saved.quaternion;this.camera.fov=this.saved.fov;}
  this.request=undefined;this.saved=undefined;this.previousAlign=-1;this.queryKey='';
 }
 dispose(){this.restore();}
}
