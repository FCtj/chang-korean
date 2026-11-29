-- 🎯 배우는 목적 · 지금 코스 분석 (관리자 📊 현황)
-- 예전에는 목적이 로그인한 사람의 progress(data.purposes) 에만 있어서, 로그인 없이 쓰는 대부분의 사용자는 알 수 없었음
-- device_activity 에 그 기기가 고른 목적(쉼표로 이은 코드)·지금 코스(예: job:massage · topik:2 · basic)를 같이 남김 — 이름·연락처 없음
-- admin_purpose_overview(days): 목적별 사람 수 · 나라별 · 내 언어별 · 목적 조합 · 목적별로 고른 코스 (로그인한 계정 + 로그인 안 한 기기, 같은 사람은 한 번)

alter table public.device_activity add column if not exists purposes text;
alter table public.device_activity add column if not exists course text;
alter table public.device_activity drop constraint if exists device_activity_purposes_check;
alter table public.device_activity add constraint device_activity_purposes_check check (purposes is null or purposes ~ '^[a-z]+(,[a-z]+){0,9}$');
alter table public.device_activity drop constraint if exists device_activity_course_check;
alter table public.device_activity add constraint device_activity_course_check check (course is null or course ~ '^[a-z0-9_-]{1,20}(:[a-z0-9_-]{1,30})?$');

-- 기록 함수: 목적·코스를 더 받음 (예전 앱이 보내는 9개 인자 호출도 그대로 됨 — 뒤 두 개는 기본값)
drop function if exists public.log_device_activity(uuid, text, date, int, int, int, int, text, text);
create or replace function public.log_device_activity(
  p_device uuid,
  p_app text,
  p_day date,
  p_seconds int,
  p_words int,
  p_questions int,
  p_sessions int,
  p_country text default null,
  p_native text default null,
  p_purposes text default null,
  p_course text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  -- 한국어판은 라오스 시간, 다른 판은 한국 시간 — 둘 다 받도록 UTC 기준 어제~내일
  v_utc date := (now() at time zone 'UTC')::date;
  v_country text := case when upper(coalesce(p_country, '')) ~ '^[A-Z]{2}$' then upper(p_country) end;
  v_purposes text := case when lower(coalesce(p_purposes, '')) ~ '^[a-z]+(,[a-z]+){0,9}$' then lower(p_purposes) end;
  v_course text := case when lower(coalesce(p_course, '')) ~ '^[a-z0-9_-]{1,20}(:[a-z0-9_-]{1,30})?$' then lower(p_course) end;
begin
  if p_device is null or p_app is null or p_app not in ('ko', 'ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  if p_day is null or p_seconds is null or p_words is null or p_questions is null or p_sessions is null
     or p_seconds < 0 or p_words < 0 or p_questions < 0 or p_sessions < 0 then
    raise exception 'bad_value';
  end if;
  if p_day < v_utc - 1 or p_day > v_utc + 1 then
    raise exception 'bad_day';
  end if;
  insert into device_activity as a (device_id, app, day, user_id, country, native, purposes, course, study_seconds, words_seen, questions, sessions)
    values (p_device, p_app, p_day, auth.uid(), v_country, left(p_native, 8), v_purposes, v_course,
            least(p_seconds, 3600), least(p_words, 2000), least(p_questions, 2000), least(p_sessions, 20))
  on conflict (device_id, app, day) do update set
    user_id = coalesce(auth.uid(), a.user_id),
    country = coalesce(excluded.country, a.country),
    native = coalesce(excluded.native, a.native),
    purposes = coalesce(excluded.purposes, a.purposes),
    course = coalesce(excluded.course, a.course),
    study_seconds = least(a.study_seconds + excluded.study_seconds, 86400),
    words_seen = least(a.words_seen + excluded.words_seen, 20000),
    questions = least(a.questions + excluded.questions, 20000),
    sessions = least(a.sessions + excluded.sessions, 1000),
    last_seen = now();
end;
$$;
revoke all on function public.log_device_activity(uuid, text, date, int, int, int, int, text, text, text, text) from public;
grant execute on function public.log_device_activity(uuid, text, date, int, int, int, int, text, text, text, text) to anon, authenticated;

-- 관리자: 배우는 목적 분석 (한국어판). 사람 = 로그인한 계정(그 기간에 공부) 또는 로그인 안 한 기기
create or replace function public.admin_purpose_overview(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  d int := least(greatest(coalesce(p_days, 30), 1), 365);
  v_today date := (now() at time zone 'Asia/Vientiane')::date;
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  return (
    with dev as (
      -- 기기마다 그 기간의 마지막 기록 (로그인한 기기는 계정으로)
      select distinct on (dv.device_id) coalesce('u:' || dv.user_id::text, 'd:' || dv.device_id::text) as who,
             dv.purposes, dv.course, coalesce(dv.country, dv.geo_country) as country, dv.native, dv.day
      from device_activity dv
      where dv.app = 'ko' and dv.day > v_today - d
      order by dv.device_id, dv.day desc, dv.last_seen desc
    ),
    acc as (
      -- 로그인한 계정: 그 기간에 공부한 사람의 progress 에 있는 목적·코스
      select 'u:' || pr.user_id::text as who,
             nullif(array_to_string(array(select jsonb_array_elements_text(case when jsonb_typeof(pr.data->'purposes') = 'array' then pr.data->'purposes' else '[]'::jsonb end)), ','), '') as purposes,
             case coalesce(pr.data->>'course', 'basic')
               when 'topik' then 'topik:' || coalesce(pr.data->>'topikLevel', '1')
               when 'job' then 'job:' || coalesce(pr.data->>'jobTrack', '')
               else coalesce(pr.data->>'course', 'basic') end as course,
             p.country, null::text as native, v_today as day
      from progress pr
      left join profiles p on p.id = pr.user_id
      where exists (select 1 from daily_activity da where da.user_id = pr.user_id and da.day > v_today - d)
    ),
    allp as (
      select * from acc
      union all
      select * from dev where who like 'd:%' or who not in (select who from acc)
    ),
    -- 한 사람 한 줄 (계정 값 우선)
    one as (
      select distinct on (who) who, purposes, course, country, native from allp order by who, (purposes is null), day desc
    ),
    pp as (
      select o.who, o.country, o.native, o.course, unnest(string_to_array(o.purposes, ',')) as purpose from one o where o.purposes is not null
    )
    select jsonb_build_object(
      'people', (select count(*) from one),
      'with_purpose', (select count(*) from one where purposes is not null),
      'purposes', (select coalesce(jsonb_object_agg(purpose, n), '{}'::jsonb) from (select purpose, count(distinct who) as n from pp group by purpose) x),
      'by_country', (
        select coalesce(jsonb_object_agg(country, c), '{}'::jsonb)
        from (select country, jsonb_object_agg(purpose, n) as c from (select coalesce(country, 'ZZ') as country, purpose, count(distinct who) as n from pp group by 1, 2) y group by country) z
      ),
      'by_native', (
        select coalesce(jsonb_object_agg(native, c), '{}'::jsonb)
        from (select native, jsonb_object_agg(purpose, n) as c from (select native, purpose, count(distinct who) as n from pp where native is not null group by 1, 2) y group by native) z
      ),
      'combos', (
        select coalesce(jsonb_agg(jsonb_build_object('set', purposes, 'n', n) order by n desc), '[]'::jsonb)
        from (select purposes, count(*) as n from one where purposes is not null group by purposes order by n desc limit 10) x
      ),
      'courses', (select coalesce(jsonb_object_agg(course, n), '{}'::jsonb) from (select course, count(*) as n from one where course is not null and course <> '' group by course) x),
      'course_by_purpose', (
        select coalesce(jsonb_object_agg(purpose, c), '{}'::jsonb)
        from (select purpose, jsonb_object_agg(course, n) as c from (select purpose, course, count(distinct who) as n from pp where course is not null group by 1, 2) y group by purpose) z
      )
    )
  );
end;
$$;
revoke all on function public.admin_purpose_overview(int) from public, anon;
grant execute on function public.admin_purpose_overview(int) to authenticated;
