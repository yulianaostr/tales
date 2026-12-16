"use strict";
// Original procedural soundscapes; no external tracks, samples or network requests.
const AMBIENT_MODES=Object.freeze({
 white:"Белый шум",
 pink:"Розовый шум",
 rain:"Тихий дождь",
 evening:"Вечерний эмбиент",
 space:"Космический эмбиент"
});
const AMBIENT_CHORDS={
 evening:[[146.83,220,329.63,369.99],[123.47,185,220,293.66],[98,196,220,246.94],[110,164.81,196,246.94]],
 space:[[110,164.81,220,293.66],[98,146.83,196,261.63],[130.81,196,246.94,329.63],[82.41,164.81,220,246.94]]
};
function ambientVolume(value){const n=Number(value);return Number.isFinite(n)?Math.min(1,Math.max(0,n)):0.18}
function fillAmbientNoise(data,kind,random=Math.random){
 let b0=0,b1=0,b2=0,previous=0;
 for(let i=0;i<data.length;i++){
  const w=random()*2-1;
  b0=.99765*b0+w*.099046;b1=.963*b1+w*.2965164;b2=.57*b2+w*1.0526913;
  const pink=(b0+b1+b2+w*.1848)*.16;
  const v=kind==='white'?w*.65:kind==='pink'?pink:(pink*.68+w*.26+(w-previous)*.06);
  previous=w;
  data[i]=Math.max(-1,Math.min(1,v));
 }
 return data;
}
class AmbientEngine{
 constructor({makeContext=()=>new (window.AudioContext||window.webkitAudioContext)(),timers=globalThis}={}){
  this.makeContext=makeContext;this.timers=timers;this.ctx=null;this.session=null;this.volume=.18;this.revision=0;
 }
 get active(){return !!this.session}
 async start(mode,volume=this.volume){
  if(!Object.hasOwn(AMBIENT_MODES,mode))throw new Error('Неизвестный звук');
  this.stop();const version=++this.revision;this.volume=ambientVolume(volume);
  this.ctx ||= this.makeContext();
  if(this.ctx.state!=='running')await this.ctx.resume();
  if(version!==this.revision)return false;
  const ctx=this.ctx;if(ctx.state!=='running')throw new Error('Браузер не разрешил воспроизведение');
  const output=ctx.createGain();output.gain.value=0;output.connect(ctx.destination);
  const s={mode,output,nodes:new Set(),sources:new Set(),scheduler:null,chord:0,next:ctx.currentTime+.05};
  this.session=s;
  try{
   if(AMBIENT_CHORDS[mode]){
    s.filter=this.track(s,ctx.createBiquadFilter());s.filter.type='lowpass';s.filter.frequency.value=mode==='space'?1200:760;s.filter.Q.value=.3;s.filter.connect(output);
    this.schedule(s);s.scheduler=this.timers.setInterval(()=>this.schedule(s),1800);
   }else{
    const buffer=ctx.createBuffer(1,Math.round(ctx.sampleRate*8),ctx.sampleRate);
    fillAmbientNoise(buffer.getChannelData(0),mode);
    const src=this.track(s,ctx.createBufferSource(),true);src.buffer=buffer;src.loop=true;
    if(mode==='rain'){
     const low=this.track(s,ctx.createBiquadFilter());low.type='lowpass';low.frequency.value=3800;low.Q.value=.3;
     const high=this.track(s,ctx.createBiquadFilter());high.type='highpass';high.frequency.value=140;high.Q.value=.3;
     src.connect(low);low.connect(high);high.connect(output);
    }else src.connect(output);
    src.start();
   }
   this.setVolume(this.volume);return true;
  }catch(error){this.stop();throw error}
 }
 track(s,node,isSource=false){s.nodes.add(node);if(isSource)s.sources.add(node);return node}
 schedule(s){
  if(this.session!==s)return;
  const c=this.ctx,step=s.mode==='space'?13:11,overlap=4;
  // Advance gracefully after tab suspension; schedule only a small bounded horizon.
  if(s.next<c.currentTime-.1)s.next=c.currentTime+.05;
  while(s.next<c.currentTime+30){
   const frequencies=AMBIENT_CHORDS[s.mode][s.chord++%AMBIENT_CHORDS[s.mode].length],start=s.next,end=start+step+overlap;
   frequencies.forEach((f,i)=>{
    const oscillator=this.track(s,c.createOscillator(),true),voice=this.track(s,c.createGain());
    oscillator.type=i===0?'sine':i===1?'triangle':'sine';oscillator.frequency.value=f;
    oscillator.detune.value=(i%2?1:-1)*1.8;
    voice.gain.setValueAtTime(0,start);
    voice.gain.linearRampToValueAtTime(i===0?.12:.082,start+overlap);
    voice.gain.setValueAtTime(i===0?.12:.082,start+step);
    voice.gain.linearRampToValueAtTime(0,end);
    oscillator.connect(voice);voice.connect(s.filter);oscillator.start(start);oscillator.stop(end+.05);
    oscillator.onended=()=>{try{oscillator.disconnect();voice.disconnect()}catch{}s.sources.delete(oscillator);s.nodes.delete(oscillator);s.nodes.delete(voice)};
   });
   s.next+=step;
  }
 }
 setVolume(value){this.volume=ambientVolume(value);if(!this.session)return;
  const c=this.ctx,g=this.session.output.gain;
  g.cancelScheduledValues(c.currentTime);
  g.setTargetAtTime(this.volume*.48,c.currentTime,.12);
 }
 stop(){
  ++this.revision;
  const s=this.session;if(!s)return;
  this.session=null;
  if(s.scheduler!==null)this.timers.clearInterval(s.scheduler);
  const now=this.ctx.currentTime;
  try{s.output.gain.cancelScheduledValues(now);s.output.gain.setTargetAtTime(0,now,.06)}catch{}
  for(const node of s.sources){try{node.stop(now+.3)}catch{}}
  this.timers.setTimeout(()=>{for(const node of s.nodes)try{node.disconnect()}catch{}try{s.output.disconnect()}catch{}s.nodes.clear();s.sources.clear()},360);
 }
}
