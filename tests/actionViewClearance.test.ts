import {it,expect} from 'vitest';
import {blocksClothingView} from '../src/life/actionViewClearance';
it('keeps both a near actor and foreground passerby out of a clothing shot',()=>{
 const actor={x:0,z:0},camera={x:1.25,z:-2.2};
 expect(blocksClothingView({x:0,z:-.8},camera,actor)).toBe(true);
 expect(blocksClothingView({x:1,z:-1.9},camera,actor)).toBe(true);
 expect(blocksClothingView({x:-3,z:-1},camera,actor)).toBe(false);
 expect(blocksClothingView({x:0,z:3},camera,actor)).toBe(false);
 expect(blocksClothingView({x:4,z:-5},camera,actor)).toBe(false);
});
