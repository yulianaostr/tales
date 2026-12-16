import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const pub=new URL('../public/',import.meta.url);
test('living collection: 10 original stories, four GIFs each with static alternatives',()=>{
 const stories=runInNewContext(readFileSync(new URL('animated-stories.js',pub),'utf8')+';animatedStories');
 assert.equal(stories.length,10);
 assert.equal(new Set(stories.map(s=>s.id)).size,10);
 const gifs=new Set();
 for(const story of stories){
  assert.equal(story.animated,true);assert.equal(story.frames.length,4);assert.ok(story.minutes>=3);assert.ok(existsSync(new URL(story.cover,pub)));
  for(const f of story.frames){assert.ok(f.text.length>250);assert.match(f.image,/\.gif\?v=2$/);assert.ok(existsSync(new URL(f.still,pub)));const data=readFileSync(new URL(f.image,pub));assert.equal(data.subarray(0,6).toString(),'GIF89a');assert.ok(data.includes(Buffer.from('NETSCAPE2.0')));gifs.add(f.image)}
 }
 assert.equal(gifs.size,40);
 const html=readFileSync(new URL('index.html',pub),'utf8'),js=readFileSync(new URL('app.js',pub),'utf8'),sw=readFileSync(new URL('sw.js',pub),'utf8');
 assert.match(html,/animated-stories\.js/);assert.match(js,/Живые сказки/);assert.match(js,/motionPaused&&f\.still/);assert.match(sw,/animated-stories/);
});
