import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('ten extended illustrated stories, valid chapters, unique titles and existing assets',()=>{
 const stories=runInNewContext(readFileSync('public/long-stories.js','utf8')+';longStories');
 assert.equal(stories.length,10);
 assert.equal(new Set(stories.map(s=>s.id)).size,10);
 for(const story of stories){
  assert.equal(story.frames.length,6);
  assert.ok(story.minutes>=5&&story.minutes<=10);
  const words=story.frames.reduce((n,f)=>n+f.text.trim().split(/\s+/).length,0);
  assert.ok(words>=540,story.id+' only '+words);
  const images=new Set(story.frames.map(f=>f.image));
  assert.ok(images.size>=4);
  for(const f of story.frames){assert.ok(f.title&&f.text);assert.ok(existsSync('public/'+f.image),f.image);assert.ok(f.text.split(/\s+/).length<150,story.id+' page too long')}
 }
});
test('three original mini stories for older children with six unique pictures each',()=>{
 const stories=runInNewContext(readFileSync('public/teen-stories.js','utf8')+';teenStories');
 assert.equal(stories.length,3);
 for(const story of stories){
  assert.ok(story.teen&&story.long);
  assert.equal(story.frames.length,10);
  assert.ok(story.minutes>=10&&story.minutes<=15);
  assert.equal(new Set(story.frames.map(f=>f.image)).size,6);
  assert.ok(story.frames.reduce((n,f)=>n+f.text.trim().split(/\s+/).length,0)>1100);
  for(const f of story.frames){assert.ok(f.title&&f.text);assert.ok(existsSync('public/'+f.image),f.image);assert.ok(f.text.split(/\s+/).length<160,story.id+' page too long')}
 }
});
