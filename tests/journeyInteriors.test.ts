import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {thirdPersonWorld,validPlayerPoint,resolvePlayerSpawn} from '../src/life/thirdPersonWorld';
import {findRoute} from '../src/life/navigation';
import {interactionForMesh} from '../src/life/worldInteraction';

const meta=JSON.parse(readFileSync(new URL('../public/assets/life/library.json',import.meta.url),'utf8'));
describe('remodelled library gameplay contract',()=>{
  it('keeps the exit, reading alcove, selectable books and checkout reachable',()=>{
    const world=thirdPersonWorld('library',meta),entry=[.2,0,.65];
    for(const destination of [[0,0,-1.65],[-1.75,0,0],[.55,0,-.6],[0,0,2.0]]) {
      expect(validPlayerPoint(world,destination[0],destination[2])).toBe(true);
      expect(findRoute(world,entry,destination).length).toBeGreaterThan(1);
    }
    // Legacy poses may be inside a new chair; restoration must find a safe nearby position.
    const safe=resolvePlayerSpawn(world,[-1.18,0,-1.18],entry);
    expect(validPlayerPoint(world,safe[0],safe[2])).toBe(true);
  });
  it('retains the eight selectable book identities after GLB delivery optimization',()=>{
    const bytes=readFileSync(new URL('../public'+meta.glb,import.meta.url));
    const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    const names=(json.nodes as {name?:string}[]).map(node=>node.name??'');
    for(let i=0;i<8;i++)expect(names.some(name=>{
      const action=interactionForMesh(name,'library_select');
      return action?.type==='book'&&action.book===i;
    })).toBe(true);
    expect(names.some(name=>interactionForMesh(name,'library_checkout')?.type==='borrow')).toBe(true);
  });
});
