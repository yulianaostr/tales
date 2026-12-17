import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const pub=new URL('../public/',import.meta.url);
test('100 unique complete mini stories, age range and two 15-minute literary stories',()=>{
const stories=runInNewContext(readFileSync(new URL('new-stories.js',pub),'utf8')+';newStories');
assert.equal(stories.length,100);assert.equal(new Set(stories.map(s=>s.title)).size,100);assert.ok(stories.some(s=>s.age==='1–3'));assert.ok(stories.some(s=>s.age==='14+'));
assert.equal(stories.filter(s=>s.minutes>=14).length,2);
for(const s of stories){assert.ok(s.frames.length>=3);assert.ok(existsSync(new URL(s.cover,pub)));for(const f of s.frames){assert.ok(f.text.trim().length>20);assert.ok(existsSync(new URL(f.image,pub)))}}
});
test('five original series, 20 planned books in each, six actual books with linked chapter art',()=>{
const data=runInNewContext(readFileSync(new URL('series-data.js',pub),'utf8')+';({seriesPlan,seriesStories})');
assert.equal(data.seriesPlan.length,5);assert.equal(data.seriesStories.length,6);
for(const s of data.seriesPlan){assert.equal(s.titles.length,20);const b=data.seriesStories.find(b=>b.seriesId===s.id);assert.equal(b.volume,1);assert.equal(b.frames.length,8);assert.ok(b.minutes>=13&&b.minutes<=16);assert.equal(new Set(b.frames.map(f=>f.image)).size,4);for(const f of b.frames)assert.ok(existsSync(new URL(f.image,pub)))}
const second=data.seriesStories.find(b=>b.seriesId==='star-cartographers'&&b.volume===2);assert.ok(second);assert.equal(second.frames.length,8);assert.ok(second.minutes>=13&&second.minutes<=16);assert.equal(new Set(second.frames.map(f=>f.image)).size,4);for(const f of second.frames)assert.ok(existsSync(new URL(f.image,pub)));
const html=readFileSync(new URL('index.html',pub),'utf8');assert.match(html,/id="ageFilter"/);assert.match(html,/href="\/series"/);assert.match(html,/series-data\.js/);
});
