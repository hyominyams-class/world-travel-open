export type HillStage='rested'|'breathing'|'slow'|'faint';

/** A short story beat, not a medical model. Walking alone never triggers
 * the faint. Resting or sheltering dissipates exertion; one visit, one scene. */
export class HighlandEffort{
 private load=0;
 private visited=false;
 // The effort clock stays in real seconds even as the world slows down.
 get fade(){
  const t=Math.max(0,Math.min(1,(this.load-6.5)/3.5));
  return t*t*(3-2*t);
 }
 get pace(){return 1-.84*this.fade;}
 get stage():HillStage {
   if(this.load>=10)return 'faint';
   if(this.load>=5)return 'slow';
   return this.load>=2?'breathing':'rested';
 }
 advance(seconds:number,moving:boolean,running:boolean,sheltered:boolean):HillStage{
   if(!Number.isFinite(seconds)||seconds<=0||this.visited)return this.stage;
   const dt=Math.min(.25,seconds);
   if(sheltered||!moving)this.load=Math.max(0,this.load-dt*2);
   else if(running)this.load+=dt;
   else this.load=this.load>3?Math.max(3,this.load-dt):Math.min(3,this.load+dt*.23);
   if(this.load>=10)this.visited=true;
   return this.stage;
 }
 recovered(){this.load=0;this.visited=true;}
}
