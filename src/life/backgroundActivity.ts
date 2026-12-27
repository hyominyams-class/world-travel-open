import type {EgyptBackgroundBehavior} from '../travel/egypt/sceneryProfile';
type Point3=Readonly<{x:number;y:number;z:number}>;
/** Same 3D nearest/tie policy as the former stable sort, without copying/sorting
 * a blocker list separately for every resident on every frame. */
export function nearestBackgroundBlocker<T extends Point3>(position:Point3,player:T|undefined,peers:readonly T[]):T|undefined{
 const distance=(p:Point3)=>(p.x-position.x)**2+(p.y-position.y)**2+(p.z-position.z)**2;
 let nearest=player,best=player?distance(player):Infinity;
 for(const peer of peers){const next=distance(peer);if(next<best){best=next;nearest=peer;}}
 return nearest;
}
/** Decorative sightseeing loops have staggered dwell times and no saved events. */
export function backgroundActivity(behavior:EgyptBackgroundBehavior,seconds:number,seed:number,touring:boolean):EgyptBackgroundBehavior{
 if(!touring||!['walk','look','photo'].includes(behavior))return behavior;
 const walking=behavior==='walk'?12+seed%5:0,cycle=walking+12;
 const phase=((seconds+seed*2.37)%cycle+cycle)%cycle;
 if(phase<walking)return 'walk';
 return phase<walking+4||phase>=walking+9?'look':'photo';
}
/** Standing visitors stroll to a nearby spot, linger, and come back, so nobody
 * stays rooted to one point. `along` runs 0 → 1 → 0 over one cycle. */
export function strollPhase(clock:number,seed:number,length:number){
 if(length<=0)return {along:0,moving:false};
 const stay=8+seed%4*1.9,away=5+seed%3*1.6,walk=length/.8;
 const cycle=stay+walk+away+walk;
 const c=((clock+seed*3.1)%cycle+cycle)%cycle;
 const ease=(x:number)=>x*x*(3-2*x);
 if(c<stay)return {along:0,moving:false};
 if(c<stay+walk)return {along:ease((c-stay)/walk),moving:true};
 if(c<stay+walk+away)return {along:1,moving:false};
 return {along:1-ease((c-stay-walk-away)/walk),moving:true};
}
