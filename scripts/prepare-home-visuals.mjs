// Reattach reviewed images after feed replacement. Never count a publisher OG
// tag or company-name match as proof of relevance and permission.
import fs from 'node:fs';
import {figure} from './inline-story-figure.mjs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const {articleVisual}=require('./source-image.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),write=(p,o)=>fs.writeFileSync(p,JSON.stringify(o,null,2)+'\n');
const items=read('data.json'),edition=read('home-edition.json'),review=read('assets/story-photos/reviewed.json'),pending=[],seen=new Set();
const video=read('.expert-video-state.json'),day=edition.edition_day_jst;
for(const x of items){
  const isVideo=x.content_type==='expert_video';
  const shown=isVideo?video.video_shown_days?.[x.video_id||x.source_url]:edition.home_shown_days?.[x.article_id];
  const fetched=Date.parse(x.fetched_at);
  // The expanded shelf may only add newly arrived stories; older items remain in the archive.
  x.home_shelf_excluded=Boolean(shown&&shown!==day)||(!isVideo&&!edition.article_ids.includes(x.article_id)&&
    (!Number.isFinite(fetched)||new Date(fetched+32400000).toISOString().slice(0,10)!==day));
}
for(const id of edition.article_ids){
  if(!/^article_[A-Za-z0-9_-]{8,90}$/.test(id))throw Error('Invalid article ID');
  const item=items.find(x=>x.article_id===id);if(!item)throw Error('Missing selected article '+id);
  if(id==='article_418c3536618690cdcc3a'){
    const f=require('./verified-reader-facts.json')[id];
    Object.assign(item,{title:f.title,change_summary:f.answer,detail:f.detail,raw_excerpt:f.answer,impact_summary:f.impact,action_suggestion:f.next,story_subject:'B300搭載サーバーの提示額',new_facts:[f.answer],fact_slots:[{type:'price',scope:'B300搭載サーバー1台の最大提示額',value:'270万米ドル',normalized_value:'2700000USD'}]});
  }
  const r=review[id],file='assets/story-photos/'+id+'.png';
  const approvedSource=r?.kind==='source'&&r.url&&r.url===item.source_image_url&&r.license&&r.evidence;
  delete item.reviewed_photo;
  if(r?.kind==='press-diagram'&&r.alt&&r.credit&&/^https:\/\//.test(r.source)&&/^https:\/\//.test(r.license)){
    const bytes=fs.readFileSync(file),hash=createHash('sha256').update(bytes).digest('hex');
    if(!bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))||seen.has(hash))throw Error('Invalid press diagram '+id);
    seen.add(hash);item.reviewed_photo={...r,path:file};
  }
  if(r?.kind==='licensed-photo'&&r.alt&&r.credit&&/^https:\/\//.test(r.source)&&/^https:\/\//.test(r.license)){
    const path='assets/story-photos/'+id+'-real.jpg';
    const bytes=fs.readFileSync(path),hash=createHash('sha256').update(bytes).digest('hex');
    if(bytes.readUInt16BE(0)!==0xffd8||seen.has(hash))throw Error('Invalid or duplicated real photograph '+id);
    seen.add(hash);item.reviewed_photo={...r,path};
    delete item.editorial_image_url;delete item.editorial_image_alt;
  }
  if(!approvedSource){delete item.source_image_url;delete item.source_image_page_url;}
  for(const key of Object.keys(item))if(key.startsWith('commons_image_'))delete item[key];
  if(r?.kind==='editorial'&&r.alt&&fs.existsSync(file)){
    const bytes=fs.readFileSync(file),hash=createHash('sha256').update(bytes).digest('hex');
    if(!bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))||seen.has(hash))throw Error('Invalid or duplicate PNG '+id);
    seen.add(hash);item.editorial_image_url=file;item.editorial_image_alt=r.alt;
  }
  const visual=articleVisual(item,items);
  if(!visual||!(approvedSource||(visual.kind==='photo'&&item.reviewed_photo)||visual.kind==='diagram'||(visual.kind==='editorial'&&item.editorial_image_alt))){
    const f=figure(item),path='assets/story-photos/'+id+'-brief.svg';
    if(!f){pending.push({article_id:id,title:item.title,change:item.change_summary,source:item.source_url});continue;}
    fs.writeFileSync(path,f.svg);
    item.reviewed_photo={kind:'news-figure',path,credit:'KIZASHI編集部',alt:f.alt,source:f.source};
    if(!articleVisual(item,items))throw Error('Missing generated visual for '+id);
  }
}
write('data.json',items);
write('home-image-queue.json',{edition:edition.edition_day_jst,total:edition.article_ids.length,pending,
  photo_upgrade_ids:edition.article_ids.filter(id=>items.find(it=>it.article_id===id)?.reviewed_photo?.kind==='news-figure')});
console.log('Images ready: '+(edition.article_ids.length-pending.length)+'/'+edition.article_ids.length+'; queued for editorial production: '+pending.length);
