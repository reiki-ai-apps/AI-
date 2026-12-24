import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {articleVisual}=require('./source-image.cjs');
const {sceneFor}=require('./photo-scenes.cjs');
const meeting=sceneFor({title:'AIで会議の議事録を作成'});
assert.ok(meeting.matches('File:Team_video_conference_2024.jpg'));
for(const name of ['Video_conference_logo.jpg','AI_generated_video_conference.jpeg','Video_conference_diagram.jpg','Cat.jpg','Video_conference.png'])
  assert.ok(!meeting.matches(name));
assert.equal(sceneFor({title:'今週のAIニュース'}),undefined);
const {REVIEW_VERSION,relevantCommonsImage,exactPhoto}=require('./article-image-policy.cjs');
const pixel={title:'Google、Pixel 10を発表'};
const cc='https://creativecommons.org/licenses/by/4.0/';
const names=['Google_office.jpg','Google_Pixel_100.jpg','Google_Pixel_10_illustration.jpg','Google_Pixel_10.jpg'];
const eligible=names.filter(name=>exactPhoto(pixel,'https://commons.wikimedia.org/wiki/File:'+name,cc));
assert.deepEqual(eligible,['Google_Pixel_10.jpg']);
assert.equal(exactPhoto(pixel,'https://commons.wikimedia.org/wiki/File:Google_Pixel_10.jpg',''),false);
const appHtml=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const firstImport=appHtml.slice(appHtml.indexOf('const ex=(it.raw_excerpt||it.summary||\'\').toString();'),appHtml.indexOf('added++;',appHtml.indexOf('const ex=(it.raw_excerpt||it.summary||\'\').toString();')));
for(const field of ['source_image_url','source_image_page_url','editorial_image_url','editorial_image_alt','commons_image_url','commons_image_page_url','commons_image_credit','commons_image_subject','commons_image_review_version']){
  assert.match(firstImport,new RegExp(`${field}:`),`first-time article import retains ${field}`);
}
function audit(items,edition){
  const byId=new Map(items.map(item=>[item.article_id,item]));
  const seen=new Map();
  let covered=0;
  const selectedIds=edition.article_ids||[];
  assert.deepEqual(items.filter(item=>Number(item.home_top_rank)>0).sort((a,b)=>a.home_top_rank-b.home_top_rank)
    .map(item=>item.article_id),selectedIds,'visible home ranks match the selected edition');
  for(const id of selectedIds){
    const item=byId.get(id);
    assert.ok(item,`home article exists: ${id}`);
    if(item.commons_image_url){
      assert.equal(item.commons_image_review_version,REVIEW_VERSION,`Commons photo reviewed: ${id}`);
      assert.ok(relevantCommonsImage(item,item.commons_image_page_url),`Commons photo matches article: ${id}`);
    }
    const visual=articleVisual(item,items);
    if(!visual)continue;
    covered++;
    const prior=seen.get(visual.url);
    assert.ok(!prior||prior===item.source_url,`image reused across different home stories: ${id} and ${prior}`);
    seen.set(visual.url,item.source_url);
  }
  return {covered,total:selectedIds.length};
}

// Non-empty fixtures keep the quality gate meaningful even on a NO_NEW_STORIES day.
const sourceFixture={article_id:'article_fixture_source',home_top_rank:1,content_type:'article',
  source_url:'https://openai.com/index/fixture',source_image_page_url:'https://openai.com/index/fixture',
  source_image_url:'https://cdn.openai.com/fixture-photo.jpg'};
const editorialId='article_c79b90537d390e19bfc0';
const editorialFixture={article_id:editorialId,home_top_rank:2,content_type:'article',
  editorial_image_url:`assets/story-photos/${editorialId}.png`};
assert.deepEqual(audit([sourceFixture,editorialFixture],{article_ids:[sourceFixture.article_id,editorialId]}),
  {covered:2,total:2},'two distinct story images render on a populated home');
assert.deepEqual(audit([{...editorialFixture,home_top_rank:1},{...sourceFixture,home_top_rank:2}],
  {article_ids:[editorialId,sourceFixture.article_id]}),{covered:2,total:2},'rotation keeps image/article binding');
assert.throws(()=>audit([sourceFixture],{article_ids:[sourceFixture.article_id,'article_missing']}),
  /visible home ranks/,'a removed article cannot remain in the selection checkpoint');
assert.throws(()=>audit([{...sourceFixture,home_top_rank:2},{...editorialFixture,home_top_rank:1}],
  {article_ids:[sourceFixture.article_id,editorialId]}),/visible home ranks/,'a populated home cannot retain the wrong rank order');
const copiedImageFixture={article_id:'article_fixture_copy',home_top_rank:2,content_type:'article',
  source_url:'https://openai.com/index/other-story',source_image_page_url:'https://openai.com/index/other-story',
  source_image_url:sourceFixture.source_image_url};
assert.deepEqual(audit([sourceFixture,copiedImageFixture],
  {article_ids:[sourceFixture.article_id,copiedImageFixture.article_id]}),
  {covered:0,total:2},'the same publisher photo is not credited as two distinct story images');
assert.deepEqual(audit([], {article_ids:[]}),{covered:0,total:0},'empty selection is recognized, not counted as image coverage');
assert.throws(()=>audit([{...sourceFixture,home_top_rank:5}],{article_ids:[]}),
  /visible home ranks/,'stale rank cannot masquerade as a selected story');
const runwayFixture={article_id:'article_fixture_runway',home_top_rank:1,primary_entity:'Runway',
  title:'RunwayのCEOがAI動画について発言',commons_image_url:'https://upload.wikimedia.org/example.jpg',
  commons_image_page_url:'https://commons.wikimedia.org/wiki/File:Brussels_Airport_Runway_25_R.jpg',
  commons_image_subject:'Runway AI',commons_image_review_version:REVIEW_VERSION};
assert.throws(()=>audit([runwayFixture],{article_ids:[runwayFixture.article_id]}),
  /Commons photo matches article/,'airport photograph is not an image of Runway AI');

const items=JSON.parse(fs.readFileSync(new URL('../data.json',import.meta.url),'utf8'));
const edition=JSON.parse(fs.readFileSync(new URL('../home-edition.json',import.meta.url),'utf8'));
const {covered,total}=audit(items,edition);
assert.equal(total,5,'Exactly five ranked headlines required');
assert.equal(covered,5,'Refusing to publish a text-only headline');
const fingerprints=new Set();
for(const id of edition.article_ids){
  const item=items.find(x=>x.article_id===id);
  const visual=articleVisual(item,items);
  const url=new URL(visual.url);
  assert.equal(url.origin,'https://reiki-ai-apps.github.io');
  assert.ok(url.pathname.startsWith('/AI-/assets/'));
  const bytes=fs.readFileSync(new URL('..'+url.pathname.slice(4),import.meta.url));
  assert.ok(bytes.length>100&&visual.alt&&item.home_image_backup?.svg,'Missing caption, bytes or offline visual: '+id);
  if(['photo','editorial'].includes(visual.kind))
    assert.match(item.home_image_backup.jpeg||'',/^\/9j\//,'Missing offline thumbnail; run check-visible-images.cjs --repair: '+id);
  const hash=createHash('sha256').update(bytes).digest('hex');
  assert.ok(!fingerprints.has(hash),'Duplicated file contents: '+id);
  fingerprints.add(hash);
}
console.log(`Home imagery: ${covered}/${total} distinct visuals`);
const queued=JSON.parse(fs.readFileSync(new URL('../home-image-queue.json',import.meta.url),'utf8')).pending;
assert.deepEqual(queued.map(x=>x.article_id).sort(),edition.article_ids.filter(id=>!articleVisual(items.find(x=>x.article_id===id),items)).sort(),'Missing visuals must be queued for sourcing, never disguised with headline cards');
if(!total)console.warn('::warning::No selected home stories; imagery coverage cannot be evaluated for this edition.');
