import fs from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href);
const db=new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create table public.plan_grants(user_id uuid,active boolean,reason text,expires_at timestamptz);
create table public.unique_visitors(visitor_key_hash text primary key, first_seen_at timestamptz default now());
create table public.app_open_events(event_id uuid primary key,opened_at timestamptz default now());
create function public.get_my_membership() returns jsonb language sql as $$select '{}'::jsonb$$;`);
const load=name=>fs.readFileSync(new URL('../supabase/'+name+'.sql',import.meta.url),'utf8');
await db.exec(load('access-insights-2026-09-17'));
await db.exec(load('campaign-attribution'));
await db.exec(`insert into public.app_open_events
 select gen_random_uuid(),t, lpad(i::text,64,'0'),t,'direct_unknown','article'
 from generate_series(1,81) i cross join lateral
 (select (((now() at time zone 'Asia/Tokyo')::date - 1)::timestamp at time zone 'Asia/Tokyo') + i*interval '680 seconds' as t) a;`);
const migration=load('reader-estimates-2026-12-20');
await db.exec(migration);
await db.exec(migration);
const mark=(n,k=n,auto=false)=>db.query("select public.mark_reader_signal($1,$2,$3)",[id(n),hash(k),auto]);
const id=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0'),hash=n=>String(n).padStart(64,'a');
const open=(n,k=n)=>db.query("select public.record_app_open_v3($1,$2,now(),'x','article','kizashi-test','home')",[id(n),hash(k)]);
const report=async period=>(await db.query('select public.operator_access_insights($1) as data',[period])).rows[0].data;
await db.exec('set role anon');
await assert.rejects(report('today'),/permission denied/);
await assert.rejects(db.query("select * from radar_private.reader_events"),/permission denied/);
await open(1);await mark(1);await mark(1);await open(1);
await open(2);await mark(2,99);
await open(3);await mark(3,3,true);await mark(3);
await open(4,1);await mark(4,1);
await db.exec(`set request.headers='{"user-agent":"Googlebot/2.1"}'`);
await open(5);await mark(5);
await db.exec('reset role;set role authenticated');
await assert.rejects(report('today'),/operator access required/);
await db.exec(`reset role;insert into plan_grants values('${id(42)}',true,'operator',null);set test.uid='${id(42)}';set role authenticated`);
const result=await report('today');
assert.equal(result.summary.opens,2);
assert.equal(result.summary.unique_browsers,1);
assert.equal(result.summary.new_browsers,1);
assert.equal(result.excluded.automated,2);
assert.equal(result.excluded.pending,1);
assert.equal(result.excluded.raw_browsers,4);
assert.equal((await report('yesterday')).excluded.automated,81);
assert.equal((await report('all')).totals.unique_browsers,1);
assert.equal((await db.query('select public.operator_campaign_insights(14) as c')).rows[0].c.campaigns[0].opens,2);
await db.exec('reset role');
const passive=load('reader-estimates-2026-12-28');
await db.exec(passive);
await db.exec(passive);
await db.exec('set role anon');
await assert.rejects(db.query("select * from radar_private.reader_events"),/permission denied/);
await db.exec('reset role;set role authenticated');
const updated=await report('today');
assert.equal(updated.summary.opens,3);
assert.equal(updated.summary.unique_browsers,2);
assert.equal(updated.excluded.pending,0);
assert.equal(updated.excluded.automated,2);
assert.equal((await report('yesterday')).excluded.automated,81);
assert.equal((await db.query('select public.operator_campaign_insights(14) as c')).rows[0].c.campaigns[0].opens,3);
await db.exec("reset role; set request.headers='{}'");
let fixtureDay=2;
async function sample(seconds,expected,source='direct_unknown',repeat=false){
  const day=fixtureDay++;
  await db.exec(`insert into public.app_open_events
   select gen_random_uuid(),t,lpad(('${day}d'||${repeat?'1':'i'})::text,64,'f'),t,'${source}','article'
   from unnest(array[${seconds}]) with ordinality as s(sec,i)
   cross join lateral (select (((now() at time zone 'Asia/Tokyo')::date-${day})::timestamp at time zone 'Asia/Tokyo') + sec*interval '1 second' as t) a;`);
  const stats=(await db.query(`select count(*)::int n,count(*) filter(where verdict='reader')::int readers from radar_private.reader_events
    where time_jst::date=(now() at time zone 'Asia/Tokyo')::date-${day}`)).rows[0];
  assert.deepEqual(stats,{n:seconds.length,readers:expected});
}
await sample([0,90,431,444,1105,1455,1741,6857],8);
await sample([0,1,2,3],4);
await sample([0,1,2,3,4,1800],1);
await sample([0,4,4,35,38,69,70],0);
await sample([0,3197,6400,9606,12799,15995],0);
await sample([0,60,120,180,240,300],0,'direct_unknown',true);
await sample([0,1,2,3,4,5,6],7,'x');
await db.close();
console.log('Reader estimates: permissions, repeats, pending, automation, cadence and campaigns passed');
