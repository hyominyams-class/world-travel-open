import type {AmbienceState} from './LifeSoundscape';

/** CC0 recordings and editing log in data/sources/field-air-v1.json. */
export const airAssets={
  squallWind:'/audio/field-air/gust-v1.mp3',
  clothSnap:'/audio/field-air/flag-v1.mp3',
  awning:'/audio/field-air/awning-v1.mp3',
  hillBreath:'/audio/field-air/breath-v1.mp3',
} as const;
type Cue=keyof typeof airAssets;
export function airCues(place:string):Cue[]{
  return place==='sg_kampong'?['squallWind','clothSnap','awning']:
    place==='sg_marina'?['squallWind','clothSnap']:place==='sg_rainforest'?['squallWind']:
    place==='rw_kinigi'?['hillBreath']:[];
}
export function airLevels(place:string,state:AmbienceState){
  const scale=state.muted||state.sensory==='off'?0:state.sensory==='reduced'?.28:1;
  const gust=scale*(state.gustStrength??0)*(state.sheltered?.56:1);
  const preRain=state.raining?.68:1;
  return {
    squallWind:place.startsWith('sg_')?gust*preRain*.52:0,
    clothSnap:place==='sg_kampong'||place==='sg_marina'?gust*.32:0,
    awning:place==='sg_kampong'?gust*.38:0,
    hillBreath:place==='rw_kinigi'&&!state.bodyCause?scale*(state.altitudeEffort??0)*.34:0,
  };
}

/** Envelopes follow the same gust as the cloth. Breaths are separated
 * one-shots so resting doesn't leave a constantly looping pant. */
export class FieldAir {
 private playing=new Map<Cue,{source:AudioBufferSourceNode;gain:GainNode}>();
 private nextBreath=0;
 private place='';
 clear(){
   for(const {source,gain} of this.playing.values()){
     source.onended=null;source.stop();source.disconnect();gain.disconnect();
   }
   this.playing.clear();this.nextBreath=0;
 }
 update(context:AudioContext,place:string,state:AmbienceState,buffers:Partial<Record<Cue,AudioBuffer>>,
        ambience:GainNode,effects:GainNode){
   if(this.place!==place||state.muted||state.sensory==='off'){this.clear();this.place=place;}
   if(state.muted||state.sensory==='off')return;
   const levels=airLevels(place,state),now=context.currentTime;
   for(const key of airCues(place)){
     const target=levels[key],active=this.playing.get(key),body=key==='hillBreath';
     if(active){
       if(target<=0){
         this.playing.delete(key);
         active.gain.gain.setTargetAtTime(0,now,.035);
         active.source.stop(now+.17);
       }else{
         active.gain.gain.setTargetAtTime(target,now,.105);
         if(!body)active.source.playbackRate.setTargetAtTime(.84+.34*(state.gustStrength??0),now,.24);
       }
       continue;
     }
     const buffer=buffers[key];
     if(!buffer||target<=0||(body&&now<this.nextBreath))continue;
     const source=context.createBufferSource(),gain=context.createGain();
     source.buffer=buffer;source.loop=!body;
     source.playbackRate.value=body?.92+(state.altitudeEffort??0)*.12:.95;
     gain.gain.value=0;gain.gain.setTargetAtTime(target,now,.07);
     source.connect(gain).connect(body?effects:ambience);
     this.playing.set(key,{source,gain});
     source.onended=()=>{
       if(this.playing.get(key)?.source===source)this.playing.delete(key);
       source.disconnect();gain.disconnect();
     };
     source.start();
     if(body)this.nextBreath=now+4.9-(state.altitudeEffort??0)*1.95;
   }
 }
}
