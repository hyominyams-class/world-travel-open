import {buildShadeTree,packShadeTree} from './shadeTriangleIndex';

/** `packed` (with spread, 1-0): reply with flat arrays and transfer them, so the main
 * thread does not deserialize one object per tree node for a large place. */
self.addEventListener('message',(event:MessageEvent<{id:number;positions:Float32Array;indices:Uint32Array;packed?:boolean}>)=>{
 const {id,positions,indices,packed}=event.data,tree=buildShadeTree(positions,indices);
 if(!packed){self.postMessage({id,tree});return;}
 const flat=packShadeTree(tree);
 self.postMessage({id,tree:flat},{transfer:[flat.nodes.buffer,flat.links.buffer,flat.faces.buffer]});
});
