import assert from 'node:assert/strict';
import fs from 'node:fs';
import reader from '../assets/reader-action.js';
import insights from './video-insights.cjs';
const {attachVideoInsights,evidenceFor}=insights;
const time='2026-12-22T10:00:00Z',now=Date.parse(time);
const anchor='動画生成ツールのDemo 4.5で写真の一部を動かす方法を実演します。';
const example={focus:'Demo 4.5',anchor,summary:'Demo 4.5の実演では、写真の中から一部分を指定して動かす手順を紹介しています。'};
const v={content_type:'expert_video',video_id:'abcdEFGH123',source_url:'https://www.youtube.com/watch?v=abcdEFGH123',
  official_description:anchor,source_name:'例',source_date_status:'published',source_published_at:time,source_trust:'trusted_host'};
for(const patch of [{official_description:''},{source_url:'https://example.org/'},{source_trust:'unknown'},{source_date_status:'unknown'}])
  assert.equal(evidenceFor({...v,...patch},example),undefined);
assert.equal(evidenceFor(v,{...example,summary:example.summary+'500倍です。'}),undefined);
assert.equal(evidenceFor(v,{...example,anchor:anchor+'架空の発言'}),undefined);
v.video_report=evidenceFor(v,example);
assert.ok(v.video_report&&!v.video_report.anchor);
const news={content_type:'article',article_id:'test',source_published_at:time,title:'Demo 4.5の新機能',detail:'Demo 4.5が公開されました。'};
const items=[v,{...news,title:'Demo 4.50'},{...news,title:'Demo 4.5 Pro'},{...news},{...news,article_id:'test2'}];
attachVideoInsights(items,{},now);
assert.deepEqual(items.map(i=>!!i.video_insight),[false,false,false,true,false]);
const snapshot=JSON.stringify(items);
attachVideoInsights(items,{},now+1);
assert.equal(JSON.stringify(items),snapshot);
assert.equal(attachVideoInsights([v,{...news}],{},now+11*86400000)[1].video_insight,undefined);
assert.equal(attachVideoInsights([v,{...news}],{test:{title:'訂正'}},now)[1].video_insight,undefined);
assert.equal(reader.videoInsight({...items[3].video_insight,id:'evil/<script>'}),null);
assert.match(reader.videoInsight(items[3].video_insight).html,/説明欄/);
const data=JSON.parse(fs.readFileSync('data.json','utf8'));
for(const item of data.filter(x=>x.video_insight)){
  const note=reader.videoInsight(item.video_insight);
  const html=fs.readFileSync('articles/'+item.article_id+'/index.html','utf8');
  assert.ok(note&&html.includes(note.html)&&html.indexOf(note.html)>html.indexOf('<p>'));
  assert.ok(html.indexOf(note.html)<html.indexOf('<footer'));
  assert.equal(html.split('href="'+note.link.href.replaceAll('&','&amp;')+'"').length,2);
  assert.ok(!item.home_video_selected_at);
}
console.log('Video reporting: attribution, evidence, edition separation, matching, article links OK');
