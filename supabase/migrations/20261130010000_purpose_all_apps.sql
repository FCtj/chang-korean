-- 🎯 배우는 목적: 라오스어판(일본어 · 영어판)도 모음 — 앱마다 따로 (2026-11-30)
-- 예전: 앱이 한국어판에서만 목적을 보냈고, admin_purpose_overview 도 한국어판(app='ko') 기록만 읽었음
-- 이제: 앱(src/backend.ts)이 모든 판에서 기기 기록(device_activity.purposes)에 목적을 같이 보냄
--   라오스어판 목적 = travel(라오스 여행) · family(연애·결혼·가족) · life(라오스 생활) · work(일·사업) · interpret(통역·전문) · school(기초부터)
-- admin_purpose_overview(p_days, p_app default 'ko'): 그 앱의 기기 기록 + 로그인한 계정의 학습 기록 (한국어판 progress · 다른 판 edition_progress)
--   p_app 없이 부르면 예전처럼 한국어판 (옛 관리자 화면도 그대로 됨)
drop function if exists public.admin_purpose_overview(int);
create or replace function public.admin_purpose_overview(p_days int default 30, p_app text default 'ko')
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
  if p_app is null or p_app not in ('ko', 'ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  return (
    with dev as (
      -- 기기마다 그 기간의 마지막 기록 (로그인한 기기는 계정으로)
      select distinct on (dv.device_id) coalesce('u:' || dv.user_id::text, 'd:' || dv.device_id::text) as who,
             dv.purposes, dv.course, coalesce(dv.country, dv.geo_country) as country, dv.native, dv.day
      from device_activity dv
      where dv.app = p_app and dv.day > v_today - d
      order by dv.device_id, dv.day desc, dv.last_seen desc
    ),
    acc as (
      -- 로그인한 계정: 그 기간에 그 앱에서 공부한 사람의 학습 기록에 있는 목적·코스 (한국어판 progress · 다른 판 edition_progress)
      select 'u:' || pr.user_id::text as who,
             nullif(array_to_string(array(select jsonb_array_elements_text(case when jsonb_typeof(pr.data->'purposes') = 'array' then pr.data->'purposes' else '[]'::jsonb end)), ','), '') as purposes,
             case coalesce(pr.data->>'course', 'basic')
               when 'topik' then 'topik:' || coalesce(pr.data->>'topikLevel', '1')
               when 'job' then 'job:' || coalesce(pr.data->>'jobTrack', '')
               else coalesce(pr.data->>'course', 'basic') end as course,
             p.country, null::text as native, v_today as day
      from progress pr
      left join profiles p on p.id = pr.user_id
      where p_app = 'ko' and exists (select 1 from daily_activity da where da.user_id = pr.user_id and da.day > v_today - d)
      union all
      select 'u:' || ep.user_id::text as who,
             nullif(array_to_string(array(select jsonb_array_elements_text(case when jsonb_typeof(ep.data->'purposes') = 'array' then ep.data->'purposes' else '[]'::jsonb end)), ','), '') as purposes,
             case coalesce(ep.data->>'course', 'topik')
               when 'topik' then 'topik:' || coalesce(ep.data->>'topikLevel', '1')
               when 'job' then 'job:' || coalesce(ep.data->>'jobTrack', '')
               else coalesce(ep.data->>'course', 'topik') end as course,
             p.country, null::text as native, v_today as day
      from edition_progress ep
      left join profiles p on p.id = ep.user_id
      where p_app <> 'ko' and ep.app = p_app
        and exists (select 1 from edition_activity ea where ea.user_id = ep.user_id and ea.app = p_app and ea.day > v_today - d)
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
revoke all on function public.admin_purpose_overview(int, text) from public, anon;
grant execute on function public.admin_purpose_overview(int, text) to authenticated;
