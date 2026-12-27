import {useState} from 'react';
import {useLocale,type MessageKey} from '../../i18n';

const months=[-29.5,-30.2,-25.6,-17.1,-5.7,4.2,8.6,8.5,2.1,-10,-22.2,-28.1];
const repeated=(n:number,draw:(index:number)=>React.ReactNode)=>Array.from({length:n},(_,i)=><g key={i}>{draw(i)}</g>);
const ink='#244746',sun='#f7ab50',water='#227f98',light='#faf2d7',green='#51794a',clay='#ae5538';
function Landscape({kind}:{kind:string}){
 switch(kind){
 case 'ondol':return <>
  <path d="M0 162H47V108H283V162H360V200H0" fill="#ac835f"/>
  <path d="M52 106H275V52H52Z" fill={light}/><path d="M32 54Q93 54 119 25H211Q238 54 294 54Z" fill={ink}/>
  <path d="M20 135H290V65" fill="none" stroke="#592e22" strokeWidth="27"/><path d="M53 108H275" stroke={clay} strokeWidth="9"/>
  <path d="M25 151Q-2 143 26 93Q26 118 38 112Q61 146 25 151M54 132H266V126L280 136L266 146V140H54" fill={sun}/>
  <path d="M293 54q-12-9 1-18t0-18M305 58q-12-9 1-18" stroke="#81928b" strokeWidth="4" fill="none"/>
  {repeated(4,i=><path transform={`translate(${90+45*i} 97)`} d="M0 0Q-6-6 0-12T0-24" fill="none" stroke={clay} strokeWidth="4"/>)}
 </>;
 case 'ridges':return <>
  <circle cx="63" cy="44" r="23" fill={sun}/><path d="M0 140L104 60 158 97 266 41 360 104V200H0" fill="#6e9380"/>
  <path d="M0 110Q90 72 150 120T360 80V200H0" fill="#496d57"/>
  <path d="M-5 117Q90 77 150 128T370 81" stroke="#e3c592" strokeWidth="20" fill="none" strokeDasharray="11 1"/>
  <path d="M51 98L61 60H106L116 98Z" fill={ink}/>
  {repeated(3,i=><rect x={61+16*i} y="49" width="12" height="14" fill={clay}/>)}
  <path d="M82 44Q70 26 95 21L110 7" stroke="#81928b" strokeWidth="7" fill="none"/>
 </>;
 case 'hangang':return <>
  <path d="M0 50L46 17 97 54 143 30 192 71 245 29 321 68 360 47V200H0" fill="#9db695"/>
  {repeated(16,i=><rect x={i*24} y={48+15*Math.sin(i*4)} width="16" height="52" fill={i%2?ink:'#67897b'}/>)}
  <path d="M-10 68C95 162 250 57 370 117V170C275 121 101 217 -10 121Z" fill={water}/>
  <path d="M0 94Q85 151 180 123T360 146" fill="none" stroke="#89c9cf" strokeWidth="3" strokeDasharray="19 8"/>
  <path d="M130 72L174 174M267 84L235 171" stroke={ink} strokeWidth="17"/><path d="M130 72L174 174M267 84L235 171" stroke={light} strokeWidth="9"/>
 </>;
 case 'barrage':return <>
  <path fill="#44a7a1" d="M0 59H360V200H0z"/><path fill={water} d="M0 116H360V200H0z"/>
  {repeated(6,i=><path key={i} d={`M${10+60*i} 166q12-8 24 0t24 0`} stroke="#b4dfdb" fill="none" strokeWidth="4"/>)}
  <path d="M0 59H360V72H0Z" fill={green}/><path d="M0 106H360V120H0Z" fill={ink}/>
  {repeated(9,i=><rect x={16+i*40} y="99" width="10" height="33" fill="#f1ce93"/>)}
  <path d="M0 89H88V135H0M360 89H300V135H360" fill="#b1c58c"/>
  <path d="M156 61V9H176V61M185 61V22H207V61M217 61V36H237V61" fill="#617a70"/>
 </>;
 case 'water':return <>
  <rect width="360" height="200" fill="#edce91"/>
  {repeated(4,i=><g transform={`translate(${14+(i%2)*194} ${11+Math.floor(i/2)*99})`}>
   <rect width="137" height="78" rx="5" fill="#a76b40"/>
   {repeated(5,j=><path d={`M9 ${11+j*14}h119`} stroke="#90ac5c" strokeWidth="8" strokeDasharray="10 3"/>)}
  </g>)}
  <path d="M180 0V200M71 55V99H275V154M72 99V155M275 99V50" stroke={water} strokeWidth="10" fill="none"/>
  <path d="M169 21L180 34 191 21M111 89L100 99 111 109M249 89L260 99 249 109" stroke={light} strokeWidth="4" fill="none"/>
 </>;
 case 'nile':return <>
  <rect width="360" height="200" fill="#ebc889"/><path d="M91 28L193 104 289 28Z" fill="#7da361"/>
  <path d="M165 219Q219 179 183 152T194 91" stroke={green} strokeWidth="39" fill="none"/>
  <path d="M165 219Q219 179 183 152T194 91L129 17M194 91L255 17M194 91L185 17" stroke={water} strokeWidth="9" fill="none"/>
  <path d="M0 0H360V29Q280 39 190 25T0 42Z" fill={water}/><circle cx="206" cy="98" r="7" fill={clay} stroke={light} strokeWidth="3"/>
 </>;
 case 'roof':return <>
  <path d="M0 127Q90 62 180 123T360 82V200H0" fill="#84a36d"/>
  {repeated(2,i=><g transform={`translate(${13+i*175} 30)`}>
   <path d="M14 128V94A61 61 0 0 1 136 94V128Z" fill={i?ink:'#6c442e'}/>
   <path d="M1 110Q19 0 75 0Q131 0 149 110Z" fill={i?'#5f95a0':'#cc8f45'}/>
   {repeated(9,j=><path d={`M75 0Q${28+12*j} 22 ${6+17*j} 109`} fill="none" stroke={i?'#c9e5df':'#ffda8e'} strokeWidth="2"/>)}
   <rect x="61" y="93" width="28" height="35" fill={i?'#234655':'#4a3025'}/>
  </g>)}
 </>;
 case 'pattern':return <>
  <rect width="360" height="200" fill="#f5e4c0"/>
  {repeated(6,i=><g transform={`translate(${i*64-8} 0)`}>
   {repeated(3,j=><path transform={`translate(0 ${j*66})`} d="M32 0L64 33 32 66 0 33Z M32 14L14 33 32 52 50 33Z" fillRule="evenodd" fill={(j+i)%2?clay:ink}/>)}
  </g>)}
 </>;
 case 'basket':return <>
  <ellipse cx="180" cy="170" rx="113" ry="13" fill="#adc2ac"/>
  {repeated(23,i=>{const width=i<10?8+i*10:107-(i-10)*3;return <path d={`M${180-width} ${15+i*6.5}q${width} ${width*.26} ${2*width} 0`} fill="none" stroke={i===3||i===9||i===11||i===20?ink:i%2?'#ad692b':'#db9d50'} strokeWidth="8" strokeDasharray={i>12&&i<19?'10 3':undefined}/>})}
 </>;
 case 'stilts':return <>
  <rect y="164" width="360" height="36" fill="#8f7150"/>
  <path d="M78 180V99M180 180V99M282 180V99" stroke={ink} strokeWidth="12"/>
  <path d="M55 108V43H305V108Z" fill={clay}/><path d="M37 49L102 15H258L322 49Z" fill={ink}/>
  {repeated(5,i=><rect x={78+44*i} y="64" width="26" height="24" fill="#ffdf8b"/>)}
  <path d="M24 129H137L125 119M117 151H258L247 141M220 129H337L325 119" stroke={water} strokeWidth="5" fill="none"/>
 </>;
 case 'ground':return <>
  <path d="M0 41H360V200H0Z" fill="#8bb4c5"/><path d="M0 24H360V81Q310 98 250 81T90 89L0 85Z" fill="#a97747"/>
  <path d="M0 26Q80 11 186 30T360 22V48Q223 66 140 44T0 46Z" fill={green}/>
  {repeated(17,i=><path d={`M${i*23} 36l-5-19m5 19 6-17`} stroke={green} strokeWidth="4"/>)}
  {repeated(9,i=><path d={`M${i*41} ${125+25*(i%2)}l19-15 12 30-18 19Z`} fill="#cee3e8"/>)}
 </>;
 default:return null;
 }
}

export function Diagram({kind}:{kind:string}){
 const {t,locale}=useLocale(),[month,setMonth]=useState(6);
 const label=t(('travel.culture.diagram.'+kind) as MessageKey);
 const climate=kind==='season';
 const monthName=(i:number)=>new Intl.DateTimeFormat(locale,{month:'short',timeZone:'Asia/Yakutsk'}).format(Date.UTC(2024,i,15));
 return <figure className="atlas-diagram">
  <svg viewBox="0 0 360 200" role="img" aria-label={label}>
   <rect width="360" height="200" fill="#d9e8dd"/>
   {climate?<><path d="M8 58H352" stroke={ink} strokeWidth="2"/>
    {months.map((v,i)=><rect key={i} x={16+i*28} width="20" y={58-Math.max(0,v)*4} height={Math.abs(v)*4} fill={i===month?clay:water}/>)}
   </>:<Landscape kind={kind}/>}
  </svg>
  <figcaption>{label}</figcaption>
  {climate&&<><output>{monthName(month)} · {new Intl.NumberFormat(locale).format(months[month])} °C</output>
   <input aria-label={label} aria-valuetext={monthName(month)+' '+new Intl.NumberFormat(locale).format(months[month])+' °C'} type="range" min={0} max={11} value={month} onChange={e=>setMonth(Number(e.target.value))}/>
   <a href="https://www.data.jma.go.jp/tcc/tcc/products/climate/normal/parts/NrmMonth_e.php?stn=21824" target="_blank" rel="noreferrer">JMA</a></>}
 </figure>;
}
