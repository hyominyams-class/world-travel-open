import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { insidePolygon } from '../world/cityhallGeometry';

/** Keep complete connected blades, never isolated triangles or distance-based patches. */
export function lawnBladeGeometry(data: VertexData, keep: (x:number,z:number)=>boolean = ()=>true, detail:'full'|'distant'='full'): VertexData {
  const positions=data.positions!,indices=data.indices!;
  const parents=Array.from({length:positions.length/3},(_,i)=>i);
  const root=(i:number):number=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;};
  for(let i=0;i<indices.length;i+=3){const a=root(indices[i]);parents[root(indices[i+1])]=a;parents[root(indices[i+2])]=a;}
  const groups=new Map<number,number[]>();
  for(let i=0;i<parents.length;i++){const r=root(i);const group=groups.get(r)??[];group.push(i);groups.set(r,group);}
  const accepted=new Set<number>(),distantComponents=new Set<number>(),distantTriangles:number[][]=[];let blade=0;
  for(const vertices of groups.values()) {
    // Spatially scattered authored blades: retain one in four with unchanged shape and color.
    if(blade++%4!==0)continue;
    if(!vertices.every(i=>keep(positions[i*3],positions[i*3+2])))continue;
    if(detail==='distant'&&vertices.length===5){
      // Same blades, roots, tips and vertex colours; replace only sub-pixel bend
      // segments. Never thin the lawn further or remove patches by distance.
      const ordered=[...vertices].sort((a,b)=>positions[a*3+1]-positions[b*3+1]);
      const triangle=[ordered[0],ordered[1],ordered[4]];
      if(data.normals){
        const [a,b,c]=triangle,u=[0,1,2].map(k=>positions[b*3+k]-positions[a*3+k]),v=[0,1,2].map(k=>positions[c*3+k]-positions[a*3+k]);
        const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
        if(cross.reduce((s,n,k)=>s+n*data.normals![a*3+k],0)<0)[triangle[0],triangle[1]]=[triangle[1],triangle[0]];
      }
      distantComponents.add(root(vertices[0]));distantTriangles.push(triangle);
      for(const i of triangle)accepted.add(i);
    }else for(const i of vertices)accepted.add(i);
  }
  const result=new VertexData(),mapping=new Map<number,number>();
  const attributes=['positions','normals','uvs','colors','tangents'] as const;
  for(const key of attributes)if(data[key])result[key]=[];
  for(const i of accepted){mapping.set(i,mapping.size);for(const key of attributes){const source=data[key],target=result[key] as number[]|undefined;if(source&&target){const size=source.length/parents.length;for(let n=0;n<size;n++)target.push(source[i*size+n]);}}}
  result.indices=[];
  for(let i=0;i<indices.length;i+=3)if(!distantComponents.has(root(indices[i]))&&accepted.has(indices[i]))result.indices.push(mapping.get(indices[i])!,mapping.get(indices[i+1])!,mapping.get(indices[i+2])!);
  for(const triangle of distantTriangles)result.indices.push(...triangle.map(i=>mapping.get(i)!));
  return result;
}

export function lawnTiles(ring:number[][]):{x:number;z:number;edge:boolean}[] {
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]),tiles=[];
  for(let z=Math.floor(Math.min(...zs));z<=Math.ceil(Math.max(...zs));z+=2)for(let x=Math.floor(Math.min(...xs));x<=Math.ceil(Math.max(...xs));x+=2){
    const samples=[[-1.02,-1.02],[-1.02,1.02],[1.02,-1.02],[1.02,1.02],[0,0]].map(([dx,dz])=>insidePolygon({x:x+dx,z:z+dz},ring));
    if(samples.some(Boolean))tiles.push({x,z,edge:!samples.every(Boolean)});
  }
  return tiles;
}
