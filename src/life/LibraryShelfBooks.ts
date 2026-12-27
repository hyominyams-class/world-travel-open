import type {Scene} from '@babylonjs/core/scene';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Material} from '@babylonjs/core/Materials/material';

/**
 * Travel library hub shelves: replaces the baked box books with generated volumes.
 * Books get rounded spines, recessed page blocks, series runs, leaning books, lying
 * stacks and bookends. All shelved books render in three merged meshes that reuse
 * the room's spine-art, paper and pin materials. Baked room light is sampled from
 * the original spine faces (UV2 into the room lightmap), so the books keep the
 * same light and shelf shadow as the rest of the room.
 */

// Spine atlas columns (2172 px wide), as authored in tools/blender/refine_library_books.py.
const EDGES=[0,90,175,258,352,435,509,595,681,764,845,937,1019,1104,1181,1275,1361,1444,1537,1628,1714,1818,1915,2003,2079,2172];
// Dominant cloth colour of each column (sampled from public/assets/travel/book-spines.webp).
const CLOTH=['#294748','#6b7458','#e5d3b8','#944b35','#3c6366','#c89956','#395448','#99a499','#944d34','#e5d6bc','#2a4545','#939779',
 '#d7a763','#a15939','#25494e','#838969','#e6d4b8','#385b5a','#9b5539','#ba8a47','#3c5346','#1a3739','#9aa398','#e6d6ba'];
const ART_ASPECT=(724*.92)/2172; // column height in U units, for keeping motifs unsquashed

type Vec=[number,number,number];
type Unit={a:Vec;u:Vec;n:Vec;front:number;rows:number[];bays:[number,number][];skip?:(row:number,bay:number)=>boolean;maxDepth:number};
type Quad={aMin:number;aMax:number;uMin:number;uMax:number;uv2:[number,number][];row:number}; // corners: a0u0,a1u0,a0u1,a1u1

class Batch{
  pos:number[]=[];nrm:number[]=[];uv:number[]=[];uv2:number[]=[];col:number[]=[];idx:number[]=[];
  /** Adds a planar polygon (3 or 4 points, any winding); normal decides the facing. */
  face(points:Vec[],normal:Vec,uvs:[number,number][],colors:Vec[]|Vec,lookup:(p:Vec)=>[number,number]){
    const base=this.pos.length/3;
    const e1=sub(points[1],points[0]),e2=sub(points[2],points[0]);
    const flip=dot(cross(e1,e2),normal)<0;
    points.forEach((p,i)=>{
      this.pos.push(...p);this.nrm.push(...normal);this.uv.push(...uvs[i]);this.uv2.push(...lookup(p));
      const c=Array.isArray(colors[0])?(colors as Vec[])[i]:colors as Vec;this.col.push(c[0],c[1],c[2],1);
    });
    const tri=(a:number,b:number,c:number)=>flip?this.idx.push(base+a,base+c,base+b):this.idx.push(base+a,base+b,base+c);
    tri(0,1,2);if(points.length===4)tri(0,2,3);
  }
  /** A strip whose vertices carry individual normals (rounded spines). */
  strip(rows:Vec[][],normals:Vec[],uvs:[number,number][][],colors:Vec[][],lookup:(p:Vec)=>[number,number],outward:Vec){
    const base=this.pos.length/3,cols=rows[0].length;
    for(let r=0;r<rows.length;r++)for(let c=0;c<cols;c++){
      this.pos.push(...rows[r][c]);this.nrm.push(...normals[c]);this.uv.push(...uvs[r][c]);this.uv2.push(...lookup(rows[r][c]));this.col.push(...colors[r][c],1);
    }
    const flip=dot(cross(sub(rows[0][1],rows[0][0]),sub(rows[1][0],rows[0][0])),outward)<0;
    for(let r=0;r<rows.length-1;r++)for(let c=0;c<cols-1;c++){
      const a=base+r*cols+c,b=a+1,d=a+cols,e=d+1;
      if(flip)this.idx.push(a,d,b,b,d,e);else this.idx.push(a,b,d,b,e,d);
    }
  }
  build(name:string,scene:Scene,material:Material){
    const mesh=new Mesh(name,scene),data=new VertexData();
    data.positions=this.pos;data.normals=this.nrm;data.uvs=this.uv;data.uvs2=this.uv2;data.colors=this.col;data.indices=this.idx;
    data.applyToMesh(mesh,false);mesh.material=material;mesh.isPickable=false;mesh.hasVertexAlpha=false;
    mesh.freezeWorldMatrix();
    return mesh;
  }
}
const sub=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mulberry=(seed:number)=>()=>{seed|=0;seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};

const MAIN_ROWS=[.238,.638,1.038,1.438,1.838];
const SIDE_ROWS=[.2,.6,1,1.4,1.8];

export function rebuildLibraryShelfBooks(scene:Scene,meshes:readonly AbstractMesh[]):{added:Mesh[];removed:AbstractMesh[]}|undefined{
  const spineSources=meshes.filter(m=>m.name.startsWith('library_Cloth binding')&&m.material?.name==='Cloth binding 00 spine art');
  const removed=meshes.filter(m=>/^library_(Cloth binding|Page edges$|paper$|Library pin$)/.test(m.name));
  const spine=spineSources[0]?.material;
  const paper=meshes.find(m=>m.name==='library_Page edges')?.material;
  const pin=meshes.find(m=>m.name==='library_Library pin')?.material;
  if(!spine||!paper||!pin||!spineSources.length)return undefined;
  const left=-2.85,bay=1.14;
  const units:Unit[]=[
    {a:[1,0,0],u:[0,1,0],n:[0,0,1],front:0,rows:MAIN_ROWS,maxDepth:.44,
      bays:[0,1,2,3,4].map(i=>[left+i*bay+.034,left+(i+1)*bay-.034] as [number,number]),
      skip:(row,b)=>(row===1||row===2)&&b>=1&&b<=3},
    {a:[0,0,1],u:[0,1,0],n:[-1,0,0],front:0,rows:SIDE_ROWS,maxDepth:.27,bays:[[.375,1.925]]},
  ];
  // Original spine faces: their UV2 holds the baked light on the shelf front.
  const quads:Quad[][][]=units.map(u=>u.rows.map(()=>[]));
  let vFlip=false,uFlip=false,fronts=units.map(()=>[] as number[]);
  for(const mesh of spineSources){
    mesh.computeWorldMatrix(true);
    const p=mesh.getVerticesData(VertexBuffer.PositionKind),uv=mesh.getVerticesData(VertexBuffer.UVKind),uv2=mesh.getVerticesData(VertexBuffer.UV2Kind);
    if(!p||!uv||!uv2)return undefined;
    const world=mesh.getWorldMatrix(),v=new Vector3();
    for(let q=0;q+3<p.length/3;q+=4){
      const pts:Vec[]=[];for(let i=0;i<4;i++){Vector3.TransformCoordinatesFromFloatsToRef(p[(q+i)*3],p[(q+i)*3+1],p[(q+i)*3+2],world,v);pts.push([v.x,v.y,v.z]);}
      const normal=cross(sub(pts[1],pts[0]),sub(pts[2],pts[0]));
      const ui=units.findIndex(u=>Math.abs(dot(normal,u.n))>.7*Math.hypot(...normal));if(ui<0)continue;
      const unit=units[ui],a=pts.map(x=>dot(x,unit.a)),h=pts.map(x=>dot(x,unit.u));
      fronts[ui].push(...pts.map(x=>dot(x,unit.n)));
      const aMid=(Math.min(...a)+Math.max(...a))/2,uMid=(Math.min(...h)+Math.max(...h))/2;
      const corners:[number,number][]=[[0,0],[0,0],[0,0],[0,0]];
      for(let i=0;i<4;i++){const k=(a[i]>aMid?1:0)+(h[i]>uMid?2:0);corners[k]=[uv2[(q+i)*2],uv2[(q+i)*2+1]];
        if(k===0){const top=[0,1,2,3].find(j=>h[j]>uMid&&a[j]<=aMid);if(top!==undefined)vFlip=uv[(q+top)*2+1]<uv[(q+i)*2+1];
          const right=[0,1,2,3].find(j=>a[j]>aMid&&h[j]<=uMid);if(right!==undefined)uFlip=uv[(q+right)*2]<uv[(q+i)*2];}}
      const uMin=Math.min(...h),row=unit.rows.reduce((best,r,i)=>Math.abs(r-uMin)<Math.abs(unit.rows[best]-uMin)?i:best,0);
      quads[ui][row].push({aMin:Math.min(...a),aMax:Math.max(...a),uMin,uMax:Math.max(...h),uv2:corners,row});
    }
  }
  units.forEach((u,i)=>{const f=fronts[i];u.front=f.length?Math.max(...f)-.004:0;});
  if(units.some(u=>!u.front))return undefined;
  for(const unit of quads)for(const row of unit)row.sort((x,y)=>x.aMin-y.aMin);
  const lookupFor=(ui:number,row:number)=>(p:Vec):[number,number]=>{
    const unit=units[ui],a=dot(p,unit.a),h=dot(p,unit.u),list=quads[ui][row];
    let best=list[0],gap=Infinity;
    for(const q of list){const d=a<q.aMin?q.aMin-a:a>q.aMax?a-q.aMax:0;if(d<gap){gap=d;best=q;if(!d)break;}}
    if(!best)return[0,0];
    const s=Math.min(1,Math.max(0,(a-best.aMin)/Math.max(1e-4,best.aMax-best.aMin))),t=Math.min(1,Math.max(0,(h-best.uMin)/Math.max(1e-4,best.uMax-best.uMin)));
    const [c0,c1,c2,c3]=best.uv2;
    return[(c0[0]*(1-s)+c1[0]*s)*(1-t)+(c2[0]*(1-s)+c3[0]*s)*t,(c0[1]*(1-s)+c1[1]*s)*(1-t)+(c2[1]*(1-s)+c3[1]*s)*t];
  };
  const paperAlbedo=(paper as unknown as {albedoColor?:Color3}).albedoColor??new Color3(.8,.76,.65);
  const tint=(hex:string,k:number):Vec=>{const c=Color3.FromHexString(hex).toLinearSpace();return[c.r/paperAlbedo.r*k,c.g/paperAlbedo.g*k,c.b/paperAlbedo.b*k];};
  const pageTone=(k:number):Vec=>[1.02*k,.99*k,.93*k];
  const scale=(c:Vec,k:number):Vec=>[c[0]*k,c[1]*k,c[2]*k];
  const columnUv=(col:number,w:number,h:number)=>{
    // Crop the column around its centre so thin books keep the motif proportions.
    const x0=(EDGES[col]+7)/2172,x1=(EDGES[col+1]-7)/2172,want=w/h*ART_ASPECT,c=(x0+x1)/2,half=Math.min(x1-x0,want)/2;
    const u0=uFlip?c+half:c-half,u1=uFlip?c-half:c+half,v0=vFlip?.96:.04,v1=vFlip?.04:.96;
    return{u0,u1,v0,v1};
  };
  const spines=new Batch(),bodies=new Batch(),fittings=new Batch();
  const rnd=mulberry(2612);
  const range=(a:number,b:number)=>a+(b-a)*rnd();
  let books=0,leaning=0,stacks=0,bookends=0;

  units.forEach((unit,ui)=>unit.rows.forEach((base,row)=>unit.bays.forEach(([a0,a1],b)=>{
    if(unit.skip?.(row,b))return;
    const lookup=lookupFor(ui,row);
    // Local book frame → world: x along the shelf, y up, z outward from the shelf front.
    const toWorld=(x:number,y:number,z:number):Vec=>[0,1,2].map(i=>unit.a[i]*x+unit.u[i]*(base+y)+unit.n[i]*(unit.front+z)) as Vec;
    const dirWorld=(x:number,y:number,z:number):Vec=>[0,1,2].map(i=>unit.a[i]*x+unit.u[i]*y+unit.n[i]*z) as Vec;
    /** Standing (or leaning) hardcover. Pivot is the bottom-left corner; lean tips the top to -x. */
    const standing=(px:number,w:number,h:number,d:number,push:number,col:number,lean:number,shade:number)=>{
      const cs=Math.cos(lean),sn=Math.sin(lean);
      const P=(x:number,y:number,z:number)=>toWorld(px+x*cs-y*sn,x*sn+y*cs,z-push);
      const D=(x:number,y:number,z:number)=>dirWorld(x*cs-y*sn,x*sn+y*cs,z);
      const cloth=tint(CLOTH[col],shade),cover=Math.min(.0032,w*.14),inset=.0035,bulge=Math.min(.004,w*.1);
      // Rounded spine: five columns across the width.
      const {u0,u1,v0,v1}=columnUv(col,w,h),segs=5,rows:Vec[][]=[[],[]],normals:Vec[]=[],uvs:[number,number][][]=[[],[]],colors:Vec[][]=[[],[]];
      for(let i=0;i<=segs;i++){
        const t=i/segs,x=w*t,z=bulge*Math.sin(Math.PI*t),slope=bulge*Math.PI/w*Math.cos(Math.PI*t);
        rows[0].push(P(x,0,z));rows[1].push(P(x,h,z));
        const n=D(-slope,0,1),len=Math.hypot(...n);normals.push([n[0]/len,n[1]/len,n[2]/len]);
        const edge=.82+.18*Math.sin(Math.PI*t);
        uvs[0].push([u0+(u1-u0)*t,v0]);uvs[1].push([u0+(u1-u0)*t,v1]);
        colors[0].push(scale([1,1,1],shade*.84*edge));colors[1].push(scale([1,1,1],shade*edge));
      }
      spines.strip(rows,normals,uvs,colors,lookup,D(0,0,1));
      const zero:[number,number][]=[[0,0],[0,0],[0,0],[0,0]];
      // Cover boards seen between neighbours, darker towards the back of the shelf.
      for(const [x,nx] of [[0,-1],[w,1]] as const){
        bodies.face([P(x,0,0),P(x,h,0),P(x,h,-d),P(x,0,-d)],D(nx,0,0),zero,[scale(cloth,.62),scale(cloth,.7),scale(cloth,.42),scale(cloth,.36)],lookup);
      }
      // Head: two board edges, spine edge, then the recessed page block.
      const top=h,pageTop=h-inset;
      bodies.face([P(0,top,0),P(cover,top,0),P(cover,top,-d),P(0,top,-d)],D(0,1,0),zero,[scale(cloth,.9),scale(cloth,.9),scale(cloth,.55),scale(cloth,.55)],lookup);
      bodies.face([P(w-cover,top,0),P(w,top,0),P(w,top,-d),P(w-cover,top,-d)],D(0,1,0),zero,[scale(cloth,.9),scale(cloth,.9),scale(cloth,.55),scale(cloth,.55)],lookup);
      bodies.face([P(cover,top,0),P(w-cover,top,0),P(w-cover,top,-cover-.002),P(cover,top,-cover-.002)],D(0,1,0),zero,scale(cloth,.88),lookup);
      bodies.face([P(cover,pageTop,-cover-.002),P(w-cover,pageTop,-cover-.002),P(w-cover,pageTop,-d+.004),P(cover,pageTop,-d+.004)],D(0,1,0),zero,
        [pageTone(.92*shade),pageTone(.92*shade),pageTone(.5*shade),pageTone(.5*shade)],lookup);
      bodies.face([P(cover,pageTop,-cover-.002),P(cover,top,-cover-.002),P(cover,top,-d+.004),P(cover,pageTop,-d+.004)],D(1,0,0),zero,scale(cloth,.5),lookup);
      bodies.face([P(w-cover,pageTop,-cover-.002),P(w-cover,top,-cover-.002),P(w-cover,top,-d+.004),P(w-cover,pageTop,-d+.004)],D(-1,0,0),zero,scale(cloth,.5),lookup);
      bodies.face([P(cover,pageTop,-cover-.002),P(w-cover,pageTop,-cover-.002),P(w-cover,top,-cover-.002),P(cover,top,-cover-.002)],D(0,0,-1),zero,scale(cloth,.45),lookup);
      if(lean>0){
        // A leaning book shows its tail and fore-edge.
        bodies.face([P(0,0,0),P(w,0,0),P(w,0,-d),P(0,0,-d)],D(0,-1,0),zero,scale(cloth,.4),lookup);
      }
      books++;
    };
    /** Book lying flat with its spine facing out. */
    const lying=(px:number,y0:number,len:number,t:number,d:number,push:number,col:number,shade:number)=>{
      const P=(x:number,y:number,z:number)=>toWorld(px+x,y0+y,z-push);
      const cloth=tint(CLOTH[col],shade),cover=Math.min(.0032,t*.14),bulge=Math.min(.004,t*.1);
      const {u0,u1,v0,v1}=columnUv(col,t,len),segs=4,rows:Vec[][]=[[],[]],normals:Vec[]=[],uvs:[number,number][][]=[[],[]],colors:Vec[][]=[[],[]];
      for(let i=0;i<=segs;i++){
        const s=i/segs,y=t*s,z=bulge*Math.sin(Math.PI*s),slope=bulge*Math.PI/t*Math.cos(Math.PI*s);
        rows[0].push(P(0,y,z));rows[1].push(P(len,y,z));
        const n=dirWorld(0,-slope,1),l=Math.hypot(...n);normals.push([n[0]/l,n[1]/l,n[2]/l]);
        const edge=.82+.18*Math.sin(Math.PI*s);
        // Spine art runs along the book's length: bottom of the art at the left end.
        uvs[0].push([u0+(u1-u0)*s,v0]);uvs[1].push([u0+(u1-u0)*s,v1]);
        colors[0].push(scale([1,1,1],shade*edge*.9));colors[1].push(scale([1,1,1],shade*edge*.9));
      }
      spines.strip(rows,normals,uvs,colors,lookup,dirWorld(0,0,1));
      const zero:[number,number][]=[[0,0],[0,0],[0,0],[0,0]];
      bodies.face([P(0,t,0),P(len,t,0),P(len,t,-d),P(0,t,-d)],dirWorld(0,1,0),zero,[scale(cloth,.92),scale(cloth,.92),scale(cloth,.58),scale(cloth,.58)],lookup);
      for(const [x,nx] of [[0,-1],[len,1]] as const){
        bodies.face([P(x,0,0),P(x,cover,0),P(x,cover,-d),P(x,0,-d)],dirWorld(nx,0,0),zero,scale(cloth,.6),lookup);
        bodies.face([P(x,t-cover,0),P(x,t,0),P(x,t,-d),P(x,t-cover,-d)],dirWorld(nx,0,0),zero,scale(cloth,.66),lookup);
        const xi=x-nx*.003;
        bodies.face([P(xi,cover,-cover),P(xi,t-cover,-cover),P(xi,t-cover,-d+.003),P(xi,cover,-d+.003)],dirWorld(nx,0,0),zero,
          [pageTone(.8*shade),pageTone(.82*shade),pageTone(.5*shade),pageTone(.48*shade)],lookup);
      }
      books++;
    };
    const bookend=(px:number,side:-1|1)=>{
      const H=range(.13,.16),D=.11,T=.003,P=(x:number,y:number,z:number)=>toWorld(px+x,y,z-.012),iron:Vec=[.34,.33,.31];
      const zero:[number,number][]=[[0,0],[0,0],[0,0],[0,0]];
      fittings.face([P(0,0,0),P(T,0,0),P(T,H,0),P(0,H,0)],dirWorld(0,0,1),zero,iron,lookup);
      fittings.face([P(0,H,0),P(T,H,0),P(T,H,-D),P(0,H,-D)],dirWorld(0,1,0),zero,iron,lookup);
      fittings.face(side>0?[P(T,0,0),P(T,H,0),P(T,H,-D),P(T,0,-D)]:[P(0,0,0),P(0,H,0),P(0,H,-D),P(0,0,-D)],dirWorld(side,0,0),zero,scale(iron,.8),lookup);
      // Foot plate reaching under the books.
      const f=-side*.075;
      fittings.face([P(Math.min(0,f)+(side>0?0:T),.0015,0),P(Math.max(T,f+T),.0015,0),P(Math.max(T,f+T),.0015,-D),P(Math.min(0,f)+(side>0?0:T),.0015,-D)],dirWorld(0,1,0),zero,scale(iron,.7),lookup);
      bookends++;
    };

    const tallRow=row===0;
    let x=a0+range(.002,.008),end=a1;
    // Occasional lying stack at one end of the bay.
    const stackAt=rnd()<.2?(rnd()<.5?'start':'end'):undefined;
    const stack=(sx:number)=>{
      const count=2+Math.floor(rnd()*3);let y=0,maxLen=0;
      for(let i=0;i<count;i++){
        const len=range(.21,.29),t=range(.024,.05),d=range(.15,Math.min(.21,unit.maxDepth-.02));
        maxLen=Math.max(maxLen,len);
        lying(sx+range(-.006,.006)+(stackAt==='end'?-len:0),y,len,t,d,range(0,.01),Math.floor(rnd()*24),range(.9,1.02));y+=t+.0005;
      }
      stacks++;return maxLen;
    };
    if(stackAt==='start'){const len=stack(x);x+=len+range(.012,.02);}
    if(stackAt==='end'){const len=stack(end-.004);end-=len+range(.012,.02);}
    // Some bays end loosely: room for a leaning book or a bookend.
    const ending=stackAt==='end'?'full':rnd()<.3?'lean':rnd()<.2?'bookend':'full';
    const reserve=ending==='lean'?range(.075,.12):ending==='bookend'?range(.1,.15):0;
    let series=0,seriesCol=0,seriesH=0,seriesD=0,seriesW=0,lastCol=-1,prevH=0,prevRight=x;
    while(true){
      let col:number,w:number,h:number,d:number;
      if(series>0){col=seriesCol;w=seriesW+range(-.002,.002);h=seriesH;d=seriesD;series--;}
      else if(rnd()<.16){series=1+Math.floor(rnd()*3+rnd()*2);seriesCol=Math.floor(rnd()*24);seriesW=.024+.024*rnd();seriesH=tallRow?range(.29,.34):range(.24,.31);seriesD=range(.17,Math.min(.23,unit.maxDepth-.02));
        col=seriesCol;w=seriesW;h=seriesH;d=seriesD;}
      else{do col=Math.floor(rnd()*24);while(col===lastCol);w=.022+.038*rnd()**1.6;h=tallRow?range(.27,.345):rnd()<.15?range(.31,.34):range(.21,.31);d=range(.15,Math.min(.24,unit.maxDepth-.02));}
      if(x+w>end-reserve)break;
      const push=rnd()<.08?range(.015,.035):range(0,.008);
      standing(x,w,h,d,push,col,0,range(.86,1.04));
      lastCol=col;prevH=h;x+=w;prevRight=x;
      x+=rnd()<.03?range(.025,.05):range(.0008,.003);
    }
    const rest=end-prevRight;
    if(ending==='bookend'&&rest>.09){bookend(prevRight+.001,1);}
    else if(ending==='lean'&&rest>.03&&prevH>0){
      // Lean a shorter book against the last upright one: it rests on its bottom-left
      // edge and its top-left corner touches the neighbour's side.
      const w=.022+.025*rnd(),h=Math.min(prevH-.012,range(.21,.29)),col=Math.floor(rnd()*24);
      let lo=0,hi=.5;
      for(let i=0;i<24;i++){const m=(lo+hi)/2;(h*Math.sin(m)+w*Math.cos(m)<rest-.004?lo=m:hi=m);}
      const lean=lo;
      if(lean>.06&&h>.18){standing(prevRight+h*Math.sin(lean),w,h,range(.16,.2),range(0,.006),col,lean,range(.86,1));leaning++;}
    }
  })));
  const added=[spines.build('Library shelf book spines',scene,spine),bodies.build('Library shelf book bodies',scene,paper),fittings.build('Library shelf bookends',scene,pin)].filter(m=>m.getTotalVertices()>0);
  for(const mesh of added)mesh.metadata={...mesh.metadata,shelfBooks:{books,leaning,stacks,bookends}};
  return {added,removed};
}
