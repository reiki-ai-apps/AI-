// Exercise the real home and static article templates without sending analytics.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {articleVisual}=require('./source-image.cjs');
const root=path.resolve(__dirname,'..'),base='https://reiki-ai-apps.github.io/AI-/';
const live=process.argv.includes('--live'),fault=process.argv.includes('--disconnect');
const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const width=Number(process.env.READER_WIDTH||390);
const fileFor=u=>path.resolve(root,decodeURIComponent(u.pathname.slice(5))+(u.pathname.endsWith('/')?'index.html':''));
const content=url=>new URL(url,base);
const opts={executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome'};
// Use the decoded pixels, not the file name, JPEG metadata or resolution.
// Run only against the local release candidate: no production traffic for archive files.
async function pixels(url){
  const img=new Image();img.src=url;
  try{
    await img.decode();
    if(img.naturalWidth<100||img.naturalHeight<90)return null;
    const c=document.createElement('canvas');
    c.width=c.height=256;
    const g=c.getContext('2d');
    g.imageSmoothingQuality='high';
    g.drawImage(img,0,0,256,256);
    const data=g.getImageData(0,0,256,256).data;
    // Average each 16px square so browser downsampling and JPEG ringing
    // do not move individual high-contrast pixels across the threshold.
    const bins=new Array(256).fill(0);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const i=(y*256+x)*4;
      bins[(y>>4)*16+(x>>4)]+=3*data[i]+6*data[i+1]+data[i+2];
    }
    return bins.map(v=>Math.round(v/2560));
  }catch{return null;}
}
function samePhoto(a,b){
  return a.reduce((sum,v,i)=>sum+(v-b[i])**2,0)<=a.length*64;
}
async function inspect(fig,id,expected) {
  const img=fig.locator('img').first();
  await img.scrollIntoViewIfNeeded();
  const state=await img.evaluate(async el=>{
    await el.decode();
    const rect=el.getBoundingClientRect();
    return [el.currentSrc,el.alt,el.naturalWidth,rect.width,rect.height];
  });
  const [url,alt,w,x,y]=state;
  assert.ok(w>0&&x>0&&y>0&&alt&&await img.isVisible(),id+' hidden or missing alt');
  const caption=fig.locator('figcaption, :scope > a, :scope > span').first();
  assert.ok(await caption.isVisible()&&(await caption.innerText()).trim(),id+' missing caption');
  if(fault&&expected.home_image_backup?.jpeg){
    assert.equal(url,'data:image/jpeg;base64,'+expected.home_image_backup.jpeg,id+' offline photo mismatch');
    const v=articleVisual(expected,[]);
    assert.equal(alt,v.alt);
    if(v.kind==='photo'){
      assert.ok((await caption.innerText()).includes(v.credit));
      assert.equal(await fig.locator('a').first().getAttribute('href'),v.creditUrl);
    }
  }else if(fault){
    assert.ok(url.startsWith('data:image/svg+xml;base64,')&&alt===expected.home_image_backup.alt,id+' backup failed');
    assert.match(await caption.innerText(),/解説図/);
  }else{
    const v=articleVisual(expected,[]);
    assert.ok(v&&url===v.url,id+' visual differs from the feed');
    if(v.kind==='photo'){
      assert.ok((await caption.innerText()).includes(v.credit),id+' missing author');
      assert.equal(await fig.locator('a').first().getAttribute('href'),v.creditUrl);
    }
  }
  return url;
}
async function run(){
  const browser=await chromium.launch(opts);
  try{
    const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
    const edition=live?await (await ctx.request.get(base+'home-edition.json?v='+Date.now())).json():read('home-edition.json');
    const ids=edition.article_ids;
    assert.equal(new Set(ids).size,5);
    assert.equal(ids.length,5);
    let items=live?await (await ctx.request.get(base+'data.json?v='+Date.now())).json():read('data.json');
    const find=id=>items.find(x=>x.article_id===id);
    if(process.argv.includes('--expected')){
      const current=read('home-edition.json');
      assert.deepEqual(ids,current.article_ids);
      assert.equal(edition.home_content_changed_at,current.home_content_changed_at);
      assert.deepEqual(ids.map(id=>find(id)?.reviewed_photo?.path),ids.map(id=>read('data.json').find(t=>t.article_id===id).reviewed_photo?.path));
    }
    await ctx.route('**/*',async route=>{
      const req=route.request(),u=content(req.url());
      if(req.method()!=='GET'||!u.href.startsWith(base)||/visitor-tracker|operator-insights\.js|analytics|telemetry/.test(u.pathname))return route.abort();
      if(fault&&/\/assets\/story-/.test(u.pathname))return route.abort();
      if(live)return route.continue();
      const file=fileFor(u);
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
      return route.fulfill({path:file});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(11000);
    const goto=async url=>{
      const res=await page.goto(url+'?imageaudit='+Date.now(),{waitUntil:'domcontentloaded',timeout:20000});
      assert.equal(res.status(),200);
    };
    if(!live&&process.argv.includes('--repair')){
      // A truncated or corrupt JPEG can have a valid header. Repair only the failed IDs, once.
      const bad=[];
      await page.goto(base+'robots.txt');
      const prior=[];
      const stored=fs.readdirSync(path.join(root,'assets/story-photos'));
      const archive=stored.filter(name=>/\.(png|jpe?g)$/i.test(name)&&
        !ids.some(id=>name===id+'-real.jpg'||name===id+'.png'));
      for(const name of archive){
        const signature=await page.evaluate(pixels,base+'assets/story-photos/'+encodeURIComponent(name));
        if(signature)prior.push({name,signature});
      }
      console.log('Compared with previous local photos:',prior.length,'/',archive.length);
      if(archive.length&&!prior.length)throw Error('Unable to decode archive for comparison');
      for(const id of ids){
        const src=articleVisual(find(id),items)?.url;
        if(!src||!src.startsWith(base+'assets/'))throw Error('Non-local or missing asset: '+id);
        const signature=await page.evaluate(pixels,src);
        if(!signature){bad.push(id);continue;}
        if(find(id).reviewed_photo?.kind==='news-figure')continue;
        const duplicate=prior.find(p=>samePhoto(p.signature,signature));
        if(duplicate){
          console.warn('Reused picture:',id,duplicate.name);
          bad.push(id);
        }else prior.push({name:id,signature});
      }
      if(bad.length){
        execFileSync(process.execPath,['scripts/prepare-home-visuals.mjs',...bad],{cwd:root,stdio:'inherit'});
        items=read('data.json');
      }
      // A failed asset request must not turn five photos into five icons. Embed
      // a small preview of each actual approved asset, retaining its attribution.
      for(const id of ids){
        const item=find(id),v=articleVisual(item,items);
        if(!['photo','editorial'].includes(v.kind))continue;
        item.home_image_backup.jpeg=await page.evaluate(async url=>{
          const img=new Image(); img.src=url; await img.decode();
          const c=document.createElement('canvas'),scale=Math.min(1,400/Math.max(img.naturalWidth,img.naturalHeight));
          c.width=Math.round(img.naturalWidth*scale);c.height=Math.round(img.naturalHeight*scale);
          c.getContext('2d').drawImage(img,0,0,c.width,c.height);
          return c.toDataURL('image/jpeg',0.78).split(',')[1];
        },v.url);
      }
      fs.writeFileSync(path.join(root,'data.json'),JSON.stringify(items,null,2)+'\n');
      execFileSync(process.execPath,['scripts/build-public-articles.mjs'],{cwd:root,stdio:'inherit'});
    }
    await goto(base);
    await page.locator('.mag-cover h2 a').first().waitFor();
    const rows=page.locator('.mag-cover, .reader-list:not(.reader-extra) .reader-row');
    const got=new Map();
    for(const row of await rows.all()){
      const href=await row.locator('h2 a,h3 a').first().getAttribute('href');
      const id=content(href).pathname.split('/').filter(Boolean).at(-1);
      assert.ok(ids.includes(id)&&!got.has(id),'Unexpected headline: '+id);
      const src=await inspect(row.locator('.daily-cover-image,figure').first(),id,find(id));
      got.set(id,src);
    }
    assert.equal(new Set(got.values()).size,5,'Expected 5 distinct visible images');
    const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow');
    await noOverflow();
    const screenshots=process.env.IMAGE_QA_PREFIX;
    if(screenshots)for(const [name,selector] of [['cover','.mag-cover'],['list','.reader-list:not(.reader-extra)']]){
      const part=page.locator(selector).first();
      await part.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
      await part.screenshot({path:screenshots+'-'+name+'.png'});
    }
    const videos=await page.locator('.expert-video-card').evaluateAll(xs=>xs.map(el=>[el.querySelector('.expert-video-person strong')?.textContent,el.querySelector('.billing-help')?.textContent]));
    for(const id of ids){
      await goto(base+'articles/'+id+'/');
      assert.equal(await inspect(page.locator('.article-visual').first(),id,find(id)),got.get(id));
      if(!fault)assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'),got.get(id));
      await noOverflow();
    }
    console.log({live,width,fault,edition:edition.home_content_changed_at,home:got.size,articles:ids.length,videos});
  }finally{await browser.close();}
}
run().catch(err=>{console.error(err.stack.slice(0,900));process.exitCode=1;});
