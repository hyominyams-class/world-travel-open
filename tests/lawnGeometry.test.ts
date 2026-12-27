import { expect, it } from 'vitest';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { lawnBladeGeometry, lawnTiles } from '../src/life/lawnGeometry';

function blades(){
  const data=new VertexData();data.positions=[];data.indices=[];data.colors=[];
  for(let b=0;b<8;b++){
    const i=b*5;
    data.positions.push(b,0,0,b+.01,0,0,b,.04,0,b+.01,.04,0,b+.02,.06,0);
    data.indices.push(i,i+1,i+3,i,i+3,i+2,i+2,i+3,i+4);
    for(let v=0;v<5;v++)data.colors.push(.2,.4,.1,1);
  }
  return data;
}
it('preserves whole blade silhouettes and color while compacting redundant density',()=>{
  const data=lawnBladeGeometry(blades());
  expect(data.positions).toHaveLength(30);expect(data.indices).toHaveLength(18);expect(data.colors).toHaveLength(40);
  expect(Math.max(...Array.from(data.positions!).filter((_,i)=>i%3===1))).toBe(.06);
  expect(Math.max(...data.indices!)).toBe(9);
});
it('clips complete edge blades without leaving stray triangles',()=>{
  const data=lawnBladeGeometry(blades(),x=>x<4.01);
  expect(data.positions).toHaveLength(15);expect(data.indices).toHaveLength(9);
});
it('includes partial boundary tiles as well as the lawn interior',()=>{
  const tiles=lawnTiles([[0,0],[8,0],[8,8],[0,8]]);
  expect(tiles.some(t=>t.edge)).toBe(true);expect(tiles.some(t=>!t.edge)).toBe(true);
});
it('reduces distant bend segments while retaining every selected blade and its tip colour',()=>{
  const original=blades(),near=lawnBladeGeometry(original),far=lawnBladeGeometry(original,()=>true,'distant');
  expect(far.indices).toHaveLength(6);expect(near.indices).toHaveLength(18);
  expect(far.positions).toHaveLength(18);
  const tips=(data:VertexData)=>Array.from(data.positions!).filter((_,i)=>i%3===1&&data.positions![i]===.06);
  expect(tips(far)).toEqual(tips(near));expect(far.colors).toHaveLength(24);
  expect(far.indices!.every(i=>Number.isInteger(i)&&i>=0&&i<far.positions!.length/3)).toBe(true);
  const clipped=lawnBladeGeometry(original,x=>x<4.01,'distant');
  expect(clipped.indices).toHaveLength(3);
});
