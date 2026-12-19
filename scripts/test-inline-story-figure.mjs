import assert from 'node:assert/strict';
import {figure} from './inline-story-figure.mjs';
import {storyMap,structure} from './story-map.mjs';
const used=new Set(),old=new Set();
for(let day=0;day<2;day++){
  used.clear();
  for(let i=0;i<5;i++){
    const art=storyMap({title:'同じ分野の新モデル'+i,primary_entity:'会社'+i,published_at:'2026-12-19T10:0'+i+':00Z'},used,old);
    assert.ok(art);
    const key=structure(art.svg);
    assert.ok(!old.has(key));
    assert.equal(structure(art.svg.replaceAll('会社','別の社名').replace(/#[0-9a-f]{6}/gi,'#aa33ee')),key);
    old.add(key);
  }
  assert.equal(used.size,5);
}
const maps=['音声会話の改善','コードの生成','安全性の調査','画像の検索','アプリの競争規制'].map(story_subject=>storyMap({story_subject,primary_entity:'Test',title:'更新'}));
assert.equal(new Set(maps.map(f=>f.svg)).size,5);
assert.ok(maps.every(f=>f.alt&&f.svg.includes('<path')));
assert.doesNotMatch(storyMap({title:'<script>alert(1)</script>'}).svg,/<script/i);
assert.equal(figure({title:'新モデル発表',change_summary:'新しい機能を公開'}),null);
assert.equal(figure({change_summary:'普及率が180%から20%',source_url:'https://example.com'}),null);
const comparative=figure({change_summary:'採用率が20%から40%に',source_url:'https://example.com'});
assert.ok(comparative.svg.includes('width="37"')&&comparative.svg.includes('width="74"'));
for(const id of ['418c3536618690cdcc3a','880675788118eb74a6e7','0cb30114c7f8c7eada0b']){
 const f=figure({article_id:'article_'+id});assert.ok(f.source.startsWith('https://')&&f.alt&&f.svg.includes('viewBox'));
}
