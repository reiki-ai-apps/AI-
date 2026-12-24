import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ready,decide} from './visual-release-gate.mjs';
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const actual=read('home-edition.json'),feed=read('data.json'),queue=read('home-image-queue.json');
if(ready(actual,feed,queue)){
  const [first,second]=actual.article_ids.map(id=>feed.find(it=>it.article_id===id));
  const copy=Buffer.from(first.home_image_backup.svg,'base64').toString()
    .replace(/<text[^>]*>.*?<\/text>/g,'<text>社名だけ変更</text>').replace(/#[0-9a-f]{6}/ig,'#ffeedd')
    .replace(/data-layout="[^"]*"/,'data-layout="renamed"');
  second.home_image_backup.svg=Buffer.from(copy).toString('base64');
  assert.ok(!ready(actual,feed,queue),'Renamed or recolored artwork is not a different image');
}
const ids=['a','b','c','d','e'], e={edition_day_jst:'today',article_ids:ids}, q={edition:'today',total:5,pending:[]};
const items=ids.map((article_id,i)=>({article_id,home_top_rank:i+1,url:article_id})),v=x=>({url:x.url,kind:'photo'});
const mix=n=>x=>({...v(x),kind:x.home_top_rank<=n?'diagram':'photo'});
assert.ok(ready(e,items,q,mix(1)));
for(const n of [2,3,4,5])assert.ok(!ready(e,items,{...q,photo_mix:{photos:10}},mix(n)));
assert.ok(!ready(e,items,q,x=>({...v(x),kind:'editorial'})));
assert.ok(ready(e,items.map(x=>({...x,editorial_photo_style:'photorealistic'})),q,x=>({...v(x),kind:'editorial'})));
assert.ok(ready(e,items,q,v));
for(const count of [0,1,4])assert.ok(!ready({...e,article_ids:ids.slice(0,count)},items,q,v));
assert.ok(!ready(e,items,{...q,pending:[{article_id:'e'}]},v));
assert.ok(!ready(e,items,q,x=>x.article_id==='e'?null:v(x)));
assert.ok(!ready(e,items,q,()=>({url:'copy'})));
assert.ok(!ready(e,items,{...q,edition:'yesterday'},v));
const workflow=fs.readFileSync(new URL('../.github/workflows/update.yml',import.meta.url),'utf8');
const publish=workflow.split('- name: persist validated public data')[1];
assert.match(publish,/if: steps\.visual_release\.outputs\.ready == 'true' && success\(\)/);
assert.match(workflow,/if: steps\.visual_release\.outputs\.ready == 'false'\s+uses: actions\/upload-artifact@/);
assert.ok(workflow.indexOf('node scripts/prepare-home-visuals.mjs')<workflow.indexOf('node scripts/visual-release-gate.mjs --stage'));
console.log('Atomic edition: five required, no missing, duplicate or outdated assets');
const day='2026-12-07',ed={...e,edition_day_jst:day},queued={...q,edition:day,pending:[{article_id:'e'}]},prior={edition_day_jst:'2026-12-06',home_content_changed_at:'2026-12-06T10:00:00Z'};
const partial=x=>x.article_id==='e'?null:v(x),early=Date.parse(day+'T06:00:00+09:00'),late=early+3*3600000;
assert.equal(decide(ed,items,queued,prior,early,partial),false);
assert.equal(decide(ed,items,queued,prior,late,partial),false);
assert.equal(decide(ed,items,queued,{...prior,home_content_changed_at:'2026-12-01T00:00:00Z'},late,partial),false);
const full={...queued,pending:[]};
assert.ok(decide(ed,items,full,prior,early,v));
assert.ok(!decide(ed,items,full,prior,late,partial));
assert.ok(!decide(ed,items,full,{...prior,home_shown_days:{a:'2026-12-01'}},late,v));
assert.ok(!decide(ed,items,full,{...prior,article_ids:['b']},late,v));
assert.equal(decide(ed,items,queued,{...prior,article_ids:['b']},late,partial),false);
assert.equal(decide(ed,items,queued,prior,late,x=>x.article_id==='e'?null:{url:'duplicate'}),false);
