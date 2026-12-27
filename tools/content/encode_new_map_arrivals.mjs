import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';

const artDir='output/new-map-arrivals';
const travelDir='public/assets/travel';
const loadingDir=travelDir+'/new-map-loading-v1';
const locations={
  rwanda:['kigali','musanze','kinigi'],
  russia:['tiksi_town','tiksi_station','tiksi_tundra'],
};
const rows=[];
await mkdir(loadingDir,{recursive:true});

function ffmpeg(...args){
  const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{stdio:'inherit'});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error('FFmpeg exited with '+result.status);
}

async function record(country,kind,path,sources){
  const bytes=await readFile(path);
  rows.push({country,kind,path,sources,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}

for(const [country,places] of Object.entries(locations)){
  const frames=places.map(place=>artDir+'/'+place+'.png');
  const sources=places.map(place=>'assets-src/blender/'+country+'/'+place+'-scenery-v2.blend');
  for(const [i,place] of places.entries()){
    const loading=loadingDir+'/'+place+'.jpg';
    ffmpeg('-i',frames[i],'-vf','scale=1280:-2','-frames:v','1','-q:v','3',loading);
    await record(country,'loading',loading,[sources[i]]);
  }
  const poster=travelDir+'/'+country+'-arrival-poster.jpg';
  ffmpeg('-i',frames[0],'-vf','scale=1280:-2','-frames:v','1','-q:v','3',poster);
  await record(country,'poster',poster,[sources[0]]);
  // Three five-second pans. There is no photosensitive flash or baked-in text.
  const shots=frames.map((_,i)=>{
    const x=i===1?'iw-iw/zoom':'(iw-iw/zoom)/2';
    return `[${i}:v]scale=4608:2592,zoompan=z='1+on*.00042':x='${x}':y='(ih-ih/zoom)/2':d=150:s=1280x720:fps=30,setsar=1,format=yuv420p[v${i}]`;
  });
  const master=travelDir+'/'+country+'-arrival-720.mp4';
  ffmpeg(...frames.flatMap(frame=>['-i',frame]),'-filter_complex_threads','2',
    '-filter_complex',shots.join(';')+';[v0][v1][v2]concat=n=3:v=1:a=0[out]',
    '-map','[out]','-c:v','libx264','-crf','22','-preset','fast','-movflags','+faststart',master);
  await record(country,'720p',master,sources);
  const mobile=travelDir+'/'+country+'-arrival-540.mp4';
  ffmpeg('-i',master,'-vf','scale=960:540','-c:v','libx264','-crf','23','-preset','fast','-movflags','+faststart',mobile);
  await record(country,'540p',mobile,sources);
}
await writeFile('data/sources/new-map-arrival-media-v1.json',JSON.stringify({
  version:1,description:'Authored game scenery rendered in Blender. No location photographs, generative media, or external audio appear in these videos.',
  renderer:'tools/blender/render_new_map_arrivals.py',encoder:'tools/content/encode_new_map_arrivals.mjs',durationSeconds:15,views:rows,
},null,2)+'\n');
