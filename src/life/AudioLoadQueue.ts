type Job={key:string;priority:number;order:number;run:(signal:AbortSignal)=>Promise<void>;controller:AbortController;promise:Promise<void>;resolve:()=>void};
/** One shared fetch/decode budget; Web Audio decode itself cannot be aborted. */
export class AudioLoadQueue{
 private jobs=new Map<string,Job>();private active=new Set<Job>();private order=0;private scheduled=false;private paused=false;private dead=false;private peak=0;private completed=0;
 constructor(private limit=2){}
 enqueue(key:string,priority:number,run:Job['run']):Promise<void>{
  if(this.dead)return Promise.resolve();
  const existing=this.jobs.get(key);if(existing)return existing.promise;
  let resolve!:()=>void;const promise=new Promise<void>(r=>resolve=r),job={key,priority,order:this.order++,run,controller:new AbortController(),promise,resolve};
  this.jobs.set(key,job);this.schedule();return promise;
 }
 prioritize(key:string,priority:number){const job=this.jobs.get(key);if(job)job.priority=priority;}
 pause(){this.paused=true;}
 resume(){if(this.dead)return;this.paused=false;this.schedule();}
 private schedule(){if(this.scheduled||this.paused||this.dead)return;this.scheduled=true;queueMicrotask(()=>{this.scheduled=false;this.pump();});}
 private pump(){
  if(this.dead||this.paused)return;
  while(this.active.size<this.limit){
   let next:Job|undefined;
   for(const job of this.jobs.values())if(!this.active.has(job)&&(!next||job.priority<next.priority||job.priority===next.priority&&job.order<next.order))next=job;
   if(!next)break;const job=next;this.active.add(job);this.peak=Math.max(this.peak,this.active.size);
   void Promise.resolve().then(()=>{if(!this.dead&&!job.controller.signal.aborted)return job.run(job.controller.signal);}).catch(()=>{/* Audio callers retain their existing fallback. */}).finally(()=>{
    this.active.delete(job);this.jobs.delete(job.key);this.completed++;job.resolve();this.schedule();
   });
  }
 }
 get stats(){return {active:this.active.size,pending:this.jobs.size-this.active.size,peak:this.peak,completed:this.completed,paused:this.paused};}
 dispose(){if(this.dead)return;this.dead=true;for(const job of this.jobs.values()){job.controller.abort();if(!this.active.has(job)){this.jobs.delete(job.key);job.resolve();}}}
}
