// Authored world coordinates checked against the deployed SG Shophouses
// columns, SG stall arcade post / entablature, rail posts and planter meshes.
export const streetMounts=[
  ...[-48.5,-37.5,-26.5].map(z=>({z,face:-6.05,roof:3.36})),
  ...[-11,0,11,22].map(z=>({z,face:-5.73,roof:3.49})),
  ...[28.5,39.5,50.5].map(z=>({z,face:-6.05,roof:3.36})),
];
export const eaveMounts=[-8,-4,4,8,16].map(z=>({z,face:-5.875}));
export const waterfrontMounts=[
  ...[-43,-31,-19,-7,5,32,44].map(x=>({x,z:-.5,base:.8,rail:true,radius:.069})),
  ...[-44,-25,-4,18,40].map(x=>({x:x-1.92,z:28.27,base:.8,rail:false,radius:.149})),
];
export const plateLevels={column:[2.41,2.74],beam:[2.91,3.105]} as const;
export const lineHeight=(x:number)=>3.81+.031*x*x;
