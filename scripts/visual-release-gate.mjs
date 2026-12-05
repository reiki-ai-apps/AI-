import assert from 'node:assert/strict';
import fs from 'node:fs';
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
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
  const pass=ready(read('home-edition.json'),read('data.json'),read('home-image-queue.json'));
  if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'ready='+pass+'\n');
  console.log(pass?'Ready: five headlines and five distinct images':'Hold: keep previous public edition; candidate is not ready');
  if(!process.argv.includes('--stage'))assert.ok(pass,'Image-complete edition required before publication');
}
