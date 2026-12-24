// Reattach reviewed images after feed replacement. Never count a publisher OG
// tag or company-name match as proof of relevance and permission.
import fs from 'node:fs';
import {figure} from './inline-story-figure.mjs';
import {storyMap,structure} from './story-map.mjs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const {articleVisual,httpUrl}=require('./source-image.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),write=(p,o)=>fs.writeFileSync(p,JSON.stringify(o,null,2)+'\n');
const items=read('data.json'),edition=read('home-edition.json'),review=read('assets/story-photos/reviewed.json'),pending=[],seen=new Set();
const video=read('.expert-video-state.json'),day=edition.edition_day_jst;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const history=new Set(),pastSources=new Set(),rejected=new Set(process.argv.slice(2));
const layouts=new Set(),artwork=new Set();
for(const file of fs.readdirSync('assets/story-photos')){
  if(!file.endsWith('-brief.svg')||edition.article_ids.includes(file.slice(0,-10)))continue;
  artwork.add(structure(fs.readFileSync('assets/story-photos/'+file,'utf8')));
}
for(const [key,r] of Object.entries(review)){
  if(edition.article_ids.includes(key)||!/^article_[\w-]+$/.test(key))continue;
  if(r.source)pastSources.add(r.source);
  const file='assets/story-photos/'+key+(r.kind==='licensed-photo'?'-real.jpg':'.png');
  if(fs.existsSync(file))history.add(digest(fs.readFileSync(file)));
}
for(const x of items){
  if(!edition.article_ids.includes(x.article_id))delete x.home_image_backup;
  const approved=review[x.article_id];
  if(!edition.article_ids.includes(x.article_id)&&require('./verified-reader-facts.json')[x.article_id]?.video_insight&&
      approved?.kind==='licensed-photo'&&approved.credit&&approved.alt&&httpUrl(approved.source)&&httpUrl(approved.license)){
    const path='assets/story-photos/'+x.article_id+'-real.jpg';
    if(fs.existsSync(path))x.reviewed_photo={...approved,path};
  }
  if(!edition.article_ids.includes(x.article_id)&&(!x.reviewed_photo||x.reviewed_photo.kind==='news-figure')&&
      require('./verified-reader-facts.json')[x.article_id]?.video_insight){
    const graphic=figure(x);
    if(graphic&&!x.editorial_image_url&&!x.source_image_url&&!x.commons_image_url){
      const path='assets/story-photos/'+x.article_id+'-brief.svg';
      fs.writeFileSync(path,graphic.svg);
      x.reviewed_photo={kind:'news-figure',path,credit:'KIZASHI編集部',alt:graphic.alt,source:graphic.source};
    }
  }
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
  // Rebuild the binding from reviewed assets, never trust fields left over from another run.
  delete item.reviewed_photo;
  delete item.editorial_image_url;
  delete item.editorial_image_alt;
  delete item.editorial_photo_style;
  delete item.source_image_url;
  delete item.source_image_page_url;
  for(const key of Object.keys(item))if(key.startsWith('commons_image_'))delete item[key];
  const facts=require('./verified-reader-facts.json')[id];
  const story=facts?{...item,title:facts.title,change_summary:facts.answer,story_subject:facts.subject||item.story_subject}:item;
  let f=figure(story);
  if(f&&(artwork.has(structure(f.svg))||layouts.has('comparison')))f=null;
  if(f)layouts.add('comparison');
  else f=storyMap(story,layouts,artwork);
  if(!f)throw Error('Missing subject for '+id);
  artwork.add(structure(f.svg));
  // Keep one small offline backup with this story, including when the primary is a photo.
  item.home_image_backup={alt:f.alt,svg:Buffer.from(f.svg).toString('base64')};
  const r=review[id];
  if(r?.alt && ['press-diagram','licensed-photo','editorial'].includes(r.kind)){
    const photo=r.kind==='licensed-photo',path='assets/story-photos/'+id+(photo?'-real.jpg':'.png');
    const bytes=fs.existsSync(path)?fs.readFileSync(path):null;
    const valid=bytes?.length>100 && (photo
      ? bytes.readUInt16BE(0)===0xffd8 && bytes.readUInt16BE(bytes.length-2)===0xffd9
      : bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) && bytes.subarray(-8,-4).toString()==='IEND');
    const hash=valid&&digest(bytes);
    const rights=r.kind==='editorial'||(r.credit&&httpUrl(r.source)&&httpUrl(r.license));
    if(valid&&rights&&!seen.has(hash)&&!history.has(hash)&&!pastSources.has(r.source)&&!rejected.has(id)){
      seen.add(hash);
      if(r.kind==='editorial')Object.assign(item,{editorial_image_url:path,editorial_image_alt:r.alt});
      if(r.kind==='editorial' && r.style==='photorealistic' && r.reviewed===true)item.editorial_photo_style=r.style;
      if(r.kind!=='editorial'){item.reviewed_photo={...r,path};pastSources.add(r.source);}
    }else console.warn('Using local figure instead of invalid, unavailable or repeated image:',id);
  }
  if(!articleVisual(item,items)){
    const path='assets/story-photos/'+id+'-brief.svg';
    fs.writeFileSync(path,f.svg);
    item.reviewed_photo={kind:'news-figure',path,credit:'KIZASHI編集部',alt:f.alt,source:f.source};
  }
  if(!articleVisual(item,items))throw Error('No visual after repair: '+id);
}
write('data.json',items);
// Measure the selected primary, not the offline graphic packaged with every story.
const recent=[...new Set([...edition.article_ids,...[...(edition.home_shown_story_log||[])].reverse().map(x=>x.article_id)].filter(Boolean))].slice(0,10);
const photoIds=recent.filter(id=>{
  const story=items.find(x=>x.article_id===id);
  if(story)return articleVisual(story,items)?.kind==='photo';
  return review[id]?.kind==='licensed-photo'&&fs.existsSync('assets/story-photos/'+id+'-real.jpg');
});
const upgrades=edition.article_ids.filter(id=>!photoIds.includes(id));
const mix={article_ids:recent,photos:photoIds.length,target:Math.ceil(recent.length*0.9)};
write('home-image-queue.json',{edition:edition.edition_day_jst,total:edition.article_ids.length,pending,
  photo_upgrade_ids:upgrades,photo_mix:mix});
if(mix.photos<mix.target||upgrades.length>1)
  console.warn('::warning::実写 '+mix.photos+'/'+recent.length+'。写真の優先差し替え: '+(upgrades.join(', ')||'過去掲載分'));
console.log('Images ready: '+(edition.article_ids.length-pending.length)+'/'+edition.article_ids.length+'; queued for editorial production: '+pending.length);
