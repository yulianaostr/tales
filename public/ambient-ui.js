"use strict";
(()=>{
 const by=id=>document.getElementById(id);
 const dialog=by('ambientDialog'),openHome=by('ambientHome'),openViewer=by('ambientViewer'),play=by('ambientPlay'),volume=by('ambientVolume'),timer=by('ambientTimer'),status=by('ambientStatus');
 const options=[...dialog.querySelectorAll('input[name="ambientMode"]')];
 const engine=new AmbientEngine();
 let settings={mode:'evening',volume:.18,minutes:0};
 try{const saved=JSON.parse(localStorage.getItem('dia-ambient')||'{}');
 if(Object.hasOwn(AMBIENT_MODES,saved.mode))settings.mode=saved.mode;
 if(saved.volume!==undefined)settings.volume=ambientVolume(saved.volume);
 if([0,15,30,60].includes(saved.minutes))settings.minutes=saved.minutes;
 }catch{}
 let deadline=0,tick=null,busy=false,playing=false,error='',op=0;
 function save(){try{localStorage.setItem('dia-ambient',JSON.stringify(settings))}catch{}}
 function render(){
  volume.value=Math.round(settings.volume*100);by('ambientVolumeValue').textContent=volume.value+'%';
  timer.value=String(settings.minutes);
  for(const option of options)option.checked=option.value===settings.mode;
  play.disabled=busy;play.textContent=busy?'Запускаем…':playing?'■  Остановить':'▶  Включить';
  const left=deadline?Math.max(0,Math.ceil((deadline-Date.now())/1000)):0;
  status.textContent=error||(playing?(AMBIENT_MODES[settings.mode]+(deadline?' · ещё '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):' · играет')):'Звук выключен');
  openHome.textContent=playing?'♫ Фон включён':'♫ Фоновый звук';
  openViewer.textContent=playing?'♫':'♬';
  for(const b of [openHome,openViewer]){b.classList.toggle('ambient-active',playing);b.setAttribute('aria-label',playing?'Фоновый звук включён. Настройки':'Фоновый звук');}
 }
 function clearTimer(){if(tick!==null)clearInterval(tick);tick=null;deadline=0;}
 function armTimer(){clearTimer();if(playing&&settings.minutes){
  deadline=Date.now()+settings.minutes*60_000;
  tick=setInterval(()=>{if(Date.now()>=deadline)stop();else render()},1000);
 }}
 function stop(){++op;engine.stop();playing=false;busy=false;error='';clearTimer();render()}
 async function start({keepDeadline=false}={}){
  const token=++op;busy=true;error='';render();
  try{
   const ok=await engine.start(settings.mode,settings.volume);
   if(token!==op||!ok)return;
   playing=true;
   if(!keepDeadline)armTimer();
  }catch(e){if(token!==op)return;playing=false;clearTimer();error='Не удалось включить звук. Попробуйте ещё раз или откройте сайт в обычном браузере.'}
  finally{if(token===op){busy=false;render()}}
 }
 function show(fromViewer){
  const parent=fromViewer?by('viewer'):document.body;
  if(dialog.parentElement!==parent)parent.appendChild(dialog);
  render();if(!dialog.open)dialog.showModal();
 }
 openHome.onclick=()=>show(false);openViewer.onclick=()=>show(true);
 by('ambientClose').onclick=()=>dialog.close();
 play.onclick=()=>playing?stop():start();
 for(const input of options)input.onchange=()=>{settings.mode=input.value;save();error='';if(playing||busy)start({keepDeadline:playing});else render()};
 volume.oninput=()=>{settings.volume=ambientVolume(Number(volume.value)/100);engine.setVolume(settings.volume);save();by('ambientVolumeValue').textContent=volume.value+'%'};
 timer.onchange=()=>{settings.minutes=Number(timer.value);save();armTimer();render()};
 window.addEventListener('pagehide',stop);
 document.addEventListener('visibilitychange',()=>{if(deadline&&Date.now()>=deadline)stop()});
 render();
})();
