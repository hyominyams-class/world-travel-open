import type {Place} from './state';

export function prepareMaterialLightingTargets<T extends {name:string}>(materials:readonly T[],place:Place){
 const observatory=place==='observatory',gangnam=place==='gangnam',rwanda=place.startsWith('rw_');
 const weather=[];
 const gangnamFacades:{record:T;intensity:number}[]=[];
 const gangnamBillboards:T[]=[];
 const gangnamHardware:T[]=[];
 const gangnamWindows:T[]=[];

 for(const record of materials){
  const {name}=record;
  const rwandaGround=rwanda&&/^RW (ground|path|agricultural soil|stone)/.test(name);
  const nightAmbient=(observatory||gangnam)&&!/^(NightBaked|FacadeBaked|ArchitectureBaked|SignatureBaked) /.test(name);
  const exterior=gangnam||/^(City|Forest|Road|Roof|Terrain)/.test(name);
  const architectureGlow=/^ARCH (room|shade|far glazing|library room) /.test(name);
  const windowGlow=name.includes('Windows');
  const lampGlow=name.includes('lamp')||name.includes('Lamp');
  const observatoryCity=observatory&&/^City\d+$/.test(name);
  const observatoryForest=observatory&&/^Forest\d+$/.test(name);
  const observatoryAccent=observatory&&/^(WindowGlow(Warm|Soft|Cool|Highlight|Crown)|tile|Road)$/.test(name);
  const wetmat=name.includes('wetmat');
  const namsanLeaf=name.includes('NamsanLeaf');
  const deciduous=/leaf[ABC]|DECIDUOUS/i.test(name);
  if(rwandaGround||nightAmbient||architectureGlow||windowGlow||lampGlow||observatoryCity||observatoryForest||
   observatoryAccent||wetmat||namsanLeaf||deciduous){
   weather.push({record,rwandaGround,nightAmbient,exterior,architectureGlow,windowGlow,lampGlow,
    observatoryCity,observatoryForest,wetmat,namsanLeaf,deciduous});
  }

  if(gangnam){
   if(name.startsWith('Facade ')||name.startsWith('Tower '))gangnamFacades.push({record,intensity:name.startsWith('Tower Signature ')?1.1:.8});
   if(name.startsWith('Tower Billboard '))gangnamBillboards.push(record);
   if(/^H (glass|brass|metal)/.test(name))gangnamHardware.push(record);
   if(name.startsWith('Street upper windows'))gangnamWindows.push(record);
  }
 }

 return {weather,gangnamFacades,gangnamBillboards,gangnamHardware,gangnamWindows};
}
