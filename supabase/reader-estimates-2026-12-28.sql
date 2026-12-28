-- Reclassify at read time only. No new tracking, grants or changes to raw events.
-- Keep the original 680-second crawler signature for historical comparisons.
create or replace view radar_private.reader_events with (security_invoker=true) as
with base as materialized (
 select e.*,coalesce(e.occurred_at,e.opened_at) at time zone 'Asia/Tokyo' as time_jst,
   s.state,coalesce(c.campaign,'') as campaign,
   count(*) over(partition by e.visitor_key_hash) as visits
 from public.app_open_events e left join radar_private.reader_signals s using(event_id)
 left join radar_private.open_campaigns c using(event_id)
), gaps as (
 select event_id,opened_at, time_jst::date as day,
  extract(epoch from opened_at-lag(opened_at) over(partition by time_jst::date order by opened_at,event_id)) gap
 from base where page_kind='article' and source_group='direct_unknown' and campaign=''
 and visitor_key_hash is not null and visits=1 and state is distinct from 'interaction'
), runs as (
 select *,sum(case when gap<=5 or (gap between 660 and 4100 and abs(gap-680*round(gap/680))<=20)
   then 0 else 1 end) over(partition by day order by opened_at,event_id) batch
 from gaps
), periodic as (
 select day,batch from runs group by day,batch having count(*)>=6
 and count(*) filter(where gap between 660 and 700)>=4 and max(opened_at)-min(opened_at)>=interval '54 minutes'
), passive as (
 -- Only untagged direct traffic without interactions. Separate returning
 -- browsers from the stream of one-off landings, and never mix page kinds.
 select event_id,opened_at,time_jst::date as day,page_kind,
        case when visits>1 then visitor_key_hash else '' end as repeat_key
 from base where state='pending' and visitor_key_hash is not null
   and source_group='direct_unknown' and campaign=''
), ordered as (
 select *,lag(opened_at) over w as prev,lag(opened_at,4) over w as fourth,
   lag(opened_at,6) over w as sixth,row_number() over w as seq
 from passive window w as (partition by day,page_kind,repeat_key order by opened_at,event_id)
), clustered as (
 select *,sum(case when opened_at-prev<=interval '5 seconds' then 0 else 1 end) over w as pack,
   -- Mark the entire burst including the first landing, not just its tail.
   bool_or(opened_at-fourth<=interval '10 seconds') over (w rows between current row and 4 following)
   or bool_or(opened_at-sixth<=interval '90 seconds' and paired>=3) over (w rows between current row and 6 following) as burst
 from (
   select *,count(*) filter(where opened_at-prev<=interval '5 seconds')
     over (partition by day,page_kind,repeat_key order by seq rows between 5 preceding and current row) paired
   from ordered
 ) o window w as (partition by day,page_kind,repeat_key order by seq)
), ticks as (
 select day,page_kind,repeat_key,pack,
   extract(epoch from min(opened_at)-lag(min(opened_at)) over
     (partition by day,page_kind,repeat_key order by pack)) as gap
 from clustered group by day,page_kind,repeat_key,pack
), windows as (
 select *,array_agg(gap) over (partition by day,page_kind,repeat_key order by pack
   rows between 4 preceding and current row) as gaps from ticks
), rhythm as (
 -- Six successive arrivals on a common cadence. Allow skipped ticks, but
 -- require at least three actual single intervals, not arbitrary multiples.
 select w.*,cardinality(gaps)=5 and array_position(gaps,null) is null
   and step>=10 and (select count(*) filter(where g<1.5*step)>=3
   and bool_and(round(g/step) between 1 and 3 and abs(g-step*round(g/step))<=step*0.12)
   from unnest(gaps) g) as matched
 from windows w cross join lateral (
   select percentile_disc(0.5) within group (order by g) step from unnest(gaps) g
 ) m
), flagged as (
 select *,bool_or(matched) over (partition by day,page_kind,repeat_key order by pack
   rows between current row and 5 following) as regular from rhythm
), suspicious as (
 select c.event_id from clustered c join flagged f using(day,page_kind,repeat_key,pack)
 where c.burst or f.regular
 union all
 select r.event_id from runs r join periodic p using(day,batch)
), scored as (
 select b.*,case when b.state in ('automated','log_pattern') or b.event_id in (select event_id from suspicious) then 'bot'
  when b.visitor_key_hash is null then 'unknown'
  when b.state in ('interaction','pending') then 'reader' else 'legacy' end as verdict
 from base b
)
select *,min(time_jst) filter(where verdict in ('reader','legacy')) over(partition by visitor_key_hash) as first_jst
from scored;
revoke all on radar_private.reader_events from public,anon,authenticated;
