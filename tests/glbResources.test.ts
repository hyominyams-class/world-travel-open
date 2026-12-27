import {it,expect} from 'vitest';
import {glbResources} from '../tools/assets/glbResources';
function glb(value:unknown){
 const json=Buffer.from(JSON.stringify(value)),bytes=Buffer.alloc(20+json.length);
 bytes.writeUInt32LE(0x46546c67,0);bytes.writeUInt32LE(2,4);bytes.writeUInt32LE(bytes.length,8);bytes.writeUInt32LE(json.length,12);bytes.writeUInt32LE(0x4e4f534a,16);json.copy(bytes,20);return bytes;
}
it('resolves external images and buffers including relative and versioned URLs',()=>{
 const bytes=glb({images:[{uri:'../../shared/x.ktx2?v=2'},{uri:'../../shared/x.ktx2'},{uri:'data:image/png;base64,AA=='},{bufferView:2}],buffers:[{uri:'/assets/data/a.bin'}]});
 expect(glbResources(bytes,'assets/rwanda/models/map.glb')).toEqual(['assets/shared/x.ktx2','assets/data/a.bin']);
});
it('rejects malformed files and dependencies outside the public asset tree',()=>{
 expect(()=>glbResources(Buffer.alloc(0),'a.glb')).toThrow(/Invalid/);
 for(const uri of ['https://other.example/texture.png','../../../../secret.png','/%2e%2e/secret.png'])expect(()=>glbResources(glb({images:[{uri}]}),'assets/model/a.glb')).toThrow();
});
