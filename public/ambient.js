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
 space:{bar:5.7,progression:[
  [45,52,57,60,64],[41,48,53,57,64],[48,55,60,64,67],[43,50,55,60,62],
  [45,52,57,59,64],[38,50,53,57,64],[41,48,53,57,60],[43,50,55,59,62],
  [40,52,55,59,62],[41,48,53,57,64],[48,55,60,64,67],[43,50,55,59,65],
  [45,52,57,60,64],[38,50,53,57,62],[41,48,53,57,64],[43,50,55,60,62]],
  melody:[[76,81,84,79],[77,81,76,72],[79,84,88,84],[79,74,72,76],
  [76,83,81,79],[77,81,86,84],[76,77,81,84],[79,83,86,79],
  [76,79,83,74],[77,81,84,76],[79,84,88,86],[83,79,77,74],
  [76,81,84,88],[77,74,81,77],[76,81,84,79],[74,79,72,76]]}
};
const midiFrequency=n=>440*Math.pow(2,(n-69)/12);
function ambientArrangement(mode){
 const score=AMBIENT_SCORES[mode];if(!score)throw new Error('Неизвестная музыка');
 const notes=[],space=mode==='space',bar=score.bar,duration=bar*score.progression.length;
 for(let k=0;k<score.progression.length;k++){
  const chord=score.progression[k],melody=score.melody[k],start=k*bar;
  // Quiet, changing sustained harmony; the bass is intentionally not dominant.
  for(let i=0;i<chord.length;i++)notes.push({kind:'pad',time:start-.32+i*.075,midi:chord[i],duration:bar+1.5,amp:i===0?.025:.041,pan:(i-2)*.23});
  // Even the first two seconds contain several distinct, audible notes.
  const offsets=k%3===1?[.08,1.02,2.46,3.82]:k%3===2?[.06,.92,2.13,4.02]:[.06,1.22,2.42,3.73];
  for(let i=0;i<melody.length;i++)notes.push({kind:space?'bell':'piano',time:start+offsets[i],midi:melody[i],duration:space?3.5:2.75,amp:(i===0? .18:.145)*(k%4===3?.85:1),pan:(i%2?.24:-.2)});
  // A second, differently timed arpeggio adds motion between melodic phrases.
  const arpTimes=space?[.56,1.64,2.86,4.42]:[.52,1.78,3.03,4.45];
  for(let i=0;i<arpTimes.length;i++)notes.push({kind:space?'bell':'piano',time:start+arpTimes[i],midi:chord[1+(i+k)%4]+(space&&i===3?12:0),duration:space?3.05:2.15,amp:space?.081:.069,pan:i%2?-.58:.58});
 }
 return {duration,notes};
}
// A seamless stereo performance synthesized into a loop locally. No timer is needed
// to schedule notes while an iPhone or background tab throttles JS.
function renderAmbientMusic(mode,rate=16000){
 const {duration,notes}=ambientArrangement(mode),length=Math.round(duration*rate),left=new Float32Array(length),right=new Float32Array(length),tau=Math.PI*2;
 for(const n of notes){
  const count=Math.ceil(n.duration*rate),freq=midiFrequency(n.midi),start=Math.round(n.time*rate),pad=n.kind==='pad',bell=n.kind==='bell';
  const l=Math.sqrt((1-n.pan)/2),r=Math.sqrt((1+n.pan)/2),attack=pad?.66:bell?.027:.019;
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
    const p=tau*freq*t,decay=bell?1.13:1.04;
    envelope*=Math.exp(-t/decay)*tail;
    // Piano-like felt attack, a soft second harmonic, and rapidly fading upper partials;
    // bell timbre has subtle inharmonic overtones instead of a buzzy oscillator.
    tone=Math.sin(p)*.69+Math.sin(p*2.003)*.21*Math.exp(-t/.56)
      +Math.sin(p*(bell?2.73:3.006))*.13*Math.exp(-t/.31)
      +Math.sin(p*4.017)*.045*Math.exp(-t/.15);
   }
   const v=n.amp*envelope*tone,idx=((start+j)%length+length)%length;
   left[idx]+=v*l;right[idx]+=v*r;
  }
 }
 // Circular stereo room reflections preserve musical tails at the loop boundary.
 const taps=mode==='space'?[[.18,.19],[.32,.15],[.53,.1],[.77,.06],[1.12,.035]]:[[.071,.13],[.142,.1],[.245,.085],[.39,.06],[.63,.036]];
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
