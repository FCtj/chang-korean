-- 매일 사용자 현황 메일 (tools/report/) 용 숫자 함수
-- 왜: 운영자 맥의 launchd 가 밤마다 숫자를 받아 메일로 보냄. 관리자 화면 함수(admin_*)는 로그인한 관리자만 부를 수 있어서
--     맥에서 혼자 부를 수 있는 함수가 따로 필요함.
-- · 숫자(개수 · 합)만 돌려줌 — 이름 · 이메일 · 계정 번호 같은 개인정보는 없음
-- · 비밀 단어(맥의 ~/.config/chang-report/key)를 아는 쪽만 부를 수 있음. 서버에는 단어의 sha256 만 둠
--   (해시는 저장소에 넣지 않음 — 사용자가 SQL 편집기에서 report_keys 에 한 줄 넣음)
-- · 날짜는 한국 시간 기준 (메일을 한국 시간 밤에 보냄)
create table if not exists public.report_keys (
  hash text primary key check (hash ~ '^[0-9a-f]{64}$'),
  note text,
  created_at timestamptz not null default now()
);
alter table public.report_keys enable row level security;
revoke all on public.report_keys from public, anon, authenticated;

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
  if p_key is null or not exists (
    select 1 from report_keys where hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
  ) then
    raise exception 'bad_key';
  end if;
  if v_from is null or v_to is null or v_to < v_from or v_to - v_from > 62 then
    raise exception 'bad_range';
  end if;
  t0 := v_from::timestamp at time zone 'Asia/Seoul';
  t1 := (v_to + 1)::timestamp at time zone 'Asia/Seoul';

  with days as (
    select (v_from + g)::date as day from generate_series(0, v_to - v_from) g
  ),
  -- 로그인한 계정의 공부 (실제로 공부한 줄만)
  study as (
    select 'ko'::text as app, user_id, day, study_seconds from daily_activity
    where day between v_from and v_to and (study_seconds > 0 or words_seen > 0 or questions > 0)
    union all
    select app, user_id, day, study_seconds from edition_activity
    where day between v_from and v_to and (study_seconds > 0 or words_seen > 0 or questions > 0)
  ),
  -- 로그인하지 않은 기기의 공부
  anon as (
    select app, device_id, day, study_seconds, country from device_activity
    where user_id is null and day between v_from and v_to and (study_seconds > 0 or words_seen > 0 or questions > 0)
  ),
  -- 처음 온 기기 (그 앱에서 처음 기록된 날이 기간 안)
  firsts as (
    select app, device_id, min(day) as day from device_activity group by app, device_id
  ),
  newdev as (
    select app, device_id, day from firsts where day between v_from and v_to
  ),
  members as (
    select p.id, p.country, p.created_at, coalesce(u.raw_app_meta_data->>'provider', 'unknown') as provider
    from profiles p left join auth.users u on u.id = p.id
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
        from device_activity where day between v_from and v_to and (study_seconds > 0 or words_seen > 0 or questions > 0)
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
    'feedback_new', (select count(*) from feedback where created_at >= t0 and created_at < t1),
    'feedback_open', (select count(*) from feedback where status in ('new', 'todo')),
    'logins', (
      select jsonb_build_object(
        'success', count(*) filter (where stage = 'success'),
        'error', count(*) filter (where stage = 'error'),
        'abandoned', count(*) filter (where stage = 'abandoned'))
      from login_attempts where created_at >= t0 and created_at < t1
    )
  ) into r;
  return r;
end;
$$;
revoke all on function public.usage_report(text, date, date) from public;
grant execute on function public.usage_report(text, date, date) to anon, authenticated;
