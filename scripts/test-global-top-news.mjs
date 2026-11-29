import fs from "node:fs";
import vm from 'node:vm';
import assert from 'node:assert/strict';

const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const update=fs.readFileSync(new URL("../update.js",import.meta.url),"utf8");
const data=JSON.parse(fs.readFileSync(new URL("../data.json",import.meta.url),"utf8"));
const edition=JSON.parse(fs.readFileSync(new URL("../home-edition.json",import.meta.url),"utf8"));

for(const marker of [
  'name: "AI業界・経営重要速報"',
  'return "leadership"',
  '["policy","security","frontier","semiconductor","leadership"]',
  "主要AI企業・研究所のCEO交代"
]){
  if(!update.includes(marker))throw new Error(`industry-wide research safeguard missing: ${marker}`);
}
const industryBoost=Number(update.match(/if\(item\.tool==="AI業界・経営重要速報"\)score\+=(\d+)/)?.[1]);
const practicalBoost=Number(update.match(/if\(item\.tool==="AIツール・新機能"\|\|item\.tool==="AIツール・実践"\)score\+=(\d+)/)?.[1]);
if(!(industryBoost>0&&practicalBoost>industryBoost))throw new Error("業界速報を残しつつ実用ツールを優先する加点がありません");
const helpers=html.slice(html.indexOf('function readerKind('),html.indexOf('function readerHeadlineRow('));
const order=vm.runInNewContext(helpers+';readerEdition');
const economy={title:'企業の資金調達'},tool={title:'画像編集の具体的な使い方',home_score_breakdown:{tool_evolution:24}};
const outage={title:'サービスに大規模障害',rank:'S'};
const issueResolved={...outage,title:'大規模障害から復旧'};
const source=[economy,tool];
assert.equal(order(source)[0],tool);
assert.equal(source[0],economy);
assert.equal(order([economy,tool,outage])[0],outage);
assert.equal(order([issueResolved,tool])[0],tool);
assert.equal(order([economy])[0],economy);
assert.equal(order([]).length,0);
const topic=vm.runInNewContext(helpers+';readerTopic');
for(const [title,expected] of [
  ['欧州債券発行額が過去最高','債券市場'],['NVIDIAチップ調達契約を取り消し','半導体'],
  ['米裁判所、AI法案への異議を審理','裁判'],['企業の資金調達が完了','資金調達'],
  ['最新のAIニュース','']
])assert.equal(topic({title}),expected);
assert.equal(topic(tool),'使い方');
const row=vm.runInNewContext(html.slice(html.indexOf('function readerHeadlineRow('),html.indexOf('function homeTopUpdates('))+';readerHeadlineRow',
  {articleVisual:()=>null,readerTopic:topic,esc:String,homeOriginBadge:()=>'本日掲載',readProofBadge:()=>'既読',publicArticleUrl:()=>'/detail'});
assert.doesNotMatch(row({id:'test',title:'一般の話題'}),/reader-label|AIニュース/);
assert.match(row({id:'test',title:'一般の話題'}),/本日掲載 既読/);
const shelf=vm.runInNewContext(html.slice(html.indexOf('function homeReadingShelf('),html.indexOf('function homeTopUpdates('))+';homeReadingShelf',
  {isExpertVideo:u=>u.content_type==='expert_video'});
const now=Date.parse('2026-11-21T01:00:00Z');
const pool=Array.from({length:32},(_,i)=>({article_id:'article_'+i,title:'記事'+i,in_public_feed:true,source_date_status:'published',source_published_at:new Date(now-i*3600000).toISOString()}));
const picked={...pool[3],home_top_rank:1,home_top_origin:'new'};
const shelfResult=shelf([picked],[...pool,{...pool[0],article_id:'dup'}, {...pool[1],in_public_feed:false,title:'private'}],now);
assert.equal(shelfResult.main[0],picked);
assert.equal(shelfResult.main.length,5);assert.equal(shelfResult.others.length,20);
const combined=[...shelfResult.main,...shelfResult.others];
assert.equal(new Set(combined.map(u=>u.title)).size,25);
assert.ok(combined.slice(1).every(u=>u.home_display_date));
assert.equal(combined.find(u=>u.article_id==='article_11').home_display_date,'11/20 公開');
assert.equal(shelf([],pool,now).main.length,5);
assert.equal(shelf([],[{...pool[1],content_type:'expert_video'},{...pool[0],in_public_feed:false}],now).main.length,0);

for(const marker of [
  "const selected=getUpdates().filter(item=>!isExpertVideo(item)&&Number(item.home_top_rank)>=1",
  "const {main:list,others}=homeReadingShelf(homeTopUpdates(),articleUpdates);",
  "今回の新着${newCount?` ${newCount}件`:''}を話題性・重要性で審査",
  "前の日までに載せていない記事から選定",
  "const feedList=cover?list.filter(item=>item.id!==cover.id).slice(0,4):list.slice(0,5)",
  "const nextId=String(homeReadingShelf(homeTopUpdates(),getUpdates()).main[0]?.id||'')"
]){
  if(!html.includes(marker))throw new Error(`global top-five contract missing: ${marker}`);
}

if(!/selected\.has\(u\.tool_id\)\|\|rankFromImportance\(u\.importance\)==='S'/.test(html)){
  throw new Error("S-ranked industry news can still disappear from the themed archive state");
}

const selected=data.filter(item=>Number(item.home_top_rank)>0).sort((a,b)=>a.home_top_rank-b.home_top_rank);
// 2026-10-25: 前の日の記事を出さないため、足りない日は3件未満になってよい。その代わり異常として必ず知らせる。
if(selected.length>5)throw new Error(`home edition must contain at most 5 stories, got ${selected.length}`);
if(selected.length<3&&!(edition.update_health==="DEGRADED"&&(edition.update_health_reasons||[]).some(reason=>reason.includes("前の日と重ならない")))){
  throw new Error(`home edition has ${selected.length} stories without a DEGRADED no-repeat warning`);
}
if((edition.repeated_from_previous_day_ids||[]).length)throw new Error("home edition repeats a previous-day article");
if(new Set(selected.map(item=>item.article_id)).size!==selected.length)throw new Error("home edition contains duplicate article IDs");
if(selected.some((item,index)=>item.home_top_rank!==index+1))throw new Error("home edition ranks are not consecutive from 1");
if(JSON.stringify(selected.map(item=>item.article_id))!==JSON.stringify(edition.article_ids)){
  throw new Error("published top-five order differs from the edition checkpoint");
}
if(selected.some(item=>!item.home_selected_at||!item.home_window_start||!item.home_window_end)){
  throw new Error("a selected story is missing its auditable edition window");
}
if(selected.some(item=>!["new","same_day","first_time"].includes(item.home_top_origin))){
  throw new Error("a selected story is missing its new/same_day/first_time label (no previous-day carryover)");
}
if(selected.some(item=>item.content_type==="expert_video")){
  throw new Error("expert videos must never consume an article top-five slot");
}

for(const marker of [
  'const TOP_STORY_REFRESH_MS=5*60000',
  'window.setInterval(refreshTopStoryIfNeeded,TOP_STORY_REFRESH_MS)',
  "document.addEventListener('visibilitychange',refreshTopStoryIfNeeded)",
  "activeTopStoryId=String(cover?.id||'')",
  'const RESYNC_STALE_MS=5*60000',
  'window.setInterval(resyncIfStale,5*60000)'
]){
  if(!html.includes(marker))throw new Error(`periodic edition refresh safeguard missing: ${marker}`);
}

console.log(`Global top-five selection and industry leadership coverage passed. Current #1: ${selected[0]?.title||'なし（前の日と重ならない記事が無い日）'}`);
