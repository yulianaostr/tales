"use strict";
// Original procedural soundscapes; no external tracks, samples or network requests.
const AMBIENT_MODES=Object.freeze({
 white:"Белый шум",
 pink:"Розовый шум",
 rain:"Тихий дождь",
 evening:"Вечерний эмбиент",
 space:"Космический эмбиент"
});
// Two original musical arrangements. Each scene is a different chord and melodic phrase.
// MIDI pitches, not prerecorded or copyrighted songs.
const AMBIENT_SCORES={
 evening:{bar:5.2,progression:[
  [50,57,62,66,69],[47,54,59,62,69],[43,55,59,62,66],[45,52,57,61,64],
  [50,57,62,64,69],[42,54,57,61,64],[43,50,59,62,69],[40,52,55,59,66],
  [47,54,59,62,66],[43,50,55,59,66],[50,57,62,66,69],[45,52,57,61,64],
  [43,50,55,59,62],[40,52,55,59,66],[45,52,57,62,64],[50,57,62,66,69]],
  melody:[[69,74,76,73],[71,69,66,74],[67,71,74,76],[73,69,64,67],
  [69,76,78,74],[73,69,66,69],[71,74,81,78],[71,67,66,64],
  [66,71,74,69],[67,74,71,66],[69,74,78,76],[73,76,69,73],
  [74,71,67,69],[71,66,67,64],[69,74,73,69],[66,69,74,76]]},
 // The space score is a slowly unfolding sound field, not a second piano tune.
 space:{bar:13.6,progression:[
  [38,45,50,53,57,64],[34,41,46,53,57,64],[41,48,53,57,60,67],[36,43,48,55,60,62],
  [43,50,55,58,62,69],[38,45,50,57,60,64],[34,41,46,50,57,65],[36,43,48,55,62,67]],
  stars:[[69,74],[72,76],[67,72],[74,79],[69,74],[72,76],[65,72],[67,74]]}

};
const midiFrequency=n=>440*Math.pow(2,(n-69)/12);
function ambientArrangement(mode){
 const score=AMBIENT_SCORES[mode];if(!score)throw new Error('Неизвестная музыка');
 const notes=[],bar=score.bar,duration=bar*score.progression.length;
 if(mode==='space'){
  for(let k=0;k<score.progression.length;k++){
   const chord=score.progression[k],start=k*bar;
   // Long overlapping swells with independent envelopes and timbres.
   for(let i=0;i<chord.length;i++)notes.push({
    kind:i===0?'orbit':'nebula',time:start-3.1+i*.37,midi:chord[i],
    duration:bar+6,attack:3.1+i*.31,release:5.8,amp:i===0?.08:.095,
    pan:(i%2?1:-1)*(.18+i*.105),seed:k*11+i
   });
   // Floating, pitch-shifting auroras without a beat or a plucked attack.
   notes.push({kind:'aurora',time:start+.1,midi:score.stars[k][0],glide:score.stars[k][1]-score.stars[k][0],duration:11.5,attack:2.6,release:4.7,amp:.105,pan:k%2?.65:-.65,seed:20+k});
   notes.push({kind:'aurora',time:start+7.3,midi:score.stars[k][1]-12,glide:score.stars[(k+1)%score.stars.length][0]-(score.stars[k][1]-12),duration:8.5,attack:2.8,release:3.6,amp:.052,pan:k%2?-.72:.72,seed:40+k});
  }
  return {duration,notes};
 }
 for(let k=0;k<score.progression.length;k++){
  const chord=score.progression[k],melody=score.melody[k],start=k*bar;
  // A warm, subdued chord bed behind the felt-piano melody.
  for(let i=0;i<chord.length;i++)notes.push({kind:'pad',time:start-.32+i*.075,midi:chord[i],duration:bar+1.5,amp:i===0?.023:.033,pan:(i-2)*.17});
  const offsets=k%3===1?[.08,1.08,2.52,3.8]:k%3===2?[.06,.98,2.22,4.0]:[.06,1.22,2.42,3.73];
  for(let i=0;i<melody.length;i++)notes.push({kind:'piano',time:start+offsets[i],midi:melody[i],duration:2.75,amp:(i===0?.18:.145)*(k%4===3?.85:1),pan:i%2?.16:-.12});
  for(let i=0;i<2;i++)notes.push({kind:'piano',time:start+[.65,3.08][i],midi:chord[1+(i+k)%4],duration:2.15,amp:.060,pan:i%2?-.29:.29});
 }

 return {duration,notes};
}
// A seamless stereo performance synthesized into a loop locally. No timer is needed
// to schedule notes while an iPhone or background tab throttles JS.
function renderAmbientMusic(mode,rate=16000){
 const {duration,notes}=ambientArrangement(mode),length=Math.round(duration*rate),left=new Float32Array(length),right=new Float32Array(length),tau=Math.PI*2;
 if(mode==='space')return renderSpaceSoundscape(notes,left,right,rate);
 for(const n of notes){
  const count=Math.ceil(n.duration*rate),freq=midiFrequency(n.midi),start=Math.round(n.time*rate),pad=n.kind==='pad';
  const l=Math.sqrt((1-n.pan)/2),r=Math.sqrt((1+n.pan)/2),attack=pad?.75:.036;
  for(let j=0;j<count;j++){
   const t=j/rate;
   let envelope=Math.min(1,t/attack);
   const tail=Math.min(1,(n.duration-t)/(pad?.95:.28));
   let tone;
   if(pad){
    const p=tau*freq*t,drift=.035*Math.sin(tau*.41*t);
    tone=(Math.sin(p+drift)*.73+Math.sin(p*1.003)*.15+Math.sin(p*2)*.12);
    envelope*=tail*(.96+.04*Math.sin(tau*.28*t));
   }else{
    const p=tau*freq*t,decay=1.18;
    envelope*=Math.exp(-t/decay)*tail;
    // Intimate, dark felt-piano tone: the upper partials fade quickly.
    tone=Math.sin(p)*.76+Math.sin(p*2.003)*.17*Math.exp(-t/.47)
      +Math.sin(p*3.006)*.075*Math.exp(-t/.24)
      +Math.sin(p*4.017)*.021*Math.exp(-t/.12);
   }
   const v=n.amp*envelope*tone,idx=((start+j)%length+length)%length;
   left[idx]+=v*l;right[idx]+=v*r;
  }
 }
 // Circular stereo room reflections preserve musical tails at the loop boundary.
 const taps=[[.038,.105],[.087,.078],[.152,.055],[.245,.035]];
 const dryL=left.slice(),dryR=right.slice(),tapFrames=taps.map(([delay,gain])=>[Math.round(delay*rate),gain]);
 let peak=0;
 for(let i=0;i<length;i++){
  for(let j=0;j<tapFrames.length;j++){
   const [delay,gain]=tapFrames[j],k=(i-delay+length)%length;
   left[i]+=(j%2?dryL[k]:dryR[k])*gain;right[i]+=(j%2?dryR[k]:dryL[k])*gain;
  }
  peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
 }
 // Keep music clear at modest device volume without clipping or sudden gain changes.
 const scale=Math.min(3,.72/Math.max(peak,.00001));
 for(let i=0;i<length;i++){left[i]*=scale;right[i]*=scale}
 return {left,right,rate,duration:length/rate};
}
// A separate spatial synthesizer: slowly morphing waves, soft subharmonics,
// broad drifting stereo, an airy background and long diffuse reflections.
function renderSpaceSoundscape(notes,left,right,rate){
 const length=left.length,tau=2*Math.PI;
 for(const n of notes){
  const count=Math.ceil(n.duration*rate),start=Math.round(n.time*rate),base=midiFrequency(n.midi),aurora=n.kind==='aurora',orbit=n.kind==='orbit';
  let phase=0,phase2=0,phase3=0;
  for(let j=0;j<count;j++){
   const t=j/rate;
   const enter=Math.min(1,t/n.attack),leave=Math.min(1,(n.duration-t)/n.release);
   const env=enter*enter*(3-2*enter)*leave*leave*(3-2*leave);
   // Continuous pitch travel for auroras; no struck/plucked notes.
   const glide=aurora?(n.glide||0)*(.5-.5*Math.cos(Math.PI*Math.min(1,t/n.duration))):0;
   const f=aurora?base*Math.pow(2,glide/12):base;
   phase+=tau*f/rate;phase2+=tau*f*(1.0019+n.seed*.000023)/rate;phase3+=tau*f*.9971/rate;
   const wave=.5+.5*Math.sin(tau*(.075+(n.seed%6)*.008)*t+n.seed*.31);
   const drift=.5+.5*Math.sin(tau*.042*t+n.seed);
   let tone;
   if(orbit)tone=Math.sin(phase)*.48+Math.sin(phase*2)*.34+Math.sin(phase*3)*.10;
   else if(aurora)tone=Math.sin(phase)*.48+Math.sin(phase2)*.23+Math.sin(phase*2+.72*Math.sin(tau*.13*t))*.18;
   else tone=Math.sin(phase)*.31+Math.sin(phase2)*.24+Math.sin(phase3)*.21+Math.sin(phase*2)*(.09+wave*.08)+Math.sin(phase*3)*.035;
   const v=n.amp*env*tone*(.72+.28*wave);
   const pan=Math.max(-.94,Math.min(.94,n.pan+(drift-.5)*.54)),idx=((start+j)%length+length)%length;
   left[idx]+=v*Math.sqrt((1-pan)/2);right[idx]+=v*Math.sqrt((1+pan)/2);
  }
 }
 // Breath-like texture. A deterministic seed makes the loop reproducible.
 let seed=3187,slow=0,fast=0;
 for(let i=0;i<length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const w=(seed/4294967296)*2-1;
  slow+=.005*(w-slow);fast+=.085*(w-fast);
  const t=i/length,window=.35+.65*Math.sin(Math.PI*t)**2;
  const air=(fast-slow)*.030*window*(.62+.38*Math.sin(tau*5*t)**2);
  left[i]+=air;right[i]+=air*.86;
 }
 const taps=[[.31,.17],[.57,.14],[.89,.12],[1.37,.095],[1.91,.068],[2.43,.045],[3.1,.027]];
 const tapFrames=taps.map(([delay,gain])=>[Math.round(delay*rate),gain]),dryL=left.slice(),dryR=right.slice();
 let peak=0;
 for(let i=0;i<length;i++){
  for(let j=0;j<tapFrames.length;j++){
   const [delay,gain]=tapFrames[j],k=(i-delay+length)%length;
   left[i]+=(j%2?dryL[k]:dryR[k])*gain;right[i]+=(j%2?dryR[k]:dryL[k])*gain;
  }
  peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
 }
 const scale=Math.min(3,.68/Math.max(peak,.00001));
 for(let i=0;i<length;i++){left[i]*=scale;right[i]*=scale}
 return {left,right,rate,duration:length/rate};
}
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
  this.makeContext=makeContext;this.timers=timers;this.ctx=null;this.session=null;this.volume=.18;this.revision=0;this.musicBuffers=new Map();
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
  const s={mode,output,nodes:new Set(),sources:new Set(),scheduler:null};
  this.session=s;
  try{
   if(AMBIENT_SCORES[mode]){
    let buffer=this.musicBuffers.get(mode);
    if(!buffer){
     const track=renderAmbientMusic(mode);
     buffer=ctx.createBuffer(2,track.left.length,track.rate);
     buffer.getChannelData(0).set(track.left);buffer.getChannelData(1).set(track.right);
     this.musicBuffers.set(mode,buffer);
    }
    const source=this.track(s,ctx.createBufferSource(),true);source.buffer=buffer;source.loop=true;source.connect(output);source.start();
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
