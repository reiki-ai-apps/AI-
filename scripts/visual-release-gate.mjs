import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {structure} from './story-map.mjs';
const require=createRequire(import.meta.url);
const {articleVisual}=require('./source-image.cjs');
// Never trust the cached queue totals: repair can turn a corrupt photo into a figure.
export function photographic(item,v){
  return v?.kind==='photo' || (v?.kind==='editorial' && item.editorial_photo_style==='photorealistic');
}
export function ready(edition,items,queue,visual=articleVisual){
  const ids=edition.article_ids||[];
  if(ids.length!==5||new Set(ids).size!==5||queue.edition!==edition.edition_day_jst||
    queue.total!==ids.length||!Array.isArray(queue.pending)||queue.pending.length)return false;
  const urls=new Set(),layouts=new Set(),shapes=new Set();
  let figures=0;
  return ids.every((id,i)=>{
    const item=items.find(x=>x.article_id===id);
    if(!item||Number(item.home_top_rank)!==i+1)return false;
    const v=visual(item,items);
    if(!v?.url||urls.has(v.url))return false;
    if(!photographic(item,v)&&++figures>1)return false;
    if(visual===articleVisual){
      const svg=Buffer.from(item.home_image_backup?.svg||'','base64').toString();
      const layout=svg.match(/data-layout="([^"]+)"/)?.[1]||'comparison';
      if(!svg.includes('<svg')||layouts.has(layout)||shapes.has(structure(svg)))return false;
      if(item.reviewed_photo?.kind==='news-figure'&&fs.readFileSync(item.reviewed_photo.path,'utf8')!==svg)return false;
      layouts.add(layout);
      shapes.add(structure(svg));
    }
    urls.add(v.url);return true;
  });
}
// Never fall back to an all-illustration edition, even on a retry.
export function decide(e,items,q,prior,now=Date.now(),visual=articleVisual){
  const day=e.edition_day_jst,ids=e.article_ids||[];
  if(day!==new Date(now+9*3600000).toISOString().slice(0,10)||!ready(e,items,q,visual)||
    (e.repeated_from_previous_day_ids||[]).length)return false;
  for(const id of ids){
    const old=prior.home_shown_days?.[id];
    if((old&&old!==day)||
      (prior.edition_day_jst!==day&&prior.article_ids?.includes(id)))return false;
  }
  return true;
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
  const e=read('home-edition.json'),items=read('data.json'),q=read('home-image-queue.json');
  const prior=JSON.parse(execFileSync('git',['show','HEAD:home-edition.json'],{maxBuffer:16*1024*1024}));
  const pass=decide(e,items,q,prior);
  const need=e.article_ids.filter(id=>{
    const x=items.find(t=>t.article_id===id);
    return !x||!photographic(x,articleVisual(x,items));
  });
  if(need.length>1)console.warn('::warning::写真不足のため画像作業へ（図解は最大1件）: '+need.join(', '));
  if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'ready='+pass+'\n');
  console.log('Publishable:',pass,'missing images:',q.pending.length,'of',q.total);
  if(!process.argv.includes('--stage'))assert.ok(pass,'Edition is not publishable');
}
