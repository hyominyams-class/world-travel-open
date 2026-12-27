import {afterEach,expect,it,vi} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {ServiceActors} from '../src/travel/ServiceActors';
import manifest from '../public/assets/travel/characters.json';

const {load}=vi.hoisted(()=>({load:vi.fn()}));
vi.mock('@babylonjs/core/Loading/sceneLoader',()=>({LoadAssetContainerAsync:load}));

let engine:NullEngine|undefined;
afterEach(()=>{
 engine?.dispose();
 vi.unstubAllGlobals();
 load.mockReset();
});

function setup(){
 engine=new NullEngine();
 vi.stubGlobal('location',{search:''});
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json(manifest)));
 return new Scene(engine);
}

function container(){
 return {addAllToScene:vi.fn(),dispose:vi.fn(),rootNodes:[],meshes:[],animationGroups:[]};
}

it('loads each counter its own staff model at the chosen quality, with its texture inside the model',async()=>{
 const scene=setup();
 const cases=[['cafe',manifest.barista],['convenience',manifest.clerk],['gangnam',manifest.vendor],['sg_kampong',manifest.hawker]] as const;
 for(const quality of ['high','standard'] as const)for(const [place,asset] of cases){
  load.mockResolvedValueOnce(container());
  await ServiceActors.create(scene,place,quality);
  expect(load.mock.lastCall?.[0]).toBe(asset.variants[quality]);
  // No shared-skin alias: the generated staff carry their own embedded texture.
  expect(load.mock.lastCall?.[2]).toBeUndefined();
 }
 expect(load).toHaveBeenCalledTimes(8);
});

it('keeps the Kampong Glam stall on the cafe model when the stall-holder entry is missing',async()=>{
 const scene=setup();
 const {hawker:_,...withoutHawker}=manifest;
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json(withoutHawker)));
 load.mockResolvedValue(container());
 await ServiceActors.create(scene,'sg_kampong','standard');
 expect(load.mock.lastCall?.[0]).toBe(manifest.barista.variants.standard);
});

/**
 * Fake clips with real lengths (60 frames a second, as the glTF loader makes them); seek() moves one in time.
 * Like Babylon, a clip reports frame 0 until it has run one tick.
 */
function animated(){
 const lengths={Idle:120,Greet:66,Scan:54,Serve:78,Look:180,Nod:45,Work:150};
 const groups=Object.entries(lengths).map(([name,frames])=>{
  const g:any={
   name,from:0,to:frames*2,enableBlending:false,blendingSpeed:0,isStarted:false,isPlaying:false,frame:0,ticked:false,loop:false,ends:[],
   targetedAnimations:[{animation:{framePerSecond:60}}],
   get animatables(){return g.isStarted?[{masterFrame:g.ticked?g.frame:0}]:[];},
   start:vi.fn((loop:boolean,_speed:number,from?:number)=>{g.isStarted=g.isPlaying=true;g.loop=loop;g.frame=from??0;g.ticked=false;}),
   stop:vi.fn(()=>{g.isStarted=g.isPlaying=false;}),
   pause:vi.fn(),play:vi.fn(),
   onAnimationGroupEndObservable:{clear:vi.fn(()=>{g.ends=[];}),addOnce:vi.fn((f:()=>void)=>{g.ends.push(f);})},
   seek(seconds:number){
    g.frame=seconds*60;g.ticked=true;
    if(!g.loop&&g.frame>=g.to){g.isStarted=g.isPlaying=false;const ends=g.ends;g.ends=[];for(const f of ends)f();}
   },
  };
  return g;
 });
 const clip=(name:string)=>groups.find(g=>g.name===name)!;
 return {...container(),transformNodes:[],animationGroups:groups,clip,started:()=>groups.filter(g=>g.start.mock.calls.length).map(g=>g.name)};
}

it('cross-fades clips, nods after a finished pickup and when a customer walks up',async()=>{
 const scene=setup();
 const loaded=animated();load.mockResolvedValue(loaded);
 const actors=await ServiceActors.create(scene,'cafe','standard');
 expect(loaded.animationGroups.every(g=>g.enableBlending&&g.blendingSpeed>0&&g.blendingSpeed<.2)).toBe(true);
 expect(loaded.started()).toEqual(['Idle']);
 const notify=vi.fn(),far=new Vector3(3.05+10,0,-.5);
 actors.update({id:'coffee_pick',nonce:7} as any,0,false,'standard',notify,far);
 expect(loaded.animationGroups.find(g=>g.name==='Serve')!.isStarted).toBe(true);
 actors.update(undefined,7,false,'standard',notify,far);
 expect(loaded.animationGroups.find(g=>g.name==='Nod')!.isStarted).toBe(true);
 // The barista faces -X; a customer two metres in front of her, on the other side of the counter.
 const fresh=animated();load.mockResolvedValue(fresh);
 const other=await ServiceActors.create(scene,'cafe','standard');
 other.update(undefined,0,false,'standard',notify,new Vector3(3.05-2,0,-.5));
 expect(fresh.animationGroups.find(g=>g.name==='Nod')!.isStarted).toBe(true);
});

it('lets the bow show, then moves the hands from pose to pose above the counter and lowers them before a nod',async()=>{
 const scene=setup();
 const loaded=animated();load.mockResolvedValue(loaded);
 const actors=await ServiceActors.create(scene,'cafe','standard');
 const notify=vi.fn(),far=new Vector3(3.05+10,0,-.5),reach=manifest.barista.reach;
 expect(reach).toEqual({scan:.28,serve:.28,work:.14});
 // The order step finishes at once and payment starts: the bow still plays out before the scan.
 actors.update({id:'order',nonce:7} as any,0,false,'standard',notify,far);
 actors.update({id:'coffee_pay',nonce:8} as any,7,false,'standard',notify,far);
 expect(loaded.clip('Greet').isStarted).toBe(true);
 expect(loaded.clip('Scan').isStarted).toBe(false);
 expect(loaded.clip('Nod').start).not.toHaveBeenCalled();
 loaded.clip('Greet').seek(1.2);actors.update({id:'coffee_pay',nonce:8} as any,7,false,'standard',notify,far);
 expect(loaded.clip('Scan').start.mock.lastCall?.[2]).toBe(0);
 // Paid while the hands are on the counter: the serve starts with its hands already there. Payment and the
 // pickup both ask for it in the same frame, and the second ask must not drop the hands to the start.
 const serve=loaded.clip('Serve');
 loaded.clip('Scan').seek(.9);actors.update({id:'coffee_pick',nonce:9} as any,8,false,'standard',notify,far);
 expect(serve.start.mock.calls.length).toBe(2);
 for(const call of serve.start.mock.calls)expect(call[2]).toBeCloseTo(serve.to*reach.serve);
 // Picked up: the hands come down along the serve's own way back before the nod of thanks.
 actors.update(undefined,9,false,'standard',notify,far);
 expect(serve.start.mock.lastCall?.[2]).toBeCloseTo(serve.to*(1-reach.serve));
 expect(loaded.clip('Nod').isStarted).toBe(false);
 serve.seek(serve.to/60);
 expect(loaded.clip('Nod').isStarted).toBe(true);
});

it('turns the head to a customer who walks up while the hands come down from a chore',async()=>{
 const scene=setup();vi.spyOn(scene.getEngine(),'getDeltaTime').mockReturnValue(50);
 const loaded=animated();load.mockResolvedValue(loaded);
 const actors=await ServiceActors.create(scene,'cafe','standard');
 const notify=vi.fn(),near=new Vector3(3.05-2,0,-.5),work=loaded.clip('Work');
 (actors as any).request('work',false);work.seek(2);
 // The customer arrives: the hands start down, and the nod waits for them while the head already turns.
 for(let i=0;i<8;i++)actors.update(undefined,0,false,'standard',notify,near);
 expect(work.isStarted).toBe(true);
 expect(loaded.clip('Nod').isStarted).toBe(false);
 expect((actors as any).look.amount).toBeGreaterThan(.5);
 work.seek(work.to/60);
 expect(loaded.clip('Nod').isStarted).toBe(true);
});

it('puts the chore down and nods for a customer at the cafe order spot, 3.2 m back',async()=>{
 const scene=setup();vi.spyOn(scene.getEngine(),'getDeltaTime').mockReturnValue(50);
 const loaded=animated();load.mockResolvedValue(loaded);
 const actors=await ServiceActors.create(scene,'cafe','standard');
 const notify=vi.fn(),spot=new Vector3(1.05,0,2),work=loaded.clip('Work');
 (actors as any).request('work',false);work.seek(2);
 for(let i=0;i<4;i++)actors.update(undefined,0,false,'standard',notify,spot);
 expect((actors as any).lowering).toBe(true);
 work.seek(work.to/60);
 expect(loaded.clip('Nod').isStarted).toBe(true);
});

it('still bows to a customer who orders and pays while the hands come down from a chore',async()=>{
 const scene=setup();vi.spyOn(scene.getEngine(),'getDeltaTime').mockReturnValue(50);
 const loaded=animated();load.mockResolvedValue(loaded);
 const actors=await ServiceActors.create(scene,'cafe','standard');
 const notify=vi.fn(),spot=new Vector3(1.05,0,2),work=loaded.clip('Work'),greet=loaded.clip('Greet');
 (actors as any).request('work',false);work.seek(2);
 actors.update(undefined,0,false,'standard',notify,spot);
 expect((actors as any).lowering).toBe(true);
 // Before the hands are down: the order starts, finishes, and payment starts.
 actors.update({id:'order',nonce:7} as any,0,false,'standard',notify,spot);
 actors.update({id:'coffee_pay',nonce:8} as any,7,false,'standard',notify,spot);
 expect(greet.start).not.toHaveBeenCalled();
 work.seek(work.to/60);
 expect(greet.isStarted).toBe(true);
 expect(loaded.clip('Scan').isStarted).toBe(false);
 actors.update({id:'coffee_pay',nonce:8} as any,7,false,'standard',notify,spot);
 expect(loaded.clip('Scan').isStarted).toBe(false);
 // The bow shows, then the payment scan follows; nothing else squeezes in between.
 greet.seek(1.2);actors.update({id:'coffee_pay',nonce:8} as any,7,false,'standard',notify,spot);
 expect(loaded.clip('Scan').isStarted).toBe(true);
 expect(loaded.clip('Nod').start).not.toHaveBeenCalled();
});

it('bows, then goes back to its idle routine, when the order is cancelled while the hands come down',async()=>{
 const scene=setup();vi.spyOn(scene.getEngine(),'getDeltaTime').mockReturnValue(50);
 const loaded=animated();load.mockResolvedValue(loaded);
 const actors=await ServiceActors.create(scene,'cafe','standard');
 const notify=vi.fn(),spot=new Vector3(1.05,0,2),far=new Vector3(3.05+10,0,-.5),work=loaded.clip('Work'),greet=loaded.clip('Greet');
 (actors as any).request('work',false);work.seek(2);
 actors.update(undefined,0,false,'standard',notify,spot);
 actors.update({id:'order',nonce:7} as any,0,false,'standard',notify,spot);
 actors.update(undefined,0,false,'standard',notify,spot);
 work.seek(work.to/60);
 expect(greet.isStarted).toBe(true);
 const idles=loaded.clip('Idle').start.mock.calls.length;
 greet.seek(1.2);actors.update(undefined,0,false,'standard',notify,spot);
 expect(loaded.clip('Idle').start.mock.calls.length).toBe(idles+1);
 expect((actors as any).pending).toBeUndefined();
 // The customer leaves: within a few idle waits the staff member looks around or picks a chore up again.
 const before=loaded.clip('Look').start.mock.calls.length+work.start.mock.calls.length;
 for(let i=0;i<300;i++)actors.update(undefined,0,false,'standard',notify,far);
 expect(loaded.clip('Look').start.mock.calls.length+work.start.mock.calls.length).toBeGreaterThan(before);
});
