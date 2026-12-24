// Persist selected Commons photographs before preparation clears volatile feed fields.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{commonsImage}=require('./source-image.cjs');
const {exactPhoto}=require('./article-image-policy.cjs');
const {sceneFor}=require('./photo-scenes.cjs');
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
// An exact product photo takes priority. Otherwise search for documented
// physical subjects, only accepting an attributed, licensed camera photograph.
for(const id of edition.article_ids){
 const item=items.find(x=>x.article_id===id);
 if(!item||reg[id]||!/^article_[\w-]+$/.test(id))continue;
 const scene=sceneFor(item);if(!scene)continue;
 const api=new URL('https://commons.wikimedia.org/w/api.php');
 api.search=new URLSearchParams({action:'query',generator:'search',gsrsearch:scene.query+' filetype:bitmap',gsrnamespace:6,
  gsrlimit:24,prop:'imageinfo',iiprop:'url|size|mime|extmetadata|metadata',iiurlwidth:960,format:'json'});
 const signal=AbortSignal.timeout(12000),headers={'User-Agent':'KIZASHI-AI-Radar/1.0 (https://reiki-ai-apps.github.io/AI-/)'};
 try{
  const response=await fetch(api,{headers,signal});
  if(!response.ok)continue;
  const results=Object.values((await response.json()).query?.pages||{}).sort((a,b)=>a.index-b.index);
  for(const p of results){
   const i=p.imageinfo?.[0],meta=i?.extmetadata;
   if(!scene.matches(p.title)||i?.mime!=='image/jpeg'||!meta?.LicenseShortName?.value||i.width<800||i.width<i.height||i.width>2.1*i.height)continue;
   if(!i.metadata?.some(m=>m.name==='Model'&&m.value)||/ai.generated|stable diffusion|midjourney|dall.e/i.test(JSON.stringify(meta)))continue;
   const source=i.descriptionurl,license=meta.LicenseUrl?.value;
   if(!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/i.test(source)||sources.has(source))continue;
   if(!/^https:\/\/creativecommons\.org\/(?:licenses\/by(?:-sa)?\/[234]\.0|publicdomain\/zero\/1\.0)\/?$/i.test(license))continue;
   const author=String(meta.Artist?.value||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
   if(!author||author.length>70||/unknown|https?:|<|>/i.test(author))continue;
   if(!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(i.thumburl))continue;
   const res=await fetch(i.thumburl,{headers,signal,redirect:'error'});
   if(!res.ok||!/^image\/jpeg\b/i.test(res.headers.get('content-type')||''))continue;
   const parts=[];let size=0;
   for await(const part of res.body){size+=part.length;if(size>4e6)throw Error('image too large');parts.push(part)}
   const b=Buffer.concat(parts);
   if(size<3000||b.readUInt16BE(0)!==0xffd8||b.readUInt16BE(size-2)!==0xffd9||hashes.has(hash(b)))continue;
   fs.writeFileSync(dir+id+'-real.jpg',b,{flag:'wx'});
   reg[id]={kind:'licensed-photo',alt:scene.label+'。記事の製品や発表現場そのものではありません。',
      credit:scene.label+' · '+author+' / Wikimedia Commons（'+meta.LicenseShortName.value+'・縮小表示）',source,license};
   hashes.add(hash(b));sources.add(source);added++;break;
  }
 }catch(e){console.warn('No additional licensed photo:',id,e.message)}
}
if(added)fs.writeFileSync(dir+'reviewed.json',JSON.stringify(reg,null,2)+'\n');
