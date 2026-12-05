// Reattach reviewed images after feed replacement. Never count a publisher OG
// tag or company-name match as proof of relevance and permission.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const {articleVisual}=require('./source-image.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),write=(p,o)=>fs.writeFileSync(p,JSON.stringify(o,null,2)+'\n');
const items=read('data.json'),edition=read('home-edition.json'),review=read('assets/story-photos/reviewed.json'),pending=[],seen=new Set();
for(const id of edition.article_ids){
  if(!/^article_[A-Za-z0-9_-]{8,90}$/.test(id))throw Error('Invalid article ID');
  const item=items.find(x=>x.article_id===id);if(!item)throw Error('Missing selected article '+id);
  const r=review[id],file='assets/story-photos/'+id+'.png';
  const approvedSource=r?.kind==='source'&&r.url&&r.url===item.source_image_url&&r.license&&r.evidence;
  if(!approvedSource){delete item.source_image_url;delete item.source_image_page_url;}
  for(const key of Object.keys(item))if(key.startsWith('commons_image_'))delete item[key];
  if(r?.kind==='editorial'&&r.alt&&fs.existsSync(file)){
    const bytes=fs.readFileSync(file),hash=createHash('sha256').update(bytes).digest('hex');
    if(!bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))||seen.has(hash))throw Error('Invalid or duplicate PNG '+id);
    seen.add(hash);item.editorial_image_url=file;item.editorial_image_alt=r.alt;
  }
  const visual=articleVisual(item,items);
  if(!visual||!(approvedSource||visual.kind==='diagram'||(visual.kind==='editorial'&&item.editorial_image_alt))){
    pending.push({article_id:id,title:item.title,change:item.change_summary||item.raw_excerpt,source:item.source_url});
  }
}
write('data.json',items);
write('home-image-queue.json',{edition:edition.edition_day_jst,total:edition.article_ids.length,pending});
console.log('Images ready: '+(edition.article_ids.length-pending.length)+'/'+edition.article_ids.length+'; queued for editorial production: '+pending.length);
