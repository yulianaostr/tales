import {ASSISTANTS,buildPrompt} from './prompt.js';
const $=id=>document.getElementById(id);
function render(){const assistant=document.querySelector('input[name="assistant"]:checked').value,c=ASSISTANTS[assistant];$('prompt').value=buildPrompt({assistant,idea:$('idea').value,age:$('age').value,count:$('count').value,autoPublish:$('publishAuto').checked});$('assistantNote').textContent=c.note;$('connectionText').textContent=c.setup;$('openAssistant').href=c.url;$('openAssistant').textContent='Открыть '+c.label;$('copyStatus').textContent='';$('copyPrompt').textContent='Скопировать промпт'}
document.querySelectorAll('input[name="assistant"],#age,#count,#publishAuto').forEach(el=>el.addEventListener('change',render));$('idea').addEventListener('input',render);
document.querySelectorAll('[data-idea]').forEach(b=>b.onclick=()=>{$('idea').value=b.dataset.idea;render()});
$('copyPrompt').onclick=async()=>{try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText($('prompt').value);else{ $('prompt').focus();$('prompt').select();if(!document.execCommand('copy'))throw Error('copy')}$('copyPrompt').textContent='Промпт скопирован ✓';$('copyStatus').textContent='Теперь вставь его в выбранный ИИ.'}catch{$('prompt').focus();$('prompt').select();$('copyStatus').textContent='Текст выделен — скопируй его вручную.'}};
render();
