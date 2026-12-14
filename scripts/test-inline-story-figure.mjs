import assert from 'node:assert/strict';
import {figure} from './inline-story-figure.mjs';
const sample={article_id:'article_fixture_today',title:'新しい動画検索',change_summary:'音声から関連シーンを検索',primary_entity:'A&B',source_url:'https://example.org/story'};
const a=figure(sample);
assert.equal(a.svg,figure(sample).svg);
assert.ok(a.svg.includes('A&amp;B')&&a.svg.includes(sample.change_summary));
assert.ok(!figure({...sample,change_summary:'<script>x</script>'}).svg.includes('<script>'));
assert.notEqual(a.svg,figure({...sample,title:'新しい開発環境',change_summary:'新しいコードに対応'}).svg);
assert.throws(()=>figure({...sample,title:''}));
