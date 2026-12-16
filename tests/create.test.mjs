import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
const env={DIAFILM_OWNER_EMAIL:'owner@example.com',OPENAI_API_KEY:'sk-owner-secret-never-return'};
const ownerHeaders={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.com'};
const options={idea:'Три брата и звезда',age:'4–6',minutes:3,pictures:2,style:'watercolor'};
const req=(path,body,headers={})=>worker.fetch(new Request('https://diafilm.test/api/create/'+path,body===undefined?{headers}:{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)}),env);
test('AI creation routes keep prompts server-side, validate, and protect the owner key',async()=>{
 const real=globalThis.fetch,calls=[];
 globalThis.fetch=async (url,opt)=>{const body=JSON.parse(opt.body);calls.push({url,body,auth:opt.headers.authorization});
 if(url.endsWith('responses'))return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({title:'Звезда',category:'Приключения',characters:'Старший и два близнеца',chapters:[1,2,3].map(i=>({title:'Глава '+i,text:'Текст главы '+i})),scenes:['Лес','Звезда']})}]}]});
 return Response.json({data:[{b64_json:btoa('RIFF0000WEBP1234')}]})};
 try{
 assert.deepEqual(await (await req('status')).json(),{sharedKey:false,canPublish:false});
 assert.deepEqual(await (await req('status',undefined,ownerHeaders)).json(),{sharedKey:true,canPublish:true});
 assert.equal((await req('text',options)).status,401);
 assert.equal((await req('text',{...options,apiKey:'sk-valid-key-123456'}, {origin:'https://evil.test'})).status,403);
 assert.equal((await req('text',{...options,pictures:6,apiKey:'sk-valid-key-123456'})).status,400);
 assert.equal(calls.length,0);
 const response=await req('text',{...options,apiKey:'sk-valid-key-123456'});
 assert.equal(response.status,200);const story=await response.json();assert.equal(story.title,'Звезда');assert.equal(story.frames.length,3);assert.deepEqual(story.frames.map(f=>f.imageIndex),[0,0,1]);assert.equal(story.visuals.scenes.length,2);
 assert.equal(calls[0].body.store,false);assert.equal(calls[0].body.text.format.strict,true);assert.match(calls[0].body.instructions,/близнецы/);assert.equal(calls[0].auth,'Bearer sk-valid-key-123456');assert.doesNotMatch(JSON.stringify(story),/sk-valid|instructions/);
 const im=await req('image',{style:'watercolor',scene:'Лес',characters:'Три брата'},ownerHeaders);assert.equal(im.status,200);assert.match((await im.json()).image,/^data:image\/webp;base64,/);assert.equal(calls[1].auth,'Bearer '+env.OPENAI_API_KEY);
 assert.equal((await req('publish',{confirm:true})).status,403);
 }finally{globalThis.fetch=real}
});

test('one creation entry on home, all three routes are discoverable, and local upload remains available',async()=>{
 const {readFile}=await import('node:fs/promises');
 const home=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const header=home.match(/<header>[\s\S]*?<\/header>/)[0];
 assert.equal((header.match(/href="\/create"/g)||[]).length,1);
 assert.doesNotMatch(header,/id="addBtn"/);
 assert.match(home,/<section class="local" id="my-stories">[\s\S]*?id="addBtn"/);
 for(const name of ['create','connect']){
  const page=await readFile(new URL('../public/'+name+'.html',import.meta.url),'utf8');
  assert.match(page,/<nav class="creation-modes"/);
  assert.match(page,/href="\/create"/);
  assert.match(page,/href="\/connect"/);
  assert.match(page,/href="\/#my-stories"/);
  assert.equal((page.match(/aria-current="page"/g)||[]).length,1);
 }
});
