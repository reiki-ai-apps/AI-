import fs from "node:fs";
import path from "node:path";
import {articleParagraphs,readerCss,readingPage,upgradeArchivedReader} from "./article-reader.mjs";
import readerAction from "../assets/reader-action.js";
import {articleWithMemo} from "./article-clipping.mjs";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {sourceImage,editorialImage,commonsImage,articleVisual}=require('./source-image.cjs');
const {mergePublicArchive}=require('./public-archive.cjs');
const {isToolEvolutionCandidate}=require('./home-edition.cjs');

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const reviewed=require('./verified-reader-facts.json');
const {attachVideoInsights}=require('./video-insights.cjs');
const original=JSON.parse(fs.readFileSync(path.join(root,"data.json"),"utf8"));
const data=original.map(item=>{const f=reviewed[item.article_id];return f?{...item,...(f.excerpt?{raw_excerpt:f.excerpt}:{}),title:f.title,change_summary:f.answer,impact_summary:f.impact,detail:f.detail||item.detail,action_suggestion:f.next||item.action_suggestion||'利用する前に、情報元の対象範囲と前提条件を確認してください。',context_source_url:f.url,context_source_name:f.source}:item});
const beforeInsights=JSON.stringify(original);
attachVideoInsights(data,reviewed);
if(beforeInsights!==JSON.stringify(data))fs.writeFileSync(path.join(root,'data.json'),JSON.stringify(data,null,2)+'\n');
const baseUrl="https://reiki-ai-apps.github.io/AI-/";
const outRoot=path.join(root,"articles");
const archiveRoot=path.join(root,"archive");
const topicsRoot=path.join(root,"topics");
const manifestPath=path.join(root,"public-article-archive.json");

function esc(value){
  return String(value??"").replace(/[&<>\"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
}
function clean(value,max=220){
  return String(value??"").replace(/\s+/g," ").trim().slice(0,max);
}
function searchDescription(item,expertVideo){
  const text=clean([item.change_summary,item.impact_summary].filter(Boolean).join(" ")||item.easy_summary||item.raw_excerpt||item.detail,400);
  if(!text)return expertVideo?"AI進化レーダーが動画で学べることと背景を整理した解説です。":"AI進化レーダーが重要度と仕事への影響を整理したAIニュースです。";
  if(text.length<=180)return text;
  const sentenceEnd=text.lastIndexOf("。",180);
  return sentenceEnd>=60?text.slice(0,sentenceEnd+1):text.slice(0,179)+"…";
}
function safeHttpUrl(value){
  try{
    const url=new URL(String(value||""));
    return ["http:","https:"].includes(url.protocol)?url.toString():"";
  }catch(_error){return "";}
}
function safeId(item){
  const value=String(item.article_id||item.id||"").trim();
  return /^[A-Za-z0-9_-]{8,100}$/.test(value)?value:"";
}
function isoDate(value){
  const date=new Date(value||"");
  return Number.isFinite(date.getTime())?date.toISOString():"";
}
function displayDate(value){
  const date=new Date(value||"");
  return Number.isFinite(date.getTime())?new Intl.DateTimeFormat("ja-JP",{dateStyle:"long",timeStyle:"short",timeZone:"Asia/Tokyo"}).format(date):"掲載日確認中";
}
const TOPICS=[
  {slug:"ai-tools",title:"生成AI・AIツールの新機能と使い方",description:"ChatGPT、Claude、Geminiなど生成AIツールの新機能、更新、具体的な使い方を確認できる記事をまとめました。",intro:"何が新しくなり、どんな場面で役立つのかを、情報元を示した記事から確認できます。",match:entry=>entry.categories.includes("AIツール・モデル")&&entry.tool_evolution===true},
  {slug:"image-video-ai",title:"画像生成AI・動画生成AIの最新情報",description:"画像生成AI、動画生成AI、Canvaなどの編集ツールの新機能と利用条件を確認できる記事をまとめました。",intro:"画像や動画の作り方がどう変わったか、使える条件や注意点も含めて比較できます。",match:entry=>entry.categories.includes("画像・動画生成")},
  {slug:"ai-safety",title:"生成AIの安全性・規制・著作権ニュース",description:"生成AIの安全性、情報漏えい、規制、著作権に関する動きを、仕事で使う人向けに整理した記事をまとめました。",intro:"新しいルールやリスクを、確定した事実と検討中の内容を分けて確認できます。",match:entry=>entry.categories.some(category=>["セキュリティ","規制・法務"].includes(category))}
];
function archiveEntry(item,id){
  return {
    id,title:clean(item.title,120),description:searchDescription(item,String(item.content_type||"")==="expert_video"),
    published:isoDate(item.editorial_published_at||item.source_published_at||item.published_at||item.fetched_at),
    lastmod:isoDate(item.video_insight?.checked_at||item.editorial_published_at||item.source_updated_at||item.source_published_at||item.published_at),
    categories:(item.related_categories||[]).map(value=>clean(value,50)).slice(0,3),
    event_type:clean(item.event_type,30),tool_evolution:isToolEvolutionCandidate(item),content_type:clean(item.content_type,30),source_url:safeHttpUrl(item.source_url)
  };
}
function pageUrl(id){return `${baseUrl}articles/${encodeURIComponent(id)}/`;}
function seoShell({title,description,canonical,body}){
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | AI進化レーダー</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${canonical}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${canonical}"><style>:root{color-scheme:dark;font-family:system-ui,"Noto Sans JP",sans-serif;background:#050a14;color:#eef6ff}*{box-sizing:border-box}body{margin:0;background:#050a14}main{max-width:900px;margin:auto;padding:22px 16px 80px}a{color:#85e7eb}h1{font-size:clamp(26px,5vw,40px);line-height:1.4}p{line-height:1.8;color:#bed0df}.links{display:grid;gap:10px;margin-top:25px}.links a{display:block;padding:14px 16px;border:1px solid #255065;border-radius:12px;background:#0b1b2c;text-decoration:none}.links strong{display:block;color:#e9faff}.links span{display:block;margin-top:6px;font-size:13px;color:#a8bdcc;line-height:1.6}.crumb{font-size:14px;margin-bottom:26px}.date{font-size:12px;color:#a8bdcc}.intro{padding:18px;border-left:3px solid #66dce5;background:#0b1b2c;border-radius:0 10px 10px 0}</style><script defer src="${baseUrl}assets/visitor-tracker.js"></script></head><body><main>${body}</main></body></html>`;
}
function page(item,id,next,peers=[],topic=null){
  const expertVideo=String(item.content_type||"").toLowerCase()==="expert_video";
  const sourceUrl=safeHttpUrl(item.source_url);
  const canonical=`${baseUrl}articles/${encodeURIComponent(id)}/`;

  const title=clean(item.title,120)||"AI重要ニュース";

  const description=searchDescription(item,expertVideo);
  const published=isoDate(item.editorial_published_at||item.source_published_at||item.published_at||item.fetched_at);
  const updated=item.editorial_published_at?published:isoDate(item.source_updated_at||item.source_published_at||item.published_at);
  const visual=articleVisual(item,peers);
  const image=visual?.url||'';
  const articleLd={
    "@type":expertVideo?"Article":"NewsArticle",
    "@id":`${canonical}#article`,
    headline:title,
    about:expertVideo&&item.expert_name?{"@type":"Person",name:clean(item.expert_name,80)}:undefined,
    description,
    image:image?[image]:undefined,
    datePublished:published||undefined,
    dateModified:isoDate(item.video_insight?.checked_at)||updated||published||undefined,
    mainEntityOfPage:canonical,
    author:{"@type":"Organization",name:"KIZASHI",url:baseUrl},
    publisher:{"@type":"Organization",name:"KIZASHI",url:baseUrl,logo:{"@type":"ImageObject",url:`${baseUrl}assets/ai-radar-icon-512.png`}}
  };
  Object.keys(articleLd).forEach(key=>articleLd[key]===undefined&&delete articleLd[key]);
  const jsonLd={"@context":"https://schema.org","@graph":[articleLd,{
    "@type":"BreadcrumbList",
    itemListElement:[
      {"@type":"ListItem",position:1,name:"AI進化レーダー",item:baseUrl},
      ...(topic?[{"@type":"ListItem",position:2,name:topic.title,item:`${baseUrl}topics/${topic.slug}/`}]:[]),
      {"@type":"ListItem",position:topic?3:2,name:title,item:canonical}
    ]
  }]};
  const note=readerAction.videoInsight(item.video_insight);
  const parts=articleParagraphs(item),body=parts.map(text=>'<p>'+esc(text)+'</p>').join('')+(note?.html||'');
  const evidence=safeHttpUrl(item.context_source_url);
  const links=[{href:sourceUrl,label:item.source_name||(expertVideo?'元の動画':'元の記事')},{href:evidence,label:item.context_source_name||'補足資料'}];
  if(note){
    if(evidence==='https://www.youtube.com/watch?v='+item.video_insight.id)links.pop();
    links.push(note.link);
  }
  const footer=readerAction.footer({links,next,date:displayDate(item.source_published_at||item.published_at||item.fetched_at),
    editionDate:item.editorial_published_at?displayDate(published):'',editionIso:published,qualification:item.video_report||/全編|公式説明と目次/.test(item.context_source_note||'')?'動画は公式の説明・目次に基づく要約です。':''});
  const backup=item.home_image_backup;
  const recovery=backup?.jpeg&&/^\/9j\/[A-Za-z0-9+/=]+$/.test(backup.jpeg)
    ? `data-preview="${esc(backup.jpeg)}" onerror="this.onerror=null;this.src='data:image/jpeg;base64,'+this.dataset.preview"`
    : backup?.svg&&backup.alt
    ? `data-backup="${esc(backup.svg)}" data-alt="${esc(backup.alt)}" onerror="this.onerror=null;this.nextElementSibling.textContent='編集部の解説図（実画面ではありません）';this.alt=this.dataset.alt;this.src='data:image/svg+xml;base64,'+this.dataset.backup"`
    : 'onerror="this.parentElement.remove()"';
  const picture=visual?`<figure class="article-visual${visual.kind==='brand'?' is-brand':''}"><img class="article-image" src="${esc(visual.url)}" alt="${esc(visual.alt||visual.label)}" loading="lazy" referrerpolicy="no-referrer" ${recovery}><figcaption>${esc(visual.label)}${visual.kind==='photo'?` · 写真: <a href="${esc(visual.creditUrl)}" target="_blank" rel="noopener noreferrer">${esc(visual.credit)}</a>${visual.licenseUrl?`（<a href="${esc(visual.licenseUrl)}" target="_blank" rel="noopener noreferrer">利用条件</a>）`:''}`:''}</figcaption></figure>`:'';
  return `<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#070b14">
<title>${esc(title)} | AI進化レーダー</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="article"><meta property="og:site_name" content="AI進化レーダー">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">${published?`<meta property="article:published_time" content="${published}">`:''}${image?`<meta property="og:image" content="${esc(image)}">`:''}
<meta name="twitter:card" content="${image?'summary_large_image':'summary'}"><meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">${image?`<meta name="twitter:image" content="${esc(image)}">`:''}
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g,"\\u003c")}</script>
<script defer src="${baseUrl}assets/visitor-tracker.js"></script>
${readerCss}</head><body><main>
<a class="brand" href="${baseUrl}"><img src="${baseUrl}assets/ai-radar-icon-192.png" alt="">AI進化レーダー</a>
${readingPage({title:esc(title),body,figure:picture,footer})}
</main></body></html>`;
}

if(path.dirname(outRoot)!==root)throw new Error("Unsafe articles output path");
fs.mkdirSync(outRoot,{recursive:true});
const valid=[];
for(const item of data){
  const id=safeId(item);
  if(id)valid.push({id,item});
}
let previousArchive=[];
try{
  const stored=JSON.parse(fs.readFileSync(manifestPath,"utf8"));
  if(Array.isArray(stored.items))previousArchive=stored.items;
}catch(_missingOrInvalidManifest){}
const currentEntries=valid.map(({id,item})=>archiveEntry(item,id));
const archive=mergePublicArchive(currentEntries,previousArchive,id=>fs.existsSync(path.join(outRoot,id,"index.html")));
const archiveById=new Map(archive.map(entry=>[entry.id,entry]));
const activeTopics=TOPICS.map(topic=>({...topic,items:archive.filter(topic.match)})).filter(topic=>topic.items.length>=3);
const sortDate=(a,b)=>String(b.published||'').localeCompare(String(a.published||''))||a.id.localeCompare(b.id);
const chronological=archive.slice().sort(sortDate);
const shelves=new Map(readerAction.groups.map(([slug,category])=>[slug,chronological.filter(e=>e.categories.includes(category))]).filter(([,items])=>new Set(items.map(e=>e.id.split('_rev_')[0])).size>=2));
const available=new Set(shelves.keys());
const appFile=path.join(root,'index.html'),app=fs.readFileSync(appFile,'utf8');
const shell=app.replace(/<meta name="kizashi-reading-shelves" content="[^"]*">/u,'<meta name="kizashi-reading-shelves" content="'+[...available].join(',')+'">');
if(shell!==app)fs.writeFileSync(appFile,shell,'utf8');
const actionFor=(entry,canonicalId)=>readerAction.choose(entry,{available,canonicalId,hasArticle:id=>archiveById.has(id)});
const sourceImagePeers=valid.map(entry=>entry.item);
for(const {id,item} of valid){
  const dir=path.join(outRoot,id);
  fs.mkdirSync(dir,{recursive:true});
  const entry=archiveById.get(id);
  const topic=activeTopics.find(candidate=>candidate.match(entry));
  fs.writeFileSync(path.join(dir,"index.html"),page(item,id,actionFor(entry),sourceImagePeers,topic),"utf8");
}
fs.writeFileSync(manifestPath,JSON.stringify({version:1,items:archive},null,2)+"\n","utf8");

fs.mkdirSync(topicsRoot,{recursive:true});
const topicIndexUrl=`${baseUrl}topics/`;
const topicIndexBody=`<nav class="crumb"><a href="${baseUrl}">ホーム</a> › テーマ別の記事</nav><h1>生成AIニュースをテーマから探す</h1><p class="intro">AIツールの新機能、画像・動画生成AI、安全性など、知りたい話題から記事を探せます。記事ごとに情報元と公開日を確認できます。</p><div class="links">${activeTopics.map(topic=>`<a href="${baseUrl}topics/${topic.slug}/"><strong>${esc(topic.title)}</strong><span>${esc(topic.description)}（${topic.items.length}件）</span></a>`).join("")}</div><p><a href="${baseUrl}archive/">公開記事を月別に探す</a></p>`;
fs.writeFileSync(path.join(topicsRoot,"index.html"),seoShell({title:"生成AIニュースをテーマ別に探す",description:"AIツールの新機能、画像・動画生成AI、安全性のニュースをテーマ別に探せます。情報元と公開日を確認できるKIZASHIの記事一覧です。",canonical:topicIndexUrl,body:topicIndexBody}),"utf8");
for(const topic of activeTopics){
  const dir=path.join(topicsRoot,topic.slug);
  fs.mkdirSync(dir,{recursive:true});
  const url=`${baseUrl}topics/${topic.slug}/`;
  const links=topic.items.slice(0,30).map(entry=>`<a href="${pageUrl(entry.id)}"><strong>${esc(entry.title)}</strong><span>${esc(entry.description)} · ${esc(entry.published.slice(0,10))}</span></a>`).join("");
  const body=`<nav class="crumb"><a href="${baseUrl}">ホーム</a> › <a href="${topicIndexUrl}">テーマ別</a> › ${esc(topic.title)}</nav><h1>${esc(topic.title)}</h1><p class="intro">${esc(topic.intro)}</p><h2>このテーマの公開記事</h2><div class="links">${links}</div><p><a href="${baseUrl}archive/">すべての公開記事を月別に探す</a></p>`;
  fs.writeFileSync(path.join(dir,"index.html"),seoShell({title:topic.title,description:topic.description,canonical:url,body}),"utf8");
}

fs.mkdirSync(archiveRoot,{recursive:true});
const shelfUrl=baseUrl+'archive/reading/';
const guidePaths=['guides/recording-questions/','guides/price-change/','guides/claude-code-version/'];
const shelfSection=(slug,name,items)=>'<section class="shelf" id="'+slug+'"><h2>'+esc(name)+'</h2><div class="links">'+items.slice(0,14).map(e=>'<a href="'+pageUrl(e.id)+'"><strong>'+esc(e.title)+'</strong><span>'+esc(displayDate(e.published))+'</span></a>').join('')+'</div></section>';
const shelfBody='<nav class="crumb"><a href="'+baseUrl+'">AI進化レーダー</a></nav><h1>日付順でニュースを読む</h1>'+
    shelfSection('latest','新しいニュース',chronological.filter(e=>e.content_type!=='expert_video'))+
    readerAction.groups.filter(([slug])=>shelves.has(slug)).map(([slug,,label])=>shelfSection(slug,label,shelves.get(slug))).join('');
const shelfDir=path.join(archiveRoot,'reading');fs.mkdirSync(shelfDir,{recursive:true});
fs.writeFileSync(path.join(shelfDir,'index.html'),seoShell({title:'日付順でニュースを読む',description:'関心のある分野の記事を日付順に読めます。',canonical:shelfUrl,body:shelfBody}).replace('</head>','<style>.shelf:target{scroll-margin-top:12px}main:has(.shelf:target) .shelf:not(:target){display:none}.shelf .links{margin-top:12px}</style></head>'),'utf8');
const byMonth=new Map();
for(const entry of archive){
  const month=/^\d{4}-\d{2}/.test(entry.published)?entry.published.slice(0,7):"date-unknown";
  if(!byMonth.has(month))byMonth.set(month,[]);
  byMonth.get(month).push(entry);
}
const monthPages=[...byMonth.entries()].sort((a,b)=>b[0].localeCompare(a[0]));
const archiveIndexBody=`<nav class="crumb"><a href="${baseUrl}">ホーム</a> › 公開記事</nav><h1>AIニュースの公開記事</h1><p class="intro">公開済みの記事を月別に探せます。過去の記事は掲載当時の情報です。利用条件や制度は必ず情報元の最新内容をご確認ください。</p><div class="links">${monthPages.map(([month,entries])=>`<a href="${baseUrl}archive/${month}/"><strong>${esc(month)}の記事</strong><span>${entries.length}件の公開記事</span></a>`).join("")}</div><p><a href="${topicIndexUrl}">テーマ別の記事へ</a></p>`;
fs.writeFileSync(path.join(archiveRoot,"index.html"),seoShell({title:"AIニュースの公開記事を月別に探す",description:"KIZASHIのAIニュース記事を月別に探せます。記事ごとに公開日と情報元を確認できます。",canonical:`${baseUrl}archive/`,body:archiveIndexBody}),"utf8");
for(const [month,entries] of monthPages){
  const dir=path.join(archiveRoot,month);
  fs.mkdirSync(dir,{recursive:true});
  const url=`${baseUrl}archive/${month}/`;
  const links=entries.map(entry=>`<a href="${pageUrl(entry.id)}"><strong>${esc(entry.title)}</strong><span class="date">${esc(entry.published.slice(0,10))}${entry.content_type==="expert_video"?" · AI学習動画":""}</span></a>`).join("");
  const body=`<nav class="crumb"><a href="${baseUrl}">ホーム</a> › <a href="${baseUrl}archive/">公開記事</a> › ${esc(month)}</nav><h1>${esc(month)}のAIニュース</h1><p class="intro">${entries.length}件の記事を掲載しています。公開当時の情報のため、現在の利用条件や制度は情報元で再確認してください。</p><div class="links">${links}</div><p><a href="${topicIndexUrl}">テーマ別に探す</a></p>`;
  fs.writeFileSync(path.join(dir,"index.html"),seoShell({title:`${month}のAIニュース`,description:`${month}に公開したAIニュース・AI学習動画の記事一覧。記事の情報元と公開日を確認できます。`,canonical:url,body}),"utf8");
}

let homeLastmod="";
try{const edition=JSON.parse(fs.readFileSync(path.join(root,"home-edition.json"),"utf8"));homeLastmod=isoDate(edition.home_content_changed_at||edition.last_published_at).slice(0,10);}catch(_missingEdition){}
const sitemap=[
  `<?xml version="1.0" encoding="UTF-8"?>`,
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
  `  <url><loc>${baseUrl}</loc>${homeLastmod?`<lastmod>${homeLastmod}</lastmod>`:""}</url>`,
  `  <url><loc>${topicIndexUrl}</loc></url>`,
  ...activeTopics.map(topic=>`  <url><loc>${baseUrl}topics/${topic.slug}/</loc></url>`),
  `  <url><loc>${baseUrl}archive/</loc></url>`,
  ...[shelfUrl,...guidePaths.map(p=>baseUrl+p)].map(url=>`  <url><loc>${url}</loc></url>`),
  ...monthPages.map(([month])=>`  <url><loc>${baseUrl}archive/${month}/</loc></url>`),
  ...archive.map(entry=>`  <url><loc>${pageUrl(entry.id)}</loc>${entry.lastmod?`<lastmod>${entry.lastmod.slice(0,10)}</lastmod>`:""}</url>`),
  `</urlset>`,""
].join("\n");
fs.writeFileSync(path.join(root,"sitemap.xml"),sitemap,"utf8");
// Keep the historic text accessible; only point to an unambiguous published revision.
for(const id of fs.readdirSync(outRoot)){
  if(!/^article_[a-z0-9_]+$/i.test(id))continue;
  const oldFile=path.join(outRoot,id,'index.html');
  if(!fs.existsSync(oldFile))continue;
  const retained=fs.readFileSync(oldFile,'utf8');
  const originalEntry=archiveById.get(id);
  const revisionTargets=!originalEntry?archive.filter(e=>e.id.includes('_rev_')&&e.id.split('_rev_')[0]===id.split('_rev_')[0]):[];
  const selfCanonical=retained.match(/<link rel="canonical" href="[^"]*\/articles\/(article_[\w-]+)\/">/u)?.[1];
  const canonicalId=revisionTargets.length===1?revisionTargets[0].id:(archiveById.has(selfCanonical)?selfCanonical:id);
  const title=retained.match(/<h1>([^<]+)<\/h1>/u)?.[1]||'';
  const next=actionFor(originalEntry||{id,title},canonicalId);
  const upgraded=upgradeArchivedReader(retained,{next,entry:originalEntry});
  const revisionUrl=revisionTargets.length===1?pageUrl(canonicalId):null;
  const {html,memo}=articleWithMemo(upgraded,pageUrl(id),revisionUrl);
  if(html!==retained)fs.writeFileSync(oldFile,html,'utf8');
  const memoDir=path.join(outRoot,id,'memo');fs.mkdirSync(memoDir,{recursive:true});
  const memoFile=path.join(memoDir,'index.html');
  if(!fs.existsSync(memoFile)||fs.readFileSync(memoFile,'utf8')!==memo)fs.writeFileSync(memoFile,memo,'utf8');
}
fs.writeFileSync(path.join(root,"robots.txt"),`User-agent: *\nAllow: /\nSitemap: ${baseUrl}sitemap.xml\n`,"utf8");
console.log(`Built ${valid.length} current article pages; kept ${archive.length} published article URLs and ${activeTopics.length} topic hubs.`);
