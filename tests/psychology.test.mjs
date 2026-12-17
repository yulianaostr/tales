import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const pub=new URL('../public/',import.meta.url);
test('five psychology and growth fairy tales have original chapters, 4 images, age tags and optional reflection',()=>{
 const stories=runInNewContext(readFileSync(new URL('psychology-stories.js',pub),'utf8')+';psychologyStories');
 assert.equal(stories.length,5);assert.equal(new Set(stories.map(s=>s.theme)).size,5);
 for(const s of stories){
 assert.equal(s.category,'Психология и рост');assert.equal(s.frames.length,4);assert.equal(s.discussion.length,3);assert.ok(s.minutes>=5&&s.minutes<=6);assert.ok(s.frames.reduce((n,f)=>n+f.text.split(/\s+/).length,0)>350);
 assert.equal(new Set(s.frames.map(f=>f.image)).size,4);for(const f of s.frames)assert.ok(existsSync(new URL(f.image,pub)));
 }
 const html=readFileSync(new URL('index.html',pub),'utf8');const app=readFileSync(new URL('app.js',pub),'utf8');const sw=readFileSync(new URL('sw.js',pub),'utf8');
 assert.match(html,/id="reflection" hidden/);assert.match(html,/psychology-stories\.js/);assert.match(app,/current\.discussion/);assert.match(app,/\.\.\.psychologyStories/);assert.match(sw,/psychology-stories\.js/);
});
