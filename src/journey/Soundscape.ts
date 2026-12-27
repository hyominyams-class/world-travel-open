import type { JourneySnapshot } from './contracts';
/** Quiet, locally synthesized ambience; starts only from the sound button. */
export class Soundscape {
  private context:AudioContext|null=null;
  private wind:GainNode|null=null;
  private rain:GainNode|null=null;
  private lastStep=0;
  enabled=false;
  async toggle(){
    if(!this.context){
      const c=new AudioContext();this.context=c;
      const b=c.createBuffer(1,c.sampleRate*2,c.sampleRate),data=b.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      for(const type of ['wind','rain'] as const){const src=c.createBufferSource();src.buffer=b;src.loop=true;const filter=c.createBiquadFilter();filter.type=type==='wind'?'lowpass':'highpass';filter.frequency.value=type==='wind'?420:1800;const g=c.createGain();g.gain.value=0;src.connect(filter).connect(g).connect(c.destination);src.start();this[type]=g;}
    }
    this.enabled=!this.enabled;if(this.enabled)await this.context.resume();else await this.context.suspend();return this.enabled;
  }
  update(s:JourneySnapshot,indoors:boolean,moving:boolean){
    const c=this.context;if(!c||!this.enabled)return;
    const paused=s.simulation.paused;const weather=s.simulation.weather;
    this.wind?.gain.setTargetAtTime(paused?0:Math.min(.035,weather.windSpeedMps*.005)*(indoors?.15:1),c.currentTime,.3);
    this.rain?.gain.setTargetAtTime(paused?0:Math.min(.045,weather.precipitationMm*.06)*(indoors?.2:1),c.currentTime,.3);
    if(moving&&!paused&&c.currentTime-this.lastStep>.46){this.lastStep=c.currentTime;this.tone(indoors?155:s.zone==='namsan'?110:220,.035,.045);}
  }
  cue(){this.tone(590,.09,.035);}
  private tone(hz:number,duration:number,volume:number){const c=this.context;if(!c||!this.enabled)return;const o=c.createOscillator(),g=c.createGain();o.type='triangle';o.frequency.value=hz;g.gain.setValueAtTime(volume,c.currentTime);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+duration);o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+duration);o.onended=()=>{o.disconnect();g.disconnect();};}
  dispose(){void this.context?.close();this.context=null;}
}
