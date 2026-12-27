import {newMapLoading} from '../../src/travel/newMapLoading.ts';
import { readdir, readFile, mkdir, copyFile, stat, writeFile } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve, dirname } from 'node:path';
import type { Plugin } from 'vite';
import { glbResources } from './glbResources.ts';
import { gravelTextureSha256,originalGravelTexture,sharedGravelTexture } from '../../src/travel/newMaps/gravelTexture.ts';
import type {SceneryIndexLodFamily} from '../../src/life/SceneryMeshLods.ts';
import type {AuthoredIrradianceBakeVariant} from '../../src/life/irradianceBakeAssets.ts';

const copyOnMac=promisify(execFile);
// The QA-only standalone Khufu study uses aliases of textures already served
// by the Giza fallback model. Keep the original study in public for authoring.
const khufuStudyAssets=new Set([
  'assets/egypt/landmarks/khufu-meshy-v1.glb',
  'assets/egypt/landmarks/textures/833c919d2857ce20-2048-lossless.webp',
  'assets/egypt/landmarks/textures/409a5ce1accfbb35-4096-q92.webp',
  'assets/egypt/landmarks/textures/821eb80a4849bf40-1024-lossless.webp',
]);

/** Keep the studio's live resources, but ship only referenced life-model versions. */
export function deploymentAssets(): Plugin {
  let root:string,outDir:string;
  return {
    name:'deployment-assets',apply:'build',
    configResolved(config){root=config.root;outDir=resolve(root,config.build.outDir);},
    async closeBundle(){
      const publicDir=resolve(root,'public');
      const walk=async(dir:string):Promise<string[]>=>{
        const result:string[]=[];
        for(const entry of await readdir(resolve(publicDir,dir),{withFileTypes:true})){
          const path=dir?`${dir}/${entry.name}`:entry.name;
          if(entry.isDirectory())result.push(...await walk(path));else result.push(path);
        }
        return result;
      };
      const files=await walk('');
      const known=new Set(files),required=new Set<string>();
      const visit=(value:unknown):void=>{
        if(typeof value==='string'&&value.startsWith('/assets/')){
          const path=value.slice(1);
          if(!known.has(path))throw Error(`Missing deployment asset: ${path}`);
          required.add(path);
        }else if(Array.isArray(value))value.forEach(visit);
        else if(value&&typeof value==='object')Object.values(value).forEach(visit);
      };
      visit(newMapLoading);
      visit(JSON.parse(await readFile(resolve(root,'src/travel/interiors.generated.json'),'utf8')));
      for(const name of ['travelLite','travelRooms']){
        visit(JSON.parse(await readFile(resolve(root,'src/life',name+'.generated.json'),'utf8')));
      }
      for(const place of ['apartment','cityhall','library','convenience','myeongdong','cafe','namsan','observatory','gangnam','sg_marina','sg_kampong','sg_rainforest']){
        const path=place.startsWith('sg_')?`assets/singapore/${place.slice(3)}.json`:`assets/life/${place}.json`;required.add(path);
        const metadata=JSON.parse(await readFile(resolve(publicDir,path),'utf8')) as {sceneryIndexLods?:Record<string,SceneryIndexLodFamily>;
          ktx2?:{originalPackedPath:string};
          frontageBake?:{texture:string;variants?:AuthoredIrradianceBakeVariant}};
        visit(metadata);
        const original=metadata.ktx2?.originalPackedPath;
        if(place.startsWith('sg_')&&original?.startsWith('public/assets/singapore/'))visit(original.slice('public'.length));
        const bake=metadata.frontageBake?.variants;
        if(bake){
          for(const [url,expected] of [[metadata.frontageBake!.texture,bake.sourceSha256],[bake.ktx2,bake.ktx2Sha256],[bake.webp,bake.webpSha256]]){
            if(createHash('sha256').update(await readFile(resolve(publicDir,url.slice(1)))).digest('hex')!==expected){
              throw Error(`Stale frontage bake texture: ${url}`);
            }
          }
        }
        for(const family of Object.values(metadata.sceneryIndexLods??{})){
          for(const [url,expected] of [[family.sourceUrl,family.sha256],[family.indexBuffer.url,family.indexBuffer.sha256]]){
            if(createHash('sha256').update(await readFile(resolve(publicDir,url.slice(1)))).digest('hex')!==expected){
              throw Error(`Stale scenery index LOD asset: ${url}`);
            }
          }
        }
      }
      for(const [place,key,originalKey] of [['observatory','cityForestLod','cityGlb'],['observatory','cityForestIndexLod','cityGlb'],['gangnam','farArchitecture','glb'],['cafe','roomLod','glb'],['cafe','roomIndexLod','glb'],
        ['apartment','restExteriorLod','glb'],['cityhall','windowLod','glb'],['cityhall','windowIndexLod','glb']]){
        const metadata=JSON.parse(await readFile(resolve(publicDir,`assets/life/${place}.json`),'utf8'));
        const variant=metadata[key];if(!variant)continue;
        if(variant.sourceUrl!==metadata[originalKey])throw Error(`Stale ${place} geometry source path`);
        const geometry=variant.indexBuffer??variant;
        for(const [url,expected] of [[variant.sourceUrl,variant.sourceSha256],[geometry.url,geometry.sha256]]){
          if(createHash('sha256').update(await readFile(resolve(publicDir,url.slice(1)))).digest('hex')!==expected){
            throw Error(`Stale geometry variant: ${url}`);
          }
        }
      }
      const egyptTreeTextures=JSON.parse(await readFile(resolve(root,'src/travel/egypt/treeTextures.generated.json'),'utf8')) as
        Record<string,{url:string;sha256:string;sourceSha256:string;textureUrl:string;textureSha256:string;originalTextureUrl:string;originalTextureSha256:string}>;
      for(const [source,variant] of Object.entries(egyptTreeTextures)){
        for(const [url,hash] of [[source,variant.sourceSha256],[variant.url,variant.sha256],[variant.textureUrl,variant.textureSha256],
          [variant.originalTextureUrl,variant.originalTextureSha256]]){
          visit(url);
          if(createHash('sha256').update(await readFile(resolve(publicDir,url.slice(1)))).digest('hex')!==hash)throw Error(`Stale Egypt tree asset: ${url}`);
        }
      }
      const readAssetManifest=async(path:string)=>{
        required.add(path);
        visit(JSON.parse(await readFile(resolve(publicDir,path),'utf8')));
      };
      for(const url of [originalGravelTexture,sharedGravelTexture]){
        visit(url);
        const bytes=await readFile(resolve(publicDir,url.slice(1)));
        if(createHash('sha256').update(bytes).digest('hex')!==gravelTextureSha256)throw Error(`Stale shared gravel texture: ${url}`);
      }
      await readAssetManifest('assets/singapore/models/manifest.json');
      const serviceActorsPath='assets/travel/characters.json';
      const serviceActors=JSON.parse(await readFile(resolve(publicDir,serviceActorsPath),'utf8')) as
        Record<string,{highSkin?:{webp:string;sha256:string}}|null>;
      required.add(serviceActorsPath);
      visit(serviceActors);
      for(const actor of Object.values(serviceActors)){
        const skin=actor?.highSkin;
        if(!skin)continue;
        const hash=createHash('sha256').update(await readFile(resolve(publicDir,skin.webp.slice(1)))).digest('hex');
        if(hash!==skin.sha256||skin.webp!==`/assets/travel/characters/skin-${hash}.webp`){
          throw Error(`Stale service actor skin: ${skin.webp}`);
        }
      }
      for(const [manifest,sourceKey] of [['gangnamBakes.generated.json','pngSha256'],['foliageAtlases.generated.json','sourceSha256']]){
        const variants=JSON.parse(await readFile(resolve(root,'src/life',manifest),'utf8')) as Record<string,Record<string,string>>;
        for(const [source,variant] of Object.entries(variants)){
          const files=[[source,variant[sourceKey]],[variant.webp,variant.webpSha256],[variant.ktx2,variant.ktx2Sha256]];
          for(const [url,expected] of files){
            if(!url)continue;
            visit(url);
            const hash=createHash('sha256').update(await readFile(resolve(publicDir,url.slice(1)))).digest('hex');
            if(hash!==expected)throw Error(`Stale texture variant: ${url}`);
          }
        }
      }
      for(const place of ['giza','siwa','cairo'])await readAssetManifest(`assets/egypt/${place}.json`);
      const giza=JSON.parse(await readFile(resolve(publicDir,'assets/egypt/giza.json'),'utf8'));
      for(const asset of giza.gizaPropAssets??[]){
        const lod=asset.textureLod;if(!lod)continue;
        if(lod.models.length!==asset.urls.length)throw Error(`Incomplete Giza prop texture LOD: ${asset.kind}`);
        const references=[[lod.textureUrl,lod.textureSha256],[lod.originalUrl,lod.originalSha256],
          ...lod.models.flatMap((entry:{url:string;sha256:string;sourceSha256:string},i:number)=>[[asset.urls[i],entry.sourceSha256],[entry.url,entry.sha256]])];
        for(const [url,expected] of references){
          if(createHash('sha256').update(await readFile(resolve(publicDir,url.slice(1)))).digest('hex')!==expected){
            throw Error(`Stale Giza prop texture LOD asset: ${url}`);
          }
        }
      }
      const cairo=JSON.parse(await readFile(resolve(publicDir,'assets/egypt/cairo.json'),'utf8'));
      if(cairo.exactTopology){
        const variant=cairo.exactTopology;
        if(variant.sourceUrl!==cairo.glb)throw Error('Stale Cairo topology source path');
        for(const [url,hash] of [[variant.sourceUrl,variant.sourceSha256],[variant.url,variant.sha256]]){
          visit(url);
          if(createHash('sha256').update(await readFile(resolve(publicDir,url.slice(1)))).digest('hex')!==hash){
            throw Error(`Stale Cairo topology asset: ${url}`);
          }
        }
      }
      const khufu=JSON.parse(await readFile(resolve(publicDir,'assets/egypt/giza.json'),'utf8')).khufuTextureLod;
      if(khufu){
        const checks=[[khufu.sourceUrl,khufu.sourceSha256],[khufu.textureUrl,khufu.textureSha256],
          [khufu.fullUrl,khufu.fullSha256],[khufu.originalUrl,khufu.originalSha256]];
        if(khufu.strategy!=='image-alias')checks.push([khufu.url,khufu.sha256]);
        for(const [url,hash] of checks){
          visit(url);
          if(createHash('sha256').update(await readFile(resolve(publicDir,url.slice(1)))).digest('hex')!==hash)throw Error(`Stale Khufu texture asset: ${url}`);
        }
      }
      for(const [country,places] of [
        ['rwanda',['kigali','musanze','kinigi']],
        ['russia',['tiksi_town','tiksi_station','tiksi_tundra']],
      ] as const){
        for(const place of places){
          const placeManifest=`assets/${country}/${place}.json`;
          await readAssetManifest(placeManifest);
          const metadata=JSON.parse(await readFile(resolve(publicDir,placeManifest),'utf8'));
          const gravel=metadata.gravelWebp;
          if(gravel){
            if(gravel.sourceUrl!==metadata.glb)throw Error(`Stale gravel source GLB: ${place}`);
            const references=[[gravel.sourceUrl,gravel.sourceSha256],[gravel.textureUrl,gravel.textureSha256]];
            if(gravel.strategy!=='image-alias')references.push([gravel.url,gravel.sha256]);
            for(const [url,expected] of references){
              const actual=createHash('sha256').update(await readFile(resolve(publicDir,url.slice(1)))).digest('hex');
              if(actual!==expected)throw Error(`Stale gravel asset: ${url}`);
            }
          }
          const regional=metadata.regionalBaseColorWebp;
          if(regional){
            if(regional.sourceUrl!==metadata.glb||!/^[a-f0-9]{64}$/.test(regional.sourceSha256))throw Error(`Invalid regional WebP GLB: ${place}`);
            const references=[[regional.sourceUrl,regional.sourceSha256]];
            for(const {sourceSha256,textureUrl} of regional.slots){
              const textureHash=typeof textureUrl==='string'?textureUrl.match(/^\/assets\/map-render-v1\/([a-f0-9]{64})\.webp$/)?.[1]:undefined;
              if(!textureHash||!/^[a-f0-9]{64}$/.test(sourceSha256))throw Error(`Invalid regional WebP slot: ${place}`);
              references.push([`/assets/map-render-v1/${sourceSha256}.png`,sourceSha256],[textureUrl,textureHash]);
            }
            for(const [url,expected] of references){
              visit(url);
              if(createHash('sha256').update(await readFile(resolve(publicDir,url.slice(1)))).digest('hex')!==expected)throw Error(`Stale regional WebP asset: ${url}`);
            }
          }
          required.add(`assets/travel/new-map-loading-v1/${place}.jpg`);
        }
        for(const name of ['models/manifest.json','clothing/manifest.json']){
          await readAssetManifest(`assets/${country}/${name}`);
        }
        for(const variant of ['720.mp4','540.mp4','poster.jpg']){
          required.add(`assets/travel/${country}-arrival-${variant}`);
        }
      }
      await readAssetManifest('assets/characters/new-map-residents-v1/manifest.json');
      required.add('assets/life/library-exterior-v1/library-exterior.glb');
      // Travel library garden walls (WindowScenery) use a 640px copy of the new-map brick;
      // the full-size file stays for pages still open on an earlier build.
      for(const name of ['warm-brick-640.jpg','warm-brick.png'])required.add(`assets/new-map-nature-v1/${name}`);
      for(const name of ['routes.json','walker.glb','bus.glb'])required.add(`assets/life/gangnam-street-v4/${name}`);
      required.add('assets/life/gangnam-facade-v5/upper-signs.glb');
      for(const name of ['audi.glb','coupe.glb','jeep.glb','manifest.json'])required.add(`assets/life/traffic-meshy-v1/${name}`);
      const lodManifests=await Promise.all(['scenery','traffic'].map(async kind=>JSON.parse(await readFile(resolve(root,`src/life/${kind}Lods.generated.json`),'utf8')) as {families:Record<string,{sourceUrl:string;sha256:string;levels:{url:string;sha256:string}[]}>}));
      const decoderRoot='assets/decoders/ktx2-9.25.0';
      const decoder=JSON.parse(await readFile(resolve(publicDir,decoderRoot,'manifest.json'),'utf8')) as {files:{file:string;sha256:string}[]};
      for(const file of decoder.files){
        const asset=`${decoderRoot}/${file.file}`;required.add(asset);
        if(createHash('sha256').update(await readFile(resolve(publicDir,asset))).digest('hex')!==file.sha256)throw Error(`Decoder hash mismatch: ${asset}`);
      }
      lodManifests.forEach(visit);
      for(const family of lodManifests.flatMap(manifest=>Object.values(manifest.families)))for(const asset of [{url:family.sourceUrl,sha256:family.sha256},...family.levels]){
        const hash=createHash('sha256').update(await readFile(resolve(publicDir,asset.url.slice(1)))).digest('hex');
        if(hash!==asset.sha256)throw Error(`Stale scenery LOD manifest: ${asset.url}`);
      }
      for(const manifest of ['playerAvatarRender.generated.json','playerAvatarFirstPersonRender.generated.json']){
        const avatar=JSON.parse(await readFile(resolve(root,'src/life',manifest),'utf8')) as {glb:string;contentSha256:string;sharedTextures:string[];ktx2:{originalPackedPath:string;sourceSha256:string}};
        visit(avatar);
        for(const [file,expected]of [[resolve(publicDir,avatar.glb.slice(1)),avatar.contentSha256],[resolve(root,avatar.ktx2.originalPackedPath),avatar.ktx2.sourceSha256]]){
          if(createHash('sha256').update(await readFile(file)).digest('hex')!==expected)throw Error('Stale avatar texture variant: '+file);
        }
      }
      // Externalized images and geometry buffers are dependencies even when a
      // place manifest does not separately list them. Set iteration visits additions.
      for(const asset of required)if(asset.endsWith('.glb')){
        for(const dependency of glbResources(await readFile(resolve(publicDir,asset)),asset)){
          if(!known.has(dependency))throw Error(`Missing GLB dependency: ${asset} -> ${dependency}`);
          required.add(dependency);
        }
      }
      const compact=/^assets\/travel-(?:lite|rooms)\//;
      for(const path of required)if(compact.test(path)){
        const hash=createHash('sha256').update(await readFile(resolve(publicDir,path))).digest('hex');
        if(!path.endsWith('/'+hash+'.'+path.split('.').pop()))throw Error('Stale compact travel asset: '+path);
      }
      const selected=files.filter(path=>{
        if(compact.test(path))return required.has(path);
        if(khufuStudyAssets.has(path)&&!required.has(path))return false;
        if(path.endsWith('.md'))return true;
        if(/^assets\/(travel|egypt)\/clothing\/man-/.test(path))return false;
        if(path.startsWith('assets/travel/interiors/'))return required.has(path);
        if(path.startsWith('assets/life/'))return required.has(path);
        if(/^assets\/singapore\/[^/]+\.glb$/.test(path))return required.has(path);
        if(path.startsWith('assets/map-render-v1/'))return required.has(path);
        if(path.startsWith('assets/characters/'))return required.has(path)||path.startsWith('assets/characters/climate-crowd-v1/')||/^assets\/characters\/seoul24\/[MF](0[1-9]|1[0-2])\.glb$/.test(path)||/^assets\/characters\/egypt-cast\/EG[MF][12]\.glb$/.test(path)||/^assets\/characters\/(player-cardigan-hair-v2|meshy-man-casual-walk)\.glb$/.test(path);
        if(/^assets\/(rwanda|russia)\//.test(path))return required.has(path);
        if(path.startsWith('assets/new-map-nature-v1/'))return /\/(rwanda-foliage|tundra-foliage|gravel-road)\.png$/.test(path)||required.has(path);
        if(path.startsWith('assets/first-person/'))return false;
        if(path.startsWith('assets/scenery-kit-v1/previews/'))return false;
        return true;
      });
      for(const path of required)if(!known.has(path))throw Error(`Missing deployment asset: ${path}`);
      let bytes=0,total=0;
      for(const path of files)total+=(await stat(resolve(publicDir,path))).size;
      // Clone when supported and keep build assets independent of authoring edits.
      // macOS cp invokes clonefile even when Node's FICLONE is unavailable.
      for(const path of selected){
        const source=resolve(publicDir,path),dest=resolve(outDir,path);
        await mkdir(dirname(dest),{recursive:true});
        if(process.platform==='darwin')await copyOnMac('/bin/cp',['-c',source,dest]);
        else await copyFile(source,dest,fsConstants.COPYFILE_FICLONE);
        bytes+=(await stat(dest)).size;
      }
      await writeFile(resolve(outDir,'asset-manifest.json'),JSON.stringify({bytes,excludedBytes:total-bytes,files:selected},null,2));
      console.log(`Public assets: ${(bytes/1e6).toFixed(1)} MB; excluded ${((total-bytes)/1e6).toFixed(1)} MB of unused versions/previews.`);
    },
  };
}
