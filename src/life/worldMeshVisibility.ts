import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';

type VisibilityMesh=Pick<AbstractMesh,'name'|'metadata'|'setEnabled'>;

/** The scene's world mesh list and authored names are fixed by the end of loading. */
export function prepareWorldMeshVisibility(meshes:readonly VisibilityMesh[]){
 const hidden:VisibilityMesh[]=[];
 const leaves:VisibilityMesh[]=[];
 const autumnLitter:VisibilityMesh[]=[];
 const homeBooks:VisibilityMesh[]=[];

 for(const mesh of meshes){
  const {name}=mesh;
  // Scenery replacements take precedence. Otherwise later authored rules win.
  if(mesh.metadata?.replacedBySceneryKit)hidden.push(mesh);
  else if(/NamsanLeaf|DECIDUOUS_LEAVES|TREE_.*leaf/.test(name))leaves.push(mesh);
  else if(name.includes('SPRING_BLOSSOMS'))hidden.push(mesh);
  else if(name.includes('AUTUMN_LITTER'))autumnLitter.push(mesh);
  else if(/Home_umbrella|Pack_(?:water|umbrella|cap)/.test(name))hidden.push(mesh);
  else if(name.includes('Home_book'))homeBooks.push(mesh);
 }

 return (season:'summer'|'autumn'|'winter',showHomeBooks:boolean)=>{
  for(const mesh of hidden)mesh.setEnabled(false);
  for(const mesh of leaves)mesh.setEnabled(season!=='winter');
  for(const mesh of autumnLitter)mesh.setEnabled(season==='autumn');
  for(const mesh of homeBooks)mesh.setEnabled(showHomeBooks);
 };
}
