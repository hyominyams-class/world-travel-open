import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {MeshoptDecoder} from 'meshoptimizer';
import {countryDefinitions,placeAssetUrl} from '../src/travel/countries';
import {entryPoses,hubSteps} from '../src/travel/story';
import {alignStallColliders,travelColliders} from '../src/travel/layout';
import {HOME_BED_APPROACH} from '../src/travel/homeBed';
import {raisedSurfaceHeight} from '../src/life/terrainSurfaces';
import {describe,expect,it} from 'vitest';
import {findRoute,groundHeight} from '../src/life/navigation';
import {resolveSavedPlayerPose,thirdPersonWorld,validPlayerPoint} from '../src/life/thirdPersonWorld';
import {rwandaSteps} from '../src/travel/rwanda/story';
import {russiaSteps} from '../src/travel/russia/story';
import rooms from '../src/travel/interiors.generated.json';

describe('Blender interior packs',()=>{
  for(const [place,detail] of Object.entries(rooms)){
    it(place+' is self contained and uses one vertex-painted primitive',async()=>{
      const buffer=readFileSync('public'+detail.url);
      expect(buffer.length).toBe(detail.bytes);
      // Match the deployed transport and the detail pass hard limit, while
      // recording which places exceed the 500 KB target separately.
      expect(gzipSync(buffer,{level:6}).length).toBeLessThanOrEqual(1_000_000);
      expect(detail.url).toContain(createHash('sha256').update(buffer).digest('hex').slice(0,12));
      const doc=JSON.parse(buffer.toString('utf8',20,20+buffer.readUInt32LE(12)));
      expect(doc.meshes).toHaveLength(1);
      expect(doc.meshes[0].primitives).toHaveLength(1);
      const primitive=doc.meshes[0].primitives[0];
      expect(primitive.attributes.COLOR_0).toBeDefined();
      expect(doc.accessors[primitive.indices].count).toBe(detail.triangles*3);
      expect(doc.images??[]).toHaveLength(0);
      expect(primitive.attributes.TEXCOORD_0).toBeDefined();
      const bin=buffer.subarray(28+buffer.readUInt32LE(12));
      await MeshoptDecoder.ready;
      for(const view of doc.bufferViews){
        const ext=view.extensions.EXT_meshopt_compression;
        const decoded=new Uint8Array(view.byteLength);
        MeshoptDecoder.decodeGltfBuffer(decoded,ext.count,ext.byteStride,
          bin.subarray(ext.byteOffset,ext.byteOffset+ext.byteLength),ext.mode);
        if(ext.mode==='INDICES'){
          const indices=ext.byteStride===4?new Uint32Array(decoded.buffer):new Uint16Array(decoded.buffer);
          expect(indices.every(i=>i<doc.accessors[primitive.attributes.POSITION].count)).toBe(true);
        }
      }
    });
  }
  it('follows the slope under the Kinigi deck and preserves the plaza stair convention',()=>{
    const deck={id:'deck',minX:-17.93,maxX:-6.07,minZ:4.01,maxZ:15.99,height:.19,relativeToTerrain:true};
    expect(raisedSurfaceHeight([deck],-12,8,4)).toBeCloseTo(4.19);
    expect(raisedSurfaceHeight([deck],-12,17,4)).toBe(4);
    expect(raisedSurfaceHeight([{...deck,relativeToTerrain:false}],-12,8,.11)).toBe(.19);
  });
  for(const place of Object.keys(rooms) as (keyof typeof rooms)[]){
    it(place+' keeps the playable route with all furniture enabled',()=>{
      const meta=JSON.parse(readFileSync('public'+placeAssetUrl(place),'utf8'));
      const world=thirdPersonWorld(place,meta);
      world.colliders.push(...travelColliders(place),...rooms[place].colliders.map(r=>({...r})));
      if(place==='sg_kampong')alignStallColliders(world.colliders);
      const initial=/^(rw|ru)_/.test(place)?meta.spawn:entryPoses[place]!.position;
      const targets=place==='apartment'?[{id:'bed',at:[HOME_BED_APPROACH.x,HOME_BED_APPROACH.z]}]:
        [...hubSteps,...Object.values(countryDefinitions).flatMap(c=>c.steps)].filter(s=>s.place===place);
      expect(targets.length).toBeGreaterThan(0);
      let from=initial;
      for(const step of targets){
        const [x,z]=step.at;
        const target=[x,groundHeight(world,z,x),z];
        expect(findRoute(world,from,target).length,step.id).toBeGreaterThan(0);
        from=target;
      }
    });
  }
  for(const place of ['rw_musanze','rw_kinigi','ru_tiksi_town'] as const){
    it(place+' retains all service, shelter, seating and exit approaches',()=>{
      const country=place.startsWith('rw_')?'rwanda':'russia';
      const meta=JSON.parse(readFileSync('public/assets/'+country+'/'+place.slice(3)+'.json','utf8'));
      const world=thirdPersonWorld(place,meta);
      world.colliders.push(...rooms[place].colliders);
      // Old saves can land exactly where a new bench or counter now stands.
      for(const {x,z} of rooms[place].colliders){
        const height=groundHeight(world,z,x);
        expect(validPlayerPoint(world,x,z)).toBe(false);
        const restored=resolveSavedPlayerPose(world,
          {position:[x,height+1.45,z],target:[x,height+1.45,z+1]},
          {position:meta.spawn,target:meta.lookAt});
        expect(validPlayerPoint(world,restored.position[0],restored.position[2])).toBe(true);
        expect(restored.target[2]-restored.position[2]).toBeCloseTo(1);
      }
      let from=meta.spawn;
      for(const step of [...rwandaSteps,...russiaSteps].filter(s=>s.place===place)){
        const [x,z]=step.at;
        const target=[x,groundHeight(world,z,x),z];
        expect(validPlayerPoint(world,x,z),step.id).toBe(true);
        if(Math.hypot(x-from[0],z-from[2])>.1)expect(findRoute(world,from,target).length,step.id).toBeGreaterThan(1);
        from=target;
      }
    });
  }
});
