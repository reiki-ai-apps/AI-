// Persist selected Commons photographs before preparation clears volatile feed fields.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{commonsImage}=require('./source-image.cjs');
const {exactPhoto}=require('./article-image-policy.cjs');
const items=require('../data.json'),edition=require('../home-edition.json'),reg=require('../assets/story-photos/reviewed.json');
const dir='assets/story-photos/',sources=new Set(Object.values(reg).map(r=>r.source)), hash=b=>createHash('sha256').update(b).digest('hex');
const hashes=new Set(fs.readdirSync(dir).filter(f=>/\.(jpg|png)$/i.test(f)).map(f=>hash(fs.readFileSync(dir+f))));
let added=0;
for(const id of edition.article_ids){
 const it=items.find(x=>x.article_id===id); if(!it||reg[id]||!/^article_[\w-]+$/.test(id))continue;
 const p=commonsImage(it,items);if(!p||sources.has(p.creditUrl)||!p.credit||p.credit==='Wikimedia Commons')continue;
 const file=decodeURIComponent(new URL(p.creditUrl).pathname).replace(/_/g,' ');
 if(!exactPhoto(it,p.creditUrl,p.licenseUrl))continue;
 try{
  const url=new URL(p.url);if(url.hostname!=='upload.wikimedia.org')continue;
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(7000)});
  if(!res.ok||!/^image\/jpeg\b/i.test(res.headers.get('content-type')||''))continue;
  const chunks=[];let size=0;for await(const chunk of res.body){size+=chunk.length;if(size>4e6)throw Error('image too large');chunks.push(chunk)}
  const bytes=Buffer.concat(chunks);if(bytes.length<100||bytes.readUInt16BE()!==0xffd8||hashes.has(hash(bytes)))continue;
  fs.writeFileSync(dir+id+'-real.jpg',bytes,{flag:'wx'});
  reg[id]={kind:'licensed-photo',alt:'資料写真：'+file.split('File:').pop().replace(/\.jpe?g$/i,''),credit:p.credit+' / Wikimedia Commons（'+it.commons_image_license+'）',source:p.creditUrl,license:p.licenseUrl};
  hashes.add(hash(bytes));sources.add(p.creditUrl);added++;
 }catch(e){console.warn('Photo skipped:',id,e.message)}
}
if(added)fs.writeFileSync(dir+'reviewed.json',JSON.stringify(reg,null,2)+'\n');
