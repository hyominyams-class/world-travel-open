/** Row-major vertex heights relative to floorY. Rows run north to south (+Z). */
export interface HeightField {originX:number;originZ:number;cellSize:number;columns:number;rows:number;heights:readonly number[]}
export function validHeightField(field:HeightField):boolean {
  return [field.originX,field.originZ,field.cellSize].every(Number.isFinite)&&field.cellSize>0&&Number.isInteger(field.columns)&&field.columns>=2&&Number.isInteger(field.rows)&&field.rows>=2&&field.heights.length===field.columns*field.rows&&field.heights.every(Number.isFinite);
}
/** Triangle interpolation matches a mesh split along each cell's NW–SE diagonal. */
export function heightAt(field:HeightField,x:number,z:number):number {
  const u=Math.max(0,Math.min(field.columns-1,(x-field.originX)/field.cellSize));
  const v=Math.max(0,Math.min(field.rows-1,(z-field.originZ)/field.cellSize));
  const col=Math.min(field.columns-2,Math.floor(u)),row=Math.min(field.rows-2,Math.floor(v));
  const a=field.heights[row*field.columns+col],b=field.heights[row*field.columns+col+1];
  const c=field.heights[(row+1)*field.columns+col],d=field.heights[(row+1)*field.columns+col+1],fx=u-col,fz=v-row;
  return fx>=fz?a+(b-a)*fx+(d-b)*fz:a+(d-c)*fx+(c-a)*fz;
}

/** Portable 16-bit height data for vertex shaders, including devices without float textures. */
export function encodeHeightField(field:HeightField){
 if(!validHeightField(field))throw new Error('Invalid height field');
 const minimum=Math.min(...field.heights),range=Math.max(.001,Math.max(...field.heights)-minimum),data=new Uint8Array(field.heights.length*4);
 field.heights.forEach((height,index)=>{const value=Math.round((height-minimum)/range*65535);data[index*4]=value>>8;data[index*4+1]=value&255;data[index*4+3]=255;});
 return {minimum,range,data};
}
