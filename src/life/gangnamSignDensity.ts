import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
/** Keep one readable building name at its lowest authored mounting point. */
export function reduceGangnamBuildingNames(meshes:readonly AbstractMesh[]):number{
 const groups=new Map<string,AbstractMesh[]>();
 for(const m of meshes){if(!/^(Signature sign |V7 sign )/.test(m.name)||m.getTotalVertices()===0)continue;const key=m.name.replace(/\.\d+$/,'');const group=groups.get(key)??[];group.push(m);groups.set(key,group);}
 let hidden=0;
 for(const group of groups.values()){
  group.forEach(m=>m.computeWorldMatrix(true));group.sort((a,b)=>a.getBoundingInfo().boundingBox.centerWorld.y-b.getBoundingInfo().boundingBox.centerWorld.y);
  for(const m of group.slice(1)){m.setEnabled(false);m.metadata={...m.metadata,reducedGangnamSign:true};hidden++;}
 }
 return hidden;
}
