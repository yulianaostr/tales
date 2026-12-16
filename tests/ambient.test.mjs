import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const moduleSource=readFileSync('public/ambient.js','utf8')+';export {AmbientEngine,AMBIENT_MODES,fillAmbientNoise,ambientVolume,ambientArrangement,renderAmbientMusic};';
const {AmbientEngine,AMBIENT_MODES,fillAmbientNoise,ambientVolume,ambientArrangement,renderAmbientMusic}=await import('data:text/javascript;base64,'+Buffer.from(moduleSource).toString('base64'));
function fakeContext(){
 const records={nodes:[],intervals:new Set(),timeouts:[],resumes:0};
 const param=()=>({value:0,events:[],setValueAtTime(v,t){this.events.push(['set',v,t]);this.value=v},linearRampToValueAtTime(v,t){this.events.push(['ramp',v,t])},cancelScheduledValues(t){this.events.push(['cancel',t])},setTargetAtTime(v,t,k){this.events.push(['target',v,t,k]);this.value=v}});
 const node=type=>{const n={type,connections:[],stops:[],starts:[],gain:param(),frequency:param(),detune:param(),Q:param(),connect(dest){this.connections.push(dest);return dest},disconnect(){this.disconnected=true},start(t){this.starts.push(t)},stop(t){this.stops.push(t)}};records.nodes.push(n);return n};
 const ctx={state:'suspended',sampleRate:1000,currentTime:0,destination:{},resume:async()=>{ctx.state='running';records.resumes++},createGain:()=>node('gain'),createBiquadFilter:()=>node('filter'),createOscillator:()=>node('osc'),createBufferSource:()=>node('buffer'),createBuffer:(channels,length,rate)=>{const values=Array.from({length:channels},()=>new Float32Array(length));return{length,rate,channels,getChannelData:i=>values[i]}}};
 const timers={setInterval:fn=>{records.intervals.add(fn);return fn},clearInterval:fn=>records.intervals.delete(fn),setTimeout:fn=>{records.timeouts.push(fn);return fn}};
 return {ctx,records,timers};
}
test('noise presets synthesize bounded, non-silent, distinct data and clamp volume',()=>{
 const outputs=['white','pink','rain'].map(mode=>{let seed=11;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);return fillAmbientNoise(new Float32Array(4000),mode,rnd)});
 for(const arr of outputs){assert.ok(arr.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));assert.ok(arr.some(x=>Math.abs(x)>.1))}
 assert.notDeepEqual(outputs[0],outputs[1]);assert.notDeepEqual(outputs[1],outputs[2]);
 assert.equal(ambientVolume(-5),0);assert.equal(ambientVolume(9),1);assert.equal(ambientVolume(NaN),.18);
});
test('all five soundscapes play; switching stops old sources; volume and stop work',async()=>{
 const {ctx,records,timers}=fakeContext();
 const engine=new AmbientEngine({makeContext:()=>ctx,timers});
 for(const mode of Object.keys(AMBIENT_MODES)){
  const prev=engine.session;
  assert.equal(await engine.start(mode,.2),true);assert.equal(engine.active,true);
  assert.equal(engine.session.mode,mode);assert.ok(engine.session.sources.size>0);
  assert.equal(engine.session.output.gain.value,.096);
  if(prev)assert.ok([...prev.sources].every(n=>n.stops.length));
  engine.setVolume(.45);assert.equal(engine.session.output.gain.value,.216);
 }
 assert.equal(records.intervals.size,0);
 const last=engine.session;engine.stop();assert.equal(engine.active,false);assert.equal(records.intervals.size,0);
 assert.ok([...last.sources].every(n=>n.stops.length));
 for(const f of records.timeouts)f();
 assert.ok(last.output.disconnected);assert.equal(records.resumes,1);
});
test('a stopped pending play cannot restart itself; invalid presets reject',async()=>{
 const {ctx,timers}=fakeContext();let unblock;
 ctx.resume=()=>new Promise(r=>{unblock=()=>{ctx.state='running';r()}});
 const engine=new AmbientEngine({makeContext:()=>ctx,timers});
 const pending=engine.start('white');engine.stop();unblock();
 assert.equal(await pending,false);assert.equal(engine.active,false);
 await assert.rejects(engine.start('not-real'),/Неизвестный звук/);
});
test('soundscape UI is included on the homepage and cached offline',()=>{
 const html=readFileSync('public/index.html','utf8'),sw=readFileSync('public/sw.js','utf8');
 for(const id of ['ambientHome','ambientViewer','ambientDialog','ambientVolume','ambientTimer','ambientPlay'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const mode of Object.keys(AMBIENT_MODES))assert.match(html,new RegExp('value="'+mode+'"'));
 for(const file of ['ambient.js','ambient-ui.js']){assert.ok(html.includes('src="'+file+'"'));assert.ok(sw.includes('/'+file))}
});
test('evening is an intimate melodic piano arrangement; space uses only slow moving, sustained tones',()=>{
 const evening=ambientArrangement('evening'),space=ambientArrangement('space');
 assert.ok(evening.duration>=75&&evening.duration<=100);
 assert.ok(space.duration>=100&&space.duration<=125);
 const melodic=evening.notes.filter(n=>n.kind==='piano'&&n.amp>.1);
 assert.ok(new Set(melodic.filter(n=>n.time<2).map(n=>n.midi)).size>=2);
 assert.ok(new Set(melodic.map(n=>n.midi)).size>=9);
 assert.ok(space.notes.every(n=>['orbit','nebula','aurora'].includes(n.kind)&&n.attack>=2.6&&n.duration>=8));
 assert.ok(space.notes.some(n=>n.kind==='aurora'&&n.glide!==0));
 assert.ok(new Set(space.notes.map(n=>n.midi)).size>=12);
 assert.ok(space.notes.length<evening.notes.length/2);
});
test('rendered stereo music is non-silent, bounded, and changes note frequencies over time',()=>{
 const tracks=['evening','space'].map(mode=>renderAmbientMusic(mode,8000));
 for(const {left,right,rate,duration} of tracks){
  assert.ok(duration>=75);
  assert.ok(left.every(x=>Number.isFinite(x)&&Math.abs(x)<=.73));
  assert.ok(right.every(x=>Number.isFinite(x)&&Math.abs(x)<=.73));
  assert.ok(left.some((x,i)=>Math.abs(x-right[i])>.015));
  let rms=[];for(let s=0;s<8;s++){
   const samples=left.slice(s*rate,(s+1)*rate);
   rms.push(Math.sqrt(samples.reduce((sum,v)=>sum+v*v,0)/samples.length));
  }
  assert.ok(Math.max(...rms)>.06);
  assert.ok(Math.min(...rms)>.005);
  assert.ok(Math.max(...rms)-Math.min(...rms)>.009);
  assert.ok(Math.abs(left[0]-left.at(-1))<.2);
 }
});

test('space has perceptibly different dynamics from piano: slow swells, not short attack pulses',()=>{
 const [warm,deep]=['evening','space'].map(mode=>renderAmbientMusic(mode,4000));
 function movement(t){
  const n=Math.round(t.rate*.08),rms=[];
  for(let i=0;i<t.rate*25-n;i+=n){let e=0;for(let j=i;j<i+n;j++)e+=t.left[j]**2+t.right[j]**2;rms.push(Math.sqrt(e/(2*n)))}
  const mean=rms.reduce((a,b)=>a+b,0)/rms.length;
  return rms.slice(1).reduce((a,b,i)=>a+Math.abs(b-rms[i]),0)/(rms.length-1)/mean;
 }
 const w=movement(warm),d=movement(deep);
 assert.ok(d<w*.8,'space movement '+d+' should be lower than piano movement '+w);
});
