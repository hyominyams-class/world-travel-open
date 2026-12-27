import {DetailGeometry as Geometry,surface as s,type Point} from './detailGeometry';

const iron=0x475763;
const cream=0xf8e3be;

/** Local +Z faces the road. */
export function streetLight(g:Geometry,winter:boolean){
 const h=winter?5.3:6.2;
 g.box(0,.16,0,.43,.56,.43,s.basalt);
 g.rod([0,.28,0],[0,h,0],.105,s.steel,iron,.052,8);
 g.rod([0,h-.85,0],[0,h+.18,1.12],.032,s.steel,iron);
 g.rod([0,h,0],[0,h+.28,1.72],.054,s.steel,iron);
 g.box(0,h+.27,1.68,.41,.16,.85,s.steel,iron);
 g.box(0,h+.18,1.7,.34,.055,.71,s.snow,0xffe6a3);
 if(winter){
  g.box(0,h+.368,1.68,.42,.06,.86,s.snow);
  for(let j=0;j<3;j++)g.rod([0,.46+j*.22,0],[0,.57+j*.22,0],.11,s.red);
 }else{
  // A projecting solar panel with an inset grid.
  g.box(0,h+.16,-.5,.96,.09,1.44,s.steel);
  g.box(0,h+.212,-.5,.91,.02,1.39,s.night);
  for(let i=-2;i<=2;i++)g.box(0,h+.23,-.5+i*.23,.91,.012,.012,s.steel);
 }
}

export function shelter(g:Geometry,winter:boolean){
 const panel=winter?s.blue:s.green,roof=winter?s.rust:s.greenRoof;
 g.box(0,-.13,0,4.6,.65,2.12,s.basalt);
 for(const side of [-1,1]){
  g.box(side*2.04,1.38,-.79,.16,2.46,.17,s.steel,iron);
  g.box(side*2.04,1.16,0,.09,1.94,1.65,panel);
  g.box(side*2.04,2.19,0,.14,.11,1.85,s.steel,cream);
  g.rod([side*2.04,1.83,-.76],[side*2.04,2.62,.91],.049,s.steel,iron);
  for(const z of [-.57,.01])g.box(side*1.22,.39,z,.09,.45,.09,s.steel,iron);
 }
 g.box(0,1.36,-.84,4.09,2.4,.09,panel);
 for(let i=0;i<4;i++){
  const x=-1.46+.97*i;
  g.box(x,1.71,-.77,.94,1,.04,s.steel,cream);
  g.box(x,1.71,-.74,.84,.9,.025,winter?s.night:s.reflection);
 }
 for(let i=0;i<4;i++)g.box(0,.63,-.54+i*.16,3.37,.085,.14,s.wood);
 g.box(0,2.63,0,4.71,.14,2.46,roof);
 g.box(0,2.74,0,4.77,.09,2.51,winter?s.snow:roof);
 g.box(0,2.51,1.19,4.65,.22,.08,winter?s.red:s.ochre);
 g.box(0,2.5,.26,1.4,.07,.1,s.snow,cream);
}

export function farmStand(g:Geometry){
 g.box(0,.44,0,3.3,.98,1.36,s.wood);
 for(const x of [-1.57,1.57])for(const z of [-.58,.58])g.box(x,1.25,z,.105,2.67,.105,s.wood);
 for(let i=0;i<9;i++){
  const x=-2.025+i*.45,tile=i%2?s.green:s.snow;
  g.quad([x,2.33,1.12],[x+.45,2.33,1.12],[x+.45,2.83,-1],[x,2.83,-1],tile,cream);
  g.box(x+.225,2.21,1.12,.45,.25,.044,tile,cream);
 }
 for(const x of [-1.08,0,1.08]){
  g.box(x,1,0,.99,.17,1,s.boards);
  for(const z of [-.48,.48])g.box(x,1.157,z,1,.095,.05,s.wood);
  for(const dx of [-.48,.48])g.box(x+dx,1.12,0,.05,.25,1,s.wood);
  for(let j=0;j<12;j++){
   const a=x+(j%4-1.5)*.208,b=(Math.floor(j/4)-1)*.25;
   g.rod([a,1.08,b],[a,1.26+.04*Math.sin(j),b],.12,s.snow,x<0?0xd2934e:x>0?0x809934:0xe35629,.023,5);
  }
 }
}

// Broad arched leaf blades with raised midribs and a split outer edge.
export function grove(g:Geometry,size:number,seed:number){
 const h=size*.52;
 g.rod([0,-.16,0],[.08,h,0],.14,s.wood,0xb9bf70,.105);
 for(let j=0;j<11;j++){
  const theta=seed+j*2.39996,dx=Math.cos(theta),dz=Math.sin(theta);
  const leaf=(t:number,side:number):Point=>{
   const width=Math.sin(t*Math.PI)*size*.079*side;
   const span=t*size*(.28+.041*(j%5));
   return [.08+dx*span-dz*width,h+size*(.23*Math.sin(2.8*t)+(.21-.05*(j%7))*t)-Math.abs(width)*.42,dz*span+dx*width];
  };
  for(let k=0;k<4;k++)for(const sign of [-1,1]){
   const a=k/4,b=(k+1)/4;
   g.quad(leaf(a,0),leaf(b,0),leaf(b,sign),leaf(a,sign),s.snow,[0x64932f,0x417b36,0x7a9f38,0x3b7537][j%4],sign===1?.9:.65);
  }
 }
}

export function fieldFence(g:Geometry,length:number,winter:boolean){
 const n=Math.ceil(length/2);
 for(let i=0;i<=n;i++){
  const x=length*(i/n-.5);
  g.box(x,.46,0,.13,1.38,.13,s.wood);
  if(winter)g.box(x,1.17,0,.17,.09,.17,s.snow);
 }
 for(let i=0;i<(winter?5:2);i++)g.box(0,.29+i*(winter?.16:.52),.075,length,winter?.11:.145,.066,winter?s.boards:s.wood);
 if(winter)g.box(0,1,.08,length,.043,.1,s.snow);
}

export function marker(g:Geometry,high:boolean){
 const h=high?1.93:1.06;
 g.rod([0,-.14,0],[0,h,0],.06,high?s.red:s.wood);
 for(let j=0;j<2;j++)g.rod([0,h-.22-j*.34,0],[0,h-.075-j*.34,0],.066,s.snow,high?0xffffff:0xffc544);
 g.box(0,h,0,.14,.095,.14,s.steel);
}

export function instrument(g:Geometry,winter:boolean){
 // Louvered weather screen and mast with a three-cup anemometer.
 for(const x of [-.48,.48])for(const z of [-.36,.36])g.box(x,.77,z,.073,1.86,.073,s.steel);
 g.box(0,1.65,0,1.08,.78,.85,s.steel,iron);
 for(let i=0;i<8;i++)g.box(0,1.31+i*.095,0,1.18,.059,.94,s.snow);
 g.box(0,2.12,0,1.42,.14,1.16,s.snow);
 g.box(0,2.24,0,1.34,.075,1.12,winter?s.snow:s.steel);
 g.rod([0,2.22,0],[0,3.05,0],.029,s.steel,iron);
 for(let j=0;j<3;j++){
  const x=.36*Math.cos(j*2.094),z=.36*Math.sin(j*2.094);
  g.rod([0,2.97,0],[x,2.97,z],.019,s.steel,iron);
  g.rod([x,2.97,z],[x+z*.39,2.97,z-x*.39],.12,s.red,0xffffff,.047);
 }
}

export function relayTower(g:Geometry,height:number){
 const span=.76;
 for(let j=0;j<4;j++){
  const angle=j*Math.PI/2,dx=Math.cos(angle),dz=Math.sin(angle);
  const leg=(t:number,next=false):Point=>{
   const w=span*(1-.68*t);
   return [(next?-dz:dx)*w,t*height-.13,(next?dx:dz)*w];
  };
  for(let i=0;i<10;i++){
   const a=i/10,b=(i+1)/10,tile=i%4<2?s.red:s.snow;
   g.rod(leg(a),leg(b),.074,tile,0xffffff,.07,4);
   g.rod(leg(a),leg(a,true),.04,tile,0xffffff,.04,4);
   g.rod(leg(a,!!(i%2)),leg(b,!(i%2)),.036,tile,0xffffff,.036,4);
  }
 }
 g.box(0,height,0,1.6,.18,1.6,s.steel);
 for(let i=-1;i<=1;i++)g.rod([i*.54,height,0],[i*.54,height+1.6-Math.abs(i)*.48,0],.045,s.steel);
 g.box(0,height+1.63,0,.19,.18,.19,s.red);
}

export function windsock(g:Geometry){
 g.rod([0,-.2,0],[0,5.45,0],.073,s.steel,iron,.043);
 g.rod([0,5.26,0],[.48,5.26,0],.029,s.steel);
 const p=(j:number):Point=>[.48+j*.41,5.26-.015*j*j,.08*Math.sin(j)];
 for(let j=0;j<6;j++)g.rod(p(j),p(j+1),.31-j*.031,j%2?s.snow:s.red,0xffffff,.31-(j+1)*.031,12);
}
