import {readdir,readFile,writeFile,mkdir,rm,copyFile} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
const root=resolve(import.meta.dirname,'..'),pub=resolve(root,'public'),dist=resolve(root,'dist');
async function walk(dir){return (await Promise.all((await readdir(dir,{withFileTypes:true})).map(x=>x.isDirectory()?walk(resolve(dir,x.name)):[resolve(dir,x.name)]))).flat()}
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',webmanifest:'application/manifest+json',gif:'image/gif',webp:'image/webp',png:'image/png',ico:'image/x-icon'};
let assets={};for(const path of await walk(pub)){const key='/'+relative(pub,path).replaceAll('\\','/'),type=types[path.split('.').at(-1)]||'application/octet-stream';assets[key]={type,base64:(await readFile(path)).toString('base64')}}
const source=await readFile(resolve(root,'worker/index.js'),'utf8');
await rm(dist,{recursive:true,force:true});await mkdir(resolve(dist,'server'),{recursive:true});await mkdir(resolve(dist,'.openai'),{recursive:true});
await writeFile(resolve(dist,'server/index.js'), 'const STATIC_ASSETS = '+JSON.stringify(assets)+';\n'+source);
await copyFile(resolve(root,'.openai/hosting.json'),resolve(dist,'.openai/hosting.json'));
console.log('Built Worker with '+Object.keys(assets).length+' embedded assets.');
