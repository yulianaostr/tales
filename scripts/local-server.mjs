import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'..');const build=spawnSync(process.execPath,[path.join(root,'scripts/build.mjs')],{stdio:'inherit'});if(build.status!==0)process.exit(1);
const {default:worker}=await import('../dist/server/index.js');
const dir=path.join(root,'.data');await fs.mkdir(dir,{recursive:true});
function location(key){if(!/^[a-zA-Z0-9._/-]+$/.test(key)||key.split('/').includes('..'))throw Error('Invalid storage key');return path.join(dir,key)}
const bucket={
 async put(k,v,o={}){const p=location(k);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,typeof v==='string'?v:Buffer.from(v));await fs.writeFile(p+'.meta',JSON.stringify(o))},
 async get(k){const p=location(k);try{const bytes=await fs.readFile(p),meta=JSON.parse(await fs.readFile(p+'.meta','utf8'));return {body:bytes,text:()=>bytes.toString(),httpMetadata:meta.httpMetadata,customMetadata:meta.customMetadata}}catch(e){if(e.code==='ENOENT')return null;throw e}},
 async delete(k){await fs.rm(location(k),{force:true});await fs.rm(location(k)+'.meta',{force:true})},
 async list({prefix}){const folder=location(prefix);let items;try{items=await fs.readdir(folder)}catch(e){if(e.code==='ENOENT')return{objects:[],truncated:false};throw e}const objects=[];for(const f of items.filter(x=>!x.endsWith('.meta'))){const o=await this.get(prefix+f);if(o)objects.push({key:prefix+f,customMetadata:o.customMetadata})}return {objects,truncated:false}}
};
const env={BUCKET:bucket,DIAFILM_ADMIN_TOKEN:process.env.DIAFILM_ADMIN_TOKEN,DIAFILM_OWNER_EMAIL:process.env.DIAFILM_OWNER_EMAIL,OPENAI_API_KEY:process.env.OPENAI_API_KEY};
const port=Number(process.env.PORT||8787);http.createServer(async(req,res)=>{try{let headers=new Headers();for(const [k,v] of Object.entries(req.headers)){if(k.startsWith('oai-authenticated-')||v===undefined)continue;headers.set(k,Array.isArray(v)?v.join(','):v)}let data=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>10*1024*1024){res.writeHead(413);res.end('Too large');return}data.push(chunk)}const request=new Request('http://localhost:'+port+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(data)});const r=await worker.fetch(request,env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch(e){res.writeHead(500);res.end('Internal error')}}).listen(port,'127.0.0.1',()=>console.log('Diafilm: http://localhost:'+port+' — local storage .data/'));
