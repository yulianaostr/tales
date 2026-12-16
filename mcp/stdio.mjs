#!/usr/bin/env node
// Claude Desktop/Claude Code stdio bridge, no dependencies.
import readline from 'node:readline';
import {readFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
const base=(process.env.DIAFILM_URL||'').replace(/\/$/,'');
const token=process.env.DIAFILM_TOKEN;
if(!base||!token){console.error('Set DIAFILM_URL and DIAFILM_TOKEN in MCP configuration.');process.exit(1)}
const url=new URL(base+'/claude-mcp');if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))){console.error('Use HTTPS for remote Diafilm servers.');process.exit(1)}
const localTool={name:'upload_image_file',description:'Прочитать локальную картинку PNG/JPEG/WebP и прикрепить к главе. Используйте только файлы, разрешённые пользователем. Максимум 6 МБ.',inputSchema:{type:'object',properties:{id:{type:'string'},frame:{type:'integer',minimum:1},path:{type:'string',description:'Абсолютный путь к локальному изображению'}},required:['id','frame','path'],additionalProperties:false}};
async function remote(msg){const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify(msg),signal:AbortSignal.timeout(60000)});if(r.status===202||r.status===204)return null;if(!r.ok)throw Error('HTTP '+r.status+' — проверьте URL и ключ.');return r.json()}
function output(obj){if(obj!==null)process.stdout.write(JSON.stringify(obj)+'\n')}
const line=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
for await(const s of line){let m;try{m=JSON.parse(s);if(m.method==='tools/call'&&m.params?.name==='upload_image_file'){const a=m.params.arguments||{},p=resolve(a.path),info=await stat(p);if(!info.isFile()||info.size>6*1024*1024||!/[.](png|jpe?g|webp)$/i.test(p))throw Error('Файл должен быть PNG/JPEG/WebP до 6 МБ.');m={...m,params:{name:'upload_image',arguments:{id:a.id,frame:a.frame,base64:(await readFile(p)).toString('base64')}}}}let r=await remote(m);if(m.method==='tools/list'&&r?.result?.tools)r.result.tools.push(localTool);if(m.id!==undefined)output(r)}catch(e){if(m?.id!==undefined)output({jsonrpc:'2.0',id:m.id,error:{code:-32000,message:e.message}});else console.error(e.message)}}
