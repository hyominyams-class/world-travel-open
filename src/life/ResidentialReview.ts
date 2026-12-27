const cameras:Record<string,{place:string;position:number[];target:number[]}>={
 'centre.front':{place:'gangnam',position:[-158.61,2,-114.12],target:[-188,14,-134]},
 'centre.angle':{place:'gangnam',position:[-155.38,3,-120.17],target:[-187,15,-134]},
 'centre.wide':{place:'gangnam',position:[-152.36,3,-98.21],target:[-188,18,-134]},
 'haering.front':{place:'gangnam',position:[168.2,2,100.87],target:[192,22,124]},
 'haering.angle':{place:'gangnam',position:[206.35,3,93.28],target:[191,20,125]},
 'haering.wide':{place:'gangnam',position:[127,3,162],target:[191,29,125]},
 'east.front':{place:'gangnam',position:[158.69,2,-64.99],target:[172,32,-97]},
 'east.angle':{place:'gangnam',position:[139.75,3,-110.72],target:[172,30,-97]},
 'east.wide':{place:'gangnam',position:[152.95,3,-51.13],target:[172,42,-97]},
 'home.front':{place:'apartment',position:[-10,1.5,-9],target:[-10,3,-22]},
 'home.angle':{place:'apartment',position:[-1,1.5,-11],target:[-10,3,-22]},
 'home.wide':{place:'apartment',position:[-3,1.5,-2],target:[-10,3,-22]},
};
export function residentialReview(search:string,development:boolean,preview:boolean,place:string){
 if(!development||!preview)return undefined;const q=cameras[new URLSearchParams(search).get('residentialShot')??''];return q?.place===place?q:undefined;
}
