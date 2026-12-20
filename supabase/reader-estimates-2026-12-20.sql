-- Existing opens and unique visitor records stay untouched. No IP, UA or input values retained.
create table if not exists radar_private.reader_signals (
 event_id uuid primary key references public.app_open_events(event_id) on delete cascade,
 state text not null check (state in ('pending','interaction','automated','log_pattern'))
);
alter table radar_private.reader_signals enable row level security;
revoke all on radar_private.reader_signals from public,anon,authenticated;

create or replace function radar_private.init_reader_signal() returns trigger
language plpgsql security invoker set search_path='' as $$
declare ua text:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'user-agent','');
begin
 insert into radar_private.reader_signals(event_id,state) values(new.event_id,
   case when ua ~* '(bot\M|bot/|googlebot|bingbot|crawler|spider|headlesschrome|lighthouse|slurp|facebookexternalhit|preview/|curl/|python-requests|wget/|playwright|puppeteer)' then 'automated' else 'pending' end)
 on conflict do nothing;
 return new;
end $$;
revoke all on function radar_private.init_reader_signal() from public,anon,authenticated;
create or replace trigger init_reader_signal after insert on public.app_open_events
for each row execute function radar_private.init_reader_signal();

-- Bind evidence to the original random event and browser; reveal no match information.
create or replace function radar_private.mark_reader_signal(p_event_id uuid,p_visitor_key_hash text,p_automated boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_automated is null or p_visitor_key_hash is null or p_visitor_key_hash !~ '^[0-9a-f]{64}$' then return true; end if;
 update radar_private.reader_signals s set state=case when p_automated then 'automated' else 'interaction' end
 from public.app_open_events e
 where s.event_id=p_event_id and e.event_id=s.event_id and e.visitor_key_hash=p_visitor_key_hash
   and e.opened_at>=now()-interval '1 day' and s.state='pending';
 return true;
end $$;
create or replace function public.mark_reader_signal(p_event_id uuid,p_visitor_key_hash text,p_automated boolean)
returns boolean language sql security invoker set search_path='' as $$
 select radar_private.mark_reader_signal(p_event_id,p_visitor_key_hash,p_automated);
$$;
revoke all on function radar_private.mark_reader_signal(uuid,text,boolean),public.mark_reader_signal(uuid,text,boolean) from public;
grant execute on function radar_private.mark_reader_signal(uuid,text,boolean),public.mark_reader_signal(uuid,text,boolean) to anon,authenticated;

-- Require a run of at least six distinct, regularly spaced direct landings.
-- A burst alone, a single article, a shared network or an absent referrer are not enough.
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
), scored as (
 select b.*,case when b.state in ('automated','log_pattern') or p.batch is not null then 'bot'
  when b.state='pending' or b.visitor_key_hash is null then 'unknown'
  when b.state='interaction' then 'reader' else 'legacy' end as verdict
 from base b left join runs r using(event_id) left join periodic p using(day,batch)
)
select *,min(time_jst) filter(where verdict in ('reader','legacy')) over(partition by visitor_key_hash) as first_jst
from scored;
revoke all on radar_private.reader_events from public,anon,authenticated;

create or replace function radar_private.reader_insights(p_period text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_today date := (now() at time zone 'Asia/Tokyo')::date;
  v_from date;
  v_to date;
  v_result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from public.plan_grants g
    where g.user_id = auth.uid() and g.active = true and g.reason = 'operator'
      and (g.expires_at is null or g.expires_at > now())
  ) then
    raise insufficient_privilege using message='operator access required';
  end if;
  if p_period not in ('today','yesterday','7d','30d','all') or p_period is null then
    raise invalid_parameter_value using message='invalid period';
  end if;
  v_to := case when p_period='yesterday' then v_today else v_today+1 end;
  v_from := case p_period when 'today' then v_today when 'yesterday' then v_today-1
    when '7d' then v_today-6 when '30d' then v_today-29
    else coalesce((select min((coalesce(occurred_at,opened_at) at time zone 'Asia/Tokyo')::date) from public.app_open_events),v_today) end;
  with scored as materialized (select * from radar_private.reader_events),
  period_events as (select * from scored where time_jst>=v_from and time_jst<v_to),
  events as (select * from period_events where verdict in ('reader','legacy')),
  browsers as (
    select visitor_key_hash, bool_or(verdict in ('reader','legacy')) accepted, bool_or(verdict='bot') suspect
    from period_events where visitor_key_hash is not null group by visitor_key_hash
  ), days as (
    select time_jst::date as day,count(*) as opens,count(distinct visitor_key_hash) as unique_browsers,
      count(distinct visitor_key_hash) filter(where first_jst::date=time_jst::date) as new_browsers,
      count(distinct visitor_key_hash) filter(where first_jst::date<time_jst::date) as returning_browsers,
      count(*) filter(where visitor_key_hash is null) as unknown_opens
    from events group by 1
  ), sources as (
    select coalesce(source_group,'unrecorded') as source,count(*) as opens,
      count(distinct visitor_key_hash) as unique_browsers from events group by 1
  ), hours as (
    select extract(hour from time_jst)::integer as hour,count(*) as opens from events group by 1
  ) select jsonb_build_object(
    'version',1,'timezone','Asia/Tokyo','period',p_period,'from',v_from,'through',v_to-1,'as_of',now(),
    'details_started_at',(select min(opened_at) from public.app_open_events where occurred_at is not null),
    'filter_version',1,
    'excluded',(select jsonb_build_object('automated',count(*) filter(where not accepted and suspect),
      'pending',count(*) filter(where not accepted and not suspect),'raw_browsers',count(*),
      'unidentified_opens',(select count(*) from period_events where visitor_key_hash is null),
      'legacy_browsers',(select count(distinct visitor_key_hash) from events where verdict='legacy')) from browsers),
    'totals',(select jsonb_build_object('opens',count(*),'unique_browsers',count(distinct visitor_key_hash))
      from scored where verdict in ('reader','legacy')),
    'summary',(select jsonb_build_object('opens',count(*),'unique_browsers',count(distinct visitor_key_hash),
      'new_browsers',count(distinct visitor_key_hash) filter(where first_jst::date>=v_from),
      'returning_browsers',count(distinct visitor_key_hash) filter(where first_jst::date<v_from),
      'unknown_opens',count(*) filter(where visitor_key_hash is null)) from events),
    'daily',(select jsonb_agg(jsonb_build_object('day',g::date,'opens',coalesce(d.opens,0),
      'unique_browsers',coalesce(d.unique_browsers,0),'new_browsers',coalesce(d.new_browsers,0),
      'returning_browsers',coalesce(d.returning_browsers,0),'unknown_opens',coalesce(d.unknown_opens,0)) order by g)
      from generate_series(v_from::timestamp,(v_to-1)::timestamp,interval '1 day') g left join days d on d.day=g::date),
    'sources',coalesce((select jsonb_agg(to_jsonb(s) order by s.opens desc,s.source) from sources s),'[]'::jsonb),
    'hourly',(select jsonb_agg(jsonb_build_object('hour',h,'opens',coalesce(hours.opens,0)) order by h)
      from generate_series(0,23) h left join hours on hours.hour=h)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function radar_private.reader_insights(text) from public,anon;
grant execute on function radar_private.reader_insights(text) to authenticated;
create or replace function public.operator_access_insights(p_period text default '7d')
returns jsonb language sql stable security invoker set search_path='' as $$
 select radar_private.reader_insights(p_period);
$$;
revoke all on function public.operator_access_insights(text) from public,anon;
grant execute on function public.operator_access_insights(text) to authenticated;

create or replace function radar_private.campaign_insights(p_days integer default 14)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_from timestamptz; v_to timestamptz; v_result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.plan_grants g where g.user_id=auth.uid()
 and g.active and g.reason='operator' and (g.expires_at is null or g.expires_at>now()))
 then raise insufficient_privilege using message='operator access required'; end if;
 if p_days is null or p_days<1 or p_days>90 then raise invalid_parameter_value using message='invalid days'; end if;
 v_to:=(((now() at time zone 'Asia/Tokyo')::date+1)::timestamp at time zone 'Asia/Tokyo');
 v_from:=v_to-make_interval(days=>p_days);
 with accepted as materialized (select * from radar_private.reader_events where verdict in ('reader','legacy')), entries as (
 select c.campaign,c.landing,e.source_group,e.visitor_key_hash,e.occurred_at,e.first_jst as first_seen_jst
 from radar_private.open_campaigns c join accepted e using(event_id)

 where e.occurred_at>=v_from and e.occurred_at<v_to and c.campaign<>''
 ), groups as (
 select campaign,landing,source_group as source,count(*) as opens,count(distinct visitor_key_hash) as unique_browsers,
 count(distinct visitor_key_hash) filter(where first_seen_jst::date=(occurred_at at time zone 'Asia/Tokyo')::date) as new_browsers,
 count(distinct visitor_key_hash) filter(where exists(
 select 1 from accepted r where r.visitor_key_hash=entries.visitor_key_hash
 and (coalesce(r.occurred_at,r.opened_at) at time zone 'Asia/Tokyo')::date>(entries.occurred_at at time zone 'Asia/Tokyo')::date
 and coalesce(r.occurred_at,r.opened_at)<v_to)) as returned_browsers
 from entries group by 1,2,3
 ) select jsonb_build_object('version',1,'days',p_days,'timezone','Asia/Tokyo',
 'from',(v_from at time zone 'Asia/Tokyo')::date,'through',(v_to at time zone 'Asia/Tokyo')::date-1,
 'as_of',now(),'started_at',(select min(received_at) from radar_private.open_campaigns),
 'campaigns',coalesce((select jsonb_agg(to_jsonb(g) order by unique_browsers desc,campaign) from groups g),'[]'::jsonb)) into v_result;
 return v_result;
end $$;
revoke all on function radar_private.campaign_insights(integer) from public,anon;
grant execute on function radar_private.campaign_insights(integer) to authenticated;
notify pgrst,'reload schema';
