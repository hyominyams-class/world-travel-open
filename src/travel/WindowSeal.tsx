import {BookOpen,Camera,Compass,Globe2,Map,NotebookPen,Settings2,ShoppingBag,Tickets,Utensils, type LucideIcon} from 'lucide-react';

const seals:Record<string,LucideIcon>={
 records:NotebookPen,fieldGuide:BookOpen,atlas:BookOpen,routes:Map,mobileMap:Map,settings:Settings2,
 pause:Settings2,credits:Globe2,photoObserve:Camera,order:Utensils,umbrella:ShoppingBag,quiz:Tickets,
};
export function WindowSeal({kind}:{kind?:string}){
 const Icon=kind&&seals[kind]||Compass;
 return <span hidden className="travel-seal" aria-hidden="true"><Icon size={23} strokeWidth={1.9}/></span>;
}
