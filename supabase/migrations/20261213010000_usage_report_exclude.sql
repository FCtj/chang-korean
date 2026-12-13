-- 사용자 현황 메일: 운영자 테스트 기기 · 캡처 기기 · 테스트 계정은 빼고 셈
-- 왜: 2026-12-13 사용자 요청 — "내 테스트 기기랑 캡처 기기는 빼고 세줘"
-- · 빼는 것: 관리자 계정(admins) + report_excluded_users 의 계정, 그 계정이 한 번이라도 로그인한 기기, report_excluded_devices 의 기기
-- · 맥(비밀 단어)에서 기기 · 계정 목록을 보고(usage_devices · usage_users) 빼기 · 되돌리기(report_exclude · report_include)
--   목록에는 이메일이 없음 (기기 번호 · 날짜 · 공부량 · 고른 나라 · 접속 나라/도시 · 표시 이름)
create table if not exists public.report_excluded_devices (
  device_id uuid primary key,
  reason text,
  created_at timestamptz not null default now()
);
create table if not exists public.report_excluded_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reason text,
  created_at timestamptz not null default now()
);
alter table public.report_excluded_devices enable row level security;
alter table public.report_excluded_users enable row level security;
revoke all on public.report_excluded_devices from public, anon, authenticated;
revoke all on public.report_excluded_users from public, anon, authenticated;

create or replace function public.report_key_ok(p_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_key is not null and exists (select 1 from report_keys where hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex'))
$$;
revoke all on function public.report_key_ok(text) from public, anon, authenticated;

-- 뺄 계정 · 기기
create or replace function public.report_ex_users()
returns table (user_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select a.user_id from admins a
  union select e.user_id from report_excluded_users e
$$;
create or replace function public.report_ex_devices()
returns table (device_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select e.device_id from report_excluded_devices e
  union select distinct d.device_id from device_activity d where d.user_id in (select user_id from report_ex_users())
  union select distinct l.device_id from login_attempts l where l.device_id is not null and l.user_id in (select user_id from report_ex_users())
$$;
revoke all on function public.report_ex_users() from public, anon, authenticated;
revoke all on function public.report_ex_devices() from public, anon, authenticated;

create or replace function public.usage_report(p_key text, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_from date := p_from;
  v_to date := p_to;
  t0 timestamptz;
  t1 timestamptz;
  r jsonb;
begin
  if not report_key_ok(p_key) then
    raise exception 'bad_key';
  end if;
  if v_from is null or v_to is null or v_to < v_from or v_to - v_from > 62 then
    raise exception 'bad_range';
  end if;
  t0 := v_from::timestamp at time zone 'Asia/Seoul';
  t1 := (v_to + 1)::timestamp at time zone 'Asia/Seoul';

  with xu as (select user_id from report_ex_users()),
  xd as (select device_id from report_ex_devices()),
  days as (
    select (v_from + g)::date as day from generate_series(0, v_to - v_from) g
  ),
  study as (
    select 'ko'::text as app, user_id, day, study_seconds from daily_activity
    where day between v_from and v_to and (study_seconds > 0 or words_seen > 0 or questions > 0)
      and user_id not in (select user_id from xu)
    union all
    select app, user_id, day, study_seconds from edition_activity
    where day between v_from and v_to and (study_seconds > 0 or words_seen > 0 or questions > 0)
      and user_id not in (select user_id from xu)
  ),
  dev as (
    select * from device_activity where device_id not in (select device_id from xd)
  ),
  anon as (
    select app, device_id, day, study_seconds, country from dev
    where user_id is null and day between v_from and v_to and (study_seconds > 0 or words_seen > 0 or questions > 0)
  ),
  firsts as (
    select app, device_id, min(day) as day from dev group by app, device_id
  ),
  newdev as (
    select app, device_id, day from firsts where day between v_from and v_to
  ),
  members as (
    select p.id, p.country, p.created_at, coalesce(u.raw_app_meta_data->>'provider', 'unknown') as provider
    from profiles p left join auth.users u on u.id = p.id
    where p.id not in (select user_id from xu)
  ),
  joined as (
    select *, (created_at at time zone 'Asia/Seoul')::date as day from members where created_at >= t0 and created_at < t1
  ),
  apps as (
    select a from (values ('ko'), ('ja'), ('en'), ('lo')) v(a)
  )
  select jsonb_build_object(
    'from', v_from,
    'to', v_to,
    'excluded_users', (select count(*) from xu),
    'excluded_devices', (select count(*) from xd),
    'members', (select count(*) from members where created_at < t1),
    'members_before', (select count(*) from members where created_at < t0),
    'signups', (select count(*) from joined),
    'signups_by_provider', (select coalesce(jsonb_object_agg(provider, n), '{}'::jsonb) from (select provider, count(*) as n from joined group by 1) x),
    'signups_by_country', (select coalesce(jsonb_object_agg(country, n), '{}'::jsonb) from (select country, count(*) as n from joined group by 1) x),
    'active_users', (select count(distinct user_id) from study),
    'anon_devices', (select count(distinct device_id) from anon),
    'new_devices', (select count(distinct device_id) from newdev),
    'study_seconds', (select coalesce(sum(study_seconds), 0) from study) + (select coalesce(sum(study_seconds), 0) from anon),
    'by_app', (
      select jsonb_object_agg(apps.a, jsonb_build_object(
        'active_users', (select count(distinct user_id) from study where app = apps.a),
        'anon_devices', (select count(distinct device_id) from anon where app = apps.a),
        'new_devices', (select count(*) from newdev where app = apps.a),
        'seconds', (select coalesce(sum(study_seconds), 0) from study where app = apps.a)
                 + (select coalesce(sum(study_seconds), 0) from anon where app = apps.a)
      )) from apps
    ),
    'device_countries', (
      select coalesce(jsonb_object_agg(c, n), '{}'::jsonb) from (
        select coalesce(country, '?') as c, count(distinct device_id) as n
        from dev where day between v_from and v_to and (study_seconds > 0 or words_seen > 0 or questions > 0)
        group by 1
      ) x
    ),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', days.day,
        'signups', (select count(*) from joined j where j.day = days.day),
        'active_users', (select count(distinct user_id) from study s where s.day = days.day),
        'anon_devices', (select count(distinct device_id) from anon a where a.day = days.day),
        'new_devices', (select count(*) from newdev n where n.day = days.day),
        'seconds', (select coalesce(sum(study_seconds), 0) from study s where s.day = days.day)
                 + (select coalesce(sum(study_seconds), 0) from anon a where a.day = days.day)
      ) order by days.day), '[]'::jsonb) from days
    ),
    'feedback_new', (select count(*) from feedback where created_at >= t0 and created_at < t1 and (user_id is null or user_id not in (select user_id from xu))),
    'feedback_open', (select count(*) from feedback where status in ('new', 'todo') and (user_id is null or user_id not in (select user_id from xu))),
    'logins', (
      select jsonb_build_object(
        'success', count(*) filter (where stage = 'success'),
        'error', count(*) filter (where stage = 'error'),
        'abandoned', count(*) filter (where stage = 'abandoned'))
      from login_attempts where created_at >= t0 and created_at < t1
        and (device_id is null or device_id not in (select device_id from xd))
        and (user_id is null or user_id not in (select user_id from xu))
    )
  ) into r;
  return r;
end;
$$;
revoke all on function public.usage_report(text, date, date) from public;
grant execute on function public.usage_report(text, date, date) to anon, authenticated;

-- 기기 목록 (빼기 전 확인용)
create or replace function public.usage_devices(p_key text, p_since date default null)
returns table (
  device_id uuid, apps text, first_day date, last_day date, days int, seconds bigint, words bigint, questions bigint,
  country text, native text, geo_country text, geo_city text, first_seen timestamptz, last_seen timestamptz,
  users uuid[], admin boolean, excluded boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not report_key_ok(p_key) then
    raise exception 'bad_key';
  end if;
  return query
  select d.device_id,
         string_agg(distinct d.app, ','),
         min(d.day), max(d.day), count(distinct d.day)::int,
         sum(d.study_seconds)::bigint, sum(d.words_seen)::bigint, sum(d.questions)::bigint,
         max(d.country), max(d.native), max(d.geo_country), max(d.geo_city),
         min(d.first_seen), max(d.last_seen),
         coalesce(array_agg(distinct d.user_id) filter (where d.user_id is not null), '{}'),
         bool_or(d.user_id in (select a.user_id from admins a)),
         d.device_id in (select x.device_id from report_ex_devices() x)
  from device_activity d
  group by d.device_id
  having p_since is null or max(d.day) >= p_since
  order by min(d.first_seen) desc;
end;
$$;
revoke all on function public.usage_devices(text, date) from public;
grant execute on function public.usage_devices(text, date) to anon, authenticated;

-- 계정 목록 (이메일 없음)
create or replace function public.usage_users(p_key text)
returns table (
  user_id uuid, display_name text, country text, provider text, created_at timestamptz, last_sign_in timestamptz,
  admin boolean, excluded boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not report_key_ok(p_key) then
    raise exception 'bad_key';
  end if;
  return query
  select p.id, p.display_name, p.country, coalesce(u.raw_app_meta_data->>'provider', 'unknown'), p.created_at, u.last_sign_in_at,
         p.id in (select a.user_id from admins a),
         p.id in (select x.user_id from report_ex_users() x)
  from profiles p left join auth.users u on u.id = p.id
  order by p.created_at;
end;
$$;
revoke all on function public.usage_users(text) from public;
grant execute on function public.usage_users(text) to anon, authenticated;

-- 빼기 · 되돌리기
create or replace function public.report_exclude(p_key text, p_devices uuid[] default '{}', p_users uuid[] default '{}', p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  nd int;
  nu int;
begin
  if not report_key_ok(p_key) then
    raise exception 'bad_key';
  end if;
  insert into report_excluded_devices (device_id, reason)
    select unnest(coalesce(p_devices, '{}')), left(p_reason, 200) on conflict (device_id) do update set reason = excluded.reason;
  get diagnostics nd = row_count;
  insert into report_excluded_users (user_id, reason)
    select u, left(p_reason, 200) from unnest(coalesce(p_users, '{}')) u where exists (select 1 from auth.users where id = u)
    on conflict (user_id) do update set reason = excluded.reason;
  get diagnostics nu = row_count;
  return jsonb_build_object('devices', nd, 'users', nu);
end;
$$;
create or replace function public.report_include(p_key text, p_devices uuid[] default '{}', p_users uuid[] default '{}')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  nd int;
  nu int;
begin
  if not report_key_ok(p_key) then
    raise exception 'bad_key';
  end if;
  delete from report_excluded_devices where device_id = any(coalesce(p_devices, '{}'));
  get diagnostics nd = row_count;
  delete from report_excluded_users where user_id = any(coalesce(p_users, '{}'));
  get diagnostics nu = row_count;
  return jsonb_build_object('devices', nd, 'users', nu);
end;
$$;
revoke all on function public.report_exclude(text, uuid[], uuid[], text) from public;
revoke all on function public.report_include(text, uuid[], uuid[]) from public;
grant execute on function public.report_exclude(text, uuid[], uuid[], text) to anon, authenticated;
grant execute on function public.report_include(text, uuid[], uuid[]) to anon, authenticated;
