import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each(['clear','overcast','night'])('%s environment has six faces, nine filtered LODs and finite irradiance',kind=>{
  const bytes=readFileSync(new URL(`../public/assets/environment/architecture/${kind}.env`,import.meta.url));
  expect(bytes.subarray(0,8).toString('hex')).toBe('86168796f6d69636');
  const end=bytes.indexOf(0,8),header=JSON.parse(bytes.subarray(8,end).toString('utf8'));
  expect(header.width).toBe(256);expect(header.specular.mipmaps).toHaveLength(6*9);
  for(const {position,length} of header.specular.mipmaps){
    expect(position).toBeGreaterThanOrEqual(0);expect(length).toBeGreaterThan(0);
    expect(end+1+position+length).toBeLessThanOrEqual(bytes.length);
  }
  for(const key of ['x','y','z','xx','yy','zz','xy','yz','zx']){
    expect(header.irradiance[key]).toHaveLength(3);
    expect(header.irradiance[key].every(Number.isFinite)).toBe(true);
  }
});
