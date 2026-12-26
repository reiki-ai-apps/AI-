import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const tracker=read('assets/visitor-tracker.js');
const html=read('index.html');
const operatorKey='ai_radar_verified_operator_v1';
const excludedKey='ai_radar_exclude_operator_browser_v1';
const sessionKey='sb-ncosmmesecpqhzfikpmn-auth-token';
const registeredKey='ai_radar_unique_visitor_registered_v1';
const prefix='ai_radar_pending_open_v2:';
const signalPrefix='ai_radar_pending_signal_v1:';
for(const dir of ['topics','archive']){
  const folder=new URL('../'+dir+'/',import.meta.url);
  for(const file of fs.readdirSync(folder,{recursive:true}).filter(f=>f.endsWith('index.html'))){
    const page=read(dir+'/'+file.replaceAll('\\','/'));
    assert.equal(page.split('assets/visitor-tracker.js').length,2,'one tracker on '+file);
  }
}
assert.equal((html.match(/id="visitorTracker"/g)||[]).length,1);
assert.ok(html.includes('defer src="./assets/visitor-tracker.js"'));
assert.ok(!html.includes('APP_OPEN_EVENT_ID'),'shell must not have a second counting engine');

function browser(options={}){
  const storage=options.storage instanceof Map?options.storage:new Map(Object.entries(options.storage||{}));
  const calls=[],timers=new Map(),listeners={window:{},document:{}};
  const opens=options.opens||new Set(),uniques=options.uniques||new Set();
  let serial=0;
  const localStorage={
    get length(){return storage.size;},
    key(i){return [...storage.keys()][i];},
    getItem(k){if(options.blocked)throw Error('storage blocked');return storage.get(k)||null;},
    setItem(k,v){if(options.blocked)throw Error('storage blocked');storage.set(k,v);},
    removeItem(k){if(options.blocked)throw Error('storage blocked');storage.delete(k);}
  };
  const listen=surface=>(name,fn)=>(listeners[surface][name]??=[]).push(fn);
  const setTimeout=(fn,ms)=>{const id=++serial;timers.set(id,{fn,ms});return id;};
  const clearTimeout=id=>timers.delete(id);
  const document={visibilityState:options.hidden?'hidden':'visible',referrer:options.referrer||'',addEventListener:listen('document')};
  const window={addEventListener:listen('window'),navigator:{webdriver:!!options.webdriver}};
  const ctx={window,document,localStorage,crypto:webcrypto,TextEncoder,Uint8Array,AbortController,URL,
    setTimeout,clearTimeout,location:{href:'https://reiki-ai-apps.github.io/AI-/',hostname:'reiki-ai-apps.github.io',pathname:'/AI-/',hash:'',...options.location},
    fetch:async(url,request)=>{
      const name=url.split('/').at(-1),body=JSON.parse(request.body);
      calls.push({name,body});
      if(options.respond){const result=await options.respond(name,body);if(result!==undefined)return result;}
      if(name==='record_app_open_v3'||name==='record_app_open_v2'||name==='record_app_open')opens.add(body.p_event_id);
      if(name==='register_unique_visitor')uniques.add(body.p_visitor_key_hash);
      return {ok:true,json:async()=>name==='get_my_membership'?{access_source:'none'}:true};
    }
  };
  vm.runInNewContext(tracker,ctx);
  const settle=async()=>{
    // crypto.subtle completes on a real worker; flush also waits for the in-flight attempt.
    await window.aiRadarAnalytics.flush();
    await new Promise(resolve=>setImmediate(resolve));
  };
  const emit=(surface,name,event={})=>{for(const fn of listeners[surface][name]||[])fn(event);};
  const visible=async value=>{document.visibilityState=value?'visible':'hidden';emit('document','visibilitychange');await settle();};
  const fire=async ms=>{
    const selected=[...timers].filter(([,t])=>t.ms===ms);
    assert.ok(selected.length,'expected timer '+ms);
    for(const [id,t] of selected){timers.delete(id);t.fn();}
    await settle();
  };
  return {options,storage,calls,timers,opens,uniques,ctx,settle,emit,visible,fire,
    queue:()=>[...storage.keys()].filter(k=>k.startsWith(prefix))};
}
for(const early of [true,false]){
  const b=browser();
  const signals=()=>b.calls.filter(x=>x.name==='mark_reader_signal');
  if(!early)await b.settle();
  b.emit('document','click',{isTrusted:false});assert.equal(signals().length,0);
  b.emit('document','pointerdown',{isTrusted:true});await b.settle();
  b.emit('document','click',{isTrusted:true});await b.settle();
  const open=b.calls.find(x=>x.name==='record_app_open_v3').body;
  assert.equal(b.opens.size,1);assert.equal(signals().length,1);
  assert.deepEqual(signals()[0].body,{p_event_id:open.p_event_id,p_visitor_key_hash:open.p_visitor_key_hash,p_automated:false});
}
{
  const b=browser({webdriver:true});await b.settle();
  b.emit('document','wheel',{isTrusted:true});await b.settle();
  assert.deepEqual(b.calls.filter(x=>x.name==='mark_reader_signal').map(x=>x.body.p_automated),[true]);
}

for(const next of ['timer','reload','operator','expired']){
  let offline=true;
  const b=browser({respond:async name=>{if(name==='mark_reader_signal'&&offline)throw Error('offline');}});
  await b.settle();
  b.emit('document','touchstart',{isTrusted:true});
  await new Promise(resolve=>setImmediate(resolve));
  const id=[...b.opens][0],key=signalPrefix+id;
  assert.ok(b.storage.has(key));
  assert.equal(b.queue().length,0,'acknowledged opening is never queued again');
  assert.ok(!b.storage.get(key).includes('hash'));
  offline=false;
  if(next==='expired')b.storage.set(key,JSON.stringify({id,createdAt:Date.now()-86400001,automated:false}));
  const restored=next==='timer'?b:browser({storage:b.storage,opens:b.opens,hidden:next==='operator'});
  if(next==='operator')restored.ctx.window.aiRadarAnalytics.identityChanged(true);
  if(next==='timer')await b.fire(4000);
  await restored.settle();
  const marks=restored.calls.filter(c=>c.name==='mark_reader_signal');
  assert.equal(marks.length,next==='timer'?2:next==='reload'?1:0,next);
  for(const mark of marks)assert.equal(mark.body.p_event_id,id);
  assert.equal(b.storage.has(key),false,next);
  assert.equal(restored.calls.filter(c=>c.name==='record_app_open_v3'&&c.body.p_event_id===id).length,next==='timer'?1:0);
}
for(const pathname of ['/AI-/topics/ai-tools/','/AI-/archive/']){
  const b=browser({location:{pathname,href:'https://reiki-ai-apps.github.io'+pathname}});
  await b.settle();
  assert.equal(b.calls.find(c=>c.name==='record_app_open_v3').body.p_landing,'');
  assert.ok(!b.calls.some(c=>c.name==='mark_reader_signal'),'passive visit remains unconfirmed');
}
for(const [label,options,expected] of [
  ['reader',{},1],
  ['returning reader',{storage:{[registeredKey]:'1'}},1],
  ['expired former account',{storage:{[sessionKey]:JSON.stringify({user:{id:'old'},access_token:'expired',expires_at:1})}},1],
  ['malformed former session',{storage:{[sessionKey]:'broken'}},1],
  ['non-operator session',{storage:{[sessionKey]:JSON.stringify({user:{id:'reader'},access_token:'reader-token'})}},1],
  ['known owner',{storage:{[operatorKey]:JSON.stringify({userId:'owner',isOperator:true})}},0],
  ['owner after logout',{storage:{[excludedKey]:'1'}},0],
  ['operator entry',{location:{hash:'#operator'}},0],
  ['preview',{location:{hostname:'localhost'}},0],
  ['another project',{location:{pathname:'/other/'}},0],
  ['blocked storage',{blocked:true},1],
]){
  const b=browser(options);await b.settle();
  assert.equal(b.opens.size,expected,label);
  if(label==='reader')assert.equal(b.uniques.size,1);
  if(label==='returning reader'||label==='blocked storage')assert.equal(b.uniques.size,0);
  if(!expected)assert.equal(b.calls.length,0,label+' must not send analytics');
}
{
  const b=browser();await b.settle();
  b.emit('window','pageshow');b.emit('window','focus');
  await Promise.all([b.settle(),b.settle()]);
  assert.equal(b.opens.size,1,'pageshow/focus/flush must not duplicate initial opening');
  await b.visible(false);await b.visible(true);
  b.emit('window','pageshow');await b.settle();
  assert.equal(b.opens.size,2,'PWA resume counts exactly once');
  b.emit('window','pagehide');b.emit('window','pageshow');await b.settle();
  assert.equal(b.opens.size,3,'BFCache restore counts once');
  assert.equal(b.uniques.size,1,'repeat openings never add another unique browser');
  assert.equal(b.queue().length,0);
  vm.runInNewContext(tracker,b.ctx);await b.settle();
  assert.equal(b.opens.size,3,'duplicate script injection must not install another engine');
}
{
  const b=browser({hidden:true});await b.settle();
  assert.equal(b.opens.size,0,'background loaded pages are not yet openings');
  await b.visible(true);assert.equal(b.opens.size,1);
}
{
  const saved=new Map(),opens=new Set();
  const b=browser({storage:saved,opens,respond:async()=>{throw Error('offline');}});
  await b.settle();assert.equal(b.queue().length,1);
  const first=JSON.parse(saved.get(b.queue()[0])).id;
  const restored=browser({storage:saved,opens});await restored.settle();
  assert.equal(opens.size,2,'failed opening survives reload alongside new opening');
  assert.ok(opens.has(first),'retry retains original event UUID');
  assert.equal(restored.queue().length,0);
}
{
  const opens=new Set();let fail=true;
  const b=browser({opens,respond:async(name,body)=>{
    if(name==='record_app_open_v3'&&fail){opens.add(body.p_event_id);throw Error('acknowledgement lost');}
  }});
  await b.settle();assert.equal(b.queue().length,1);fail=false;
  await b.fire(4000);
  assert.equal(opens.size,1,'server commit followed by retry cannot double count');
  const ids=b.calls.filter(c=>c.name==='record_app_open_v3').map(c=>c.body.p_event_id);
  assert.equal(new Set(ids).size,1);
}
{
  let fail=true;
  const b=browser({respond:async name=>{if(name==='register_unique_visitor'&&fail)throw Error('unique failure');}});
  await b.settle();assert.equal(b.opens.size,1,'unique failure does not block daily open');
  fail=false;await b.fire(4000);assert.equal(b.uniques.size,1);assert.equal(b.opens.size,1);
}
{
  let fail=true;
  const b=browser({respond:async name=>name==='record_app_open_v3'&&fail?{ok:true,json:async()=>false}:undefined});
  await b.settle();assert.equal(b.queue().length,1,'false acknowledgement retains pending event');
  fail=false;b.emit('window','online');await b.settle();assert.equal(b.opens.size,1);
}
{
  const b=browser({storage:{[registeredKey]:'1'},respond:async()=>({ok:true,json:()=>new Promise(()=>{})})});
  // Wait for fetch headers; the body stalls forever.
  await new Promise(resolve=>setImmediate(resolve));
  await b.fire(8000);
  assert.equal(b.queue().length,1,'body timeout retains the event and releases in-flight lock');
  b.options.respond=null;await b.fire(4000);assert.equal(b.opens.size,1);
}
{
  const storage=new Map([[sessionKey,JSON.stringify({user:{id:'owner'},access_token:'owner-token'})]]);
  const b=browser({storage,respond:async name=>name==='get_my_membership'?{ok:true,json:async()=>({access_source:'operator_grant'})}:undefined});
  await b.settle();assert.equal(b.opens.size,0);assert.equal(b.uniques.size,0);
  assert.equal(storage.get(excludedKey),'1');assert.equal(b.queue().length,0);
  storage.delete(sessionKey);storage.delete(operatorKey);
  const after=browser({storage});await after.settle();assert.equal(after.calls.length,0,'logout preserves owner exclusion');
}
{
  let fail=true;
  const b=browser({storage:{[sessionKey]:JSON.stringify({user:{id:'reader'},access_token:'token'})},
    respond:async name=>{if(name==='get_my_membership'&&fail)throw Error('identity lookup offline');}});
  await b.settle();assert.equal(b.opens.size,0,'uncertain active account waits for verification');
  fail=false;await b.fire(4000);assert.equal(b.opens.size,1);
}
for(const [options,expected] of [
  [{referrer:'https://www.google.com/search?q=private'},'google'],
  [{referrer:'https://www.bing.com/search?q=private'},'bing'],
  [{referrer:'https://search.yahoo.co.jp/search?p=private'},'yahoo'],
  [{referrer:'https://duckduckgo.com/?q=private'},'duckduckgo'],
  [{referrer:'https://search.brave.com/search?q=private'},'brave'],
  [{referrer:'https://google.com.evil.example/search?q=private'},'other'],
  [{referrer:'https://search.yahoo.co.jp.evil.example/search'},'other'],
  [{location:{href:'https://reiki-ai-apps.github.io/AI-/?utm_source=x&utm_medium=social'}},'x'],
  [{referrer:'https://m.youtube.com/watch?v=test'},'youtube'],
  [{referrer:'https://t.co/private-token'},'x'],
  [{location:{href:'https://reiki-ai-apps.github.io/AI-/?utm_source=youtube&utm_campaign=secret'}},'youtube'],
  ...['instagram','note','facebook'].map(source=>[{location:{href:'https://reiki-ai-apps.github.io/AI-/?utm_source='+source+'&utm_medium=social'}},source]),
  // KIZASHI's existing Instagram bio uses Meta's short "ig" tag.
  // It must work even when the in-app browser omits document.referrer.
  [{location:{href:'https://reiki-ai-apps.github.io/AI-/?utm_source=ig&utm_medium=social&utm_content=link_in_bio&fbclid=private'}},'instagram'],
  [{location:{href:'https://reiki-ai-apps.github.io/AI-/?utm_source=IG&utm_medium=social'}},'instagram'],
  [{location:{href:'https://reiki-ai-apps.github.io/AI-/?utm_source=ig'},referrer:'https://unknown.example/private'},'instagram'],
  [{location:{href:'https://reiki-ai-apps.github.io/AI-/?utm_source=ig.evil.example'}},'direct_unknown'],
  [{location:{href:'https://reiki-ai-apps.github.io/AI-/?utm_source=unrecognized'},referrer:'https://t.co/example'},'x'],
  [{location:{href:'https://reiki-ai-apps.github.io/AI-/?utm_source=unrecognized'}},'direct_unknown'],
  [{referrer:'https://reiki-ai-apps.github.io/AI-/articles/example/'},'internal'],
  [{referrer:'https://unknown.example/private'},'other'],[{},'direct_unknown']
]){
  const b=browser(options);await b.settle();
  const event=b.calls.find(c=>c.name==='record_app_open_v3').body;
  assert.equal(event.p_source_group,expected);assert.match(event.p_visitor_key_hash,/^[0-9a-f]{64}$/);
  assert.ok(Number.isFinite(Date.parse(event.p_occurred_at)));
  assert.ok(!JSON.stringify(event).includes('secret')&&!JSON.stringify(event).includes('private'));
  await b.visible(false);await b.visible(true);
  assert.equal(b.calls.filter(c=>c.name==='record_app_open_v3').at(-1).body.p_source_group,'direct_unknown','resume is not another original campaign referral');
}
{
  const storage=new Map(),opens=new Set();
  const b=browser({storage,opens,respond:async name=>(name==='record_app_open_v3'||name==='record_app_open_v2')?{ok:false,status:404}:undefined});
  await b.settle();assert.equal(opens.size,1,'legacy total works before SQL migration');
  assert.equal(b.queue().length,1,'details retained for later migration');
  const first=JSON.parse(storage.get(b.queue()[0]));assert.equal(first.legacy,true);
  const restored=browser({storage,opens});await restored.settle();
  assert.equal(opens.size,2,'enrich old UUID and record new opening, never duplicate the fallback');
  assert.equal(restored.queue().length,0);
  assert.ok(restored.calls.some(c=>c.name==='record_app_open_v3'&&c.body.p_event_id===first.id));
}
{
  const storage=new Map(),opens=new Set();
  for(let i=0;i<60;i++){
    const id=webcrypto.randomUUID();opens.add(id);
    storage.set(prefix+id,JSON.stringify({id,createdAt:Date.now()-60000-i,legacy:true}));
  }
  const b=browser({storage,opens,respond:async name=>(name==='record_app_open_v3'||name==='record_app_open_v2')?{ok:false,status:404}:undefined});
  await b.settle();assert.equal(opens.size,61,'old migration backlog cannot block the new daily counter');
}
{
  const b=browser({location:{href:'https://reiki-ai-apps.github.io/AI-/guides/meeting-notes/?utm_source=x&utm_campaign=kizashi-20260930-minutes-x-01',pathname:'/AI-/guides/meeting-notes/'}});
  await b.settle();
  const event=b.calls.find(c=>c.name==='record_app_open_v3').body;
  assert.equal(event.p_campaign,'kizashi-20260930-minutes-x-01');
  assert.equal(event.p_landing,'guide-meeting-notes');assert.equal(event.p_page_kind,'article');
  await b.visible(false);await b.visible(true);
  assert.equal(b.calls.filter(c=>c.name==='record_app_open_v3').at(-1).body.p_campaign,'','resume is not another post click');
}
{
  const b=browser({respond:async name=>name==='record_app_open_v3'?{ok:false,status:404}:undefined});
  await b.settle();assert.equal(b.opens.size,1);assert.equal(b.queue().length,0);
  assert.ok(b.calls.some(c=>c.name==='record_app_open_v2'),'rolling migration uses v2 if v3 is missing');
}
{
  const b=browser({respond:async name=>name==='record_app_open_v3'?{ok:false,status:500}:undefined});
  await b.settle();assert.equal(b.queue().length,1);
  assert.ok(!b.calls.some(c=>c.name==='record_app_open_v2'),'server errors must not discard campaign metadata');
}
console.log('Shared analytics passed: v3 campaign privacy, resume exclusion, v2 compatibility, idempotent offline retries and operator exclusion.');
