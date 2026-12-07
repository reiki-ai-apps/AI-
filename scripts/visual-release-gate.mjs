import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url);
const {articleVisual}=require('./source-image.cjs');
export function ready(edition,items,queue,visual=articleVisual){
  const ids=edition.article_ids||[];
  if(ids.length!==5||new Set(ids).size!==5||queue.edition!==edition.edition_day_jst||
    queue.total!==ids.length||!Array.isArray(queue.pending)||queue.pending.length)return false;
  const urls=new Set();
  return ids.every((id,i)=>{
    const item=items.find(x=>x.article_id===id);
    if(!item||Number(item.home_top_rank)!==i+1)return false;
    const v=visual(item,items);
    if(!v?.url||urls.has(v.url))return false;
    urls.add(v.url);return true;
  });
}
// The cutoff is fixed to the scheduled 05:17 JST morning intake + 3 hours;
// rebuilding a candidate must never restart the clock.
export function decide(e,items,q,prior,now=Date.now(),visual=articleVisual){
  const day=e.edition_day_jst,ids=e.article_ids||[],missing=q.pending?.map(x=>x.article_id);
  if(day!==new Date(now+9*3600000).toISOString().slice(0,10)||ids.length!==5||new Set(ids).size!==5||
    !Array.isArray(missing)||new Set(missing).size!==missing.length||q.edition!==day||q.total!==5||
    (e.repeated_from_previous_day_ids||[]).length)return false;
  const images=new Set();
  for(const [i,id] of ids.entries()){
    const old=prior.home_shown_days?.[id],item=items.find(x=>x.article_id===id);
    if(!item||Number(item.home_top_rank)!==i+1||(old&&old!==day)||
      (prior.edition_day_jst!==day&&prior.article_ids?.includes(id)))return false;
    const url=visual(item,items)?.url;
    if(Boolean(url)===missing.includes(id)||url&&images.has(url))return false;
    if(url)images.add(url);
  }
  if(missing.some(id=>!ids.includes(id)))return false;
  return !missing.length||now>=Date.parse(day+'T08:17:00+09:00')||
    now-Date.parse(prior.home_content_changed_at||prior.last_published_at)>=86400000;
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
  const e=read('home-edition.json'),items=read('data.json'),q=read('home-image-queue.json');
  const prior=JSON.parse(execFileSync('git',['show','HEAD:home-edition.json'],{maxBuffer:16*1024*1024}));
  const pass=decide(e,items,q,prior);
  if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'ready='+pass+'\n');
  console.log('Publishable:',pass,'missing images:',q.pending.length,'of',q.total);
  if(!process.argv.includes('--stage'))assert.ok(pass,'Edition is not publishable');
}
