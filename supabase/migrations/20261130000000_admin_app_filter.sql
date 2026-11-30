-- 관리자 현황판 앱별 보기: 전체 · 🇰🇷 한국어판(ko) · 🇯🇵 일본어판(ja) · 💼 영어판(en) · 🇱🇦 라오스어판(lo)
-- admin_overview · admin_users · admin_access_places 에 p_app 을 더함 — null(전체)이면 예전과 같은 결과
-- 앱을 고르면 숫자마다 그 앱만 셈:
--   그 앱을 쓰는 계정 = 그 앱의 학습 기록(한국어판 progress · 판 edition_progress) 이나 하루 기록(daily_activity · edition_activity),
--                      또는 로그인한 채 그 앱을 연 기기 기록(device_activity.user_id) 이 있는 계정
--   가입자 · 신규 가입 · 나라 · 내 언어 = 그 계정들 (가입 날짜 기준)
--   공부한 사람 · 공부 시간 = 그 앱의 하루 기록 / 로그인 안 한 기기 = 그 앱의 device_activity
--   포인트 = 한국어판 point_events, 판은 그 앱의 edition_points / 코스 = 그 앱의 학습 기록
-- admin_users: 그 앱을 쓰는 사람만, 활동·공부 시간·포인트·코스도 그 앱 기록만 (apps 칸은 그 사람이 쓰는 모든 앱 — 기기 기록도 셈)
-- 🎯 admin_purpose_overview 는 한국어판만 모으므로(목적은 한국어판 기기·계정에만 있음) 그대로 둠
-- 인자 수가 다른 예전 함수를 먼저 지움 — 그대로 두면 이름 붙인 인자로 부를 때(supabase.rpc) 어느 함수인지 못 고름

drop function if exists public.admin_overview(int);
drop function if exists public.admin_users(text, text, int, int);
drop function if exists public.admin_access_places(int);

create or replace function public.admin_overview(p_days int default 30, p_app text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  d int := least(greatest(coalesce(p_days, 30), 7), 180);
  v_today date := (now() at time zone 'Asia/Vientiane')::date;
  r jsonb;
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  if p_app is not null and p_app not in ('ko', 'ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  with days as (
    select (v_today - g)::date as day from generate_series(0, d - 1) g
  ),
  -- 계정마다 쓰는 앱
  used as (
    select g.user_id, 'ko'::text as app from progress g
    union select da.user_id, 'ko' from daily_activity da
    union select ep.user_id, ep.app from edition_progress ep
    union select ea.user_id, ea.app from edition_activity ea
    union select dv.user_id, dv.app from device_activity dv where dv.user_id is not null
  ),
  -- 셀 계정: 앱을 고르지 않으면 모든 계정
  members as (
    select p.id, p.country, p.created_at from profiles p
    where p_app is null or p.id in (select u.user_id from used u where u.app = p_app)
  ),
  signups as (
    select (created_at at time zone 'Asia/Vientiane')::date as day, count(*)::int as n from members group by 1
  ),
  -- 로그인한 계정: 그 앱(전체면 모든 앱)의 하루 기록 (실제로 공부한 줄만)
  study as (
    select user_id, day, study_seconds from daily_activity
    where (p_app is null or p_app = 'ko')
      and day > v_today - greatest(d, 30) and (study_seconds > 0 or words_seen > 0 or questions > 0)
    union all
    select user_id, day, study_seconds from edition_activity
    where (p_app is null or app = p_app)
      and day > v_today - greatest(d, 30) and (study_seconds > 0 or words_seen > 0 or questions > 0)
  ),
  -- 로그인하지 않은 기기: 그날 계정 없이 공부한 줄
  anon as (
    select device_id, day, study_seconds from device_activity
    where user_id is null and (p_app is null or app = p_app)
      and day > v_today - greatest(d, 30) and (study_seconds > 0 or words_seen > 0 or questions > 0)
  ),
  act as (
    select day, count(distinct user_id)::int as users, sum(study_seconds)::bigint as seconds from study where day > v_today - d group by day
  ),
  anon_act as (
    select day, count(distinct device_id)::int as devices, sum(study_seconds)::bigint as seconds from anon where day > v_today - d group by day
  )
  select jsonb_build_object(
    'today', v_today,
    'app', p_app,
    'users', (select count(*) from members),
    'new_today', coalesce((select n from signups where day = v_today), 0),
    'new_7d', (select count(*) from members where (created_at at time zone 'Asia/Vientiane')::date > v_today - 7),
    'new_30d', (select count(*) from members where (created_at at time zone 'Asia/Vientiane')::date > v_today - 30),
    'active_today', (select count(distinct user_id) from study where day = v_today),
    'active_7d', (select count(distinct user_id) from study where day > v_today - 7),
    'active_30d', (select count(distinct user_id) from study where day > v_today - 30),
    'seconds_7d', (select coalesce(sum(study_seconds), 0) from study where day > v_today - 7),
    'anon_today', (select count(distinct device_id) from anon where day = v_today),
    'anon_7d', (select count(distinct device_id) from anon where day > v_today - 7),
    'anon_seconds_7d', (select coalesce(sum(study_seconds), 0) from anon where day > v_today - 7),
    'points_7d', (
      (select coalesce(sum(points), 0) from point_events where (p_app is null or p_app = 'ko') and created_at > now() - interval '7 days')
      + (select coalesce(sum(points), 0) from edition_points where (p_app is null or app = p_app) and created_at > now() - interval '7 days')
    ),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', days.day, 'signups', coalesce(s.n, 0),
        'active', coalesce(a.users, 0), 'seconds', coalesce(a.seconds, 0),
        'anon_active', coalesce(x.devices, 0), 'anon_seconds', coalesce(x.seconds, 0)) order by days.day), '[]'::jsonb)
      from days left join signups s on s.day = days.day left join act a on a.day = days.day left join anon_act x on x.day = days.day
    ),
    'countries', (select coalesce(jsonb_object_agg(country, n), '{}'::jsonb) from (select country, count(*) as n from members group by country) x),
    'natives', (
      select coalesce(jsonb_object_agg(native, n), '{}'::jsonb)
      from (select coalesce(native, '?') as native, count(*) as n from profile_private where user_id in (select id from members) group by 1) x
    ),
    'courses', (
      select coalesce(jsonb_object_agg(course, n), '{}'::jsonb)
      from (
        select course, count(*) as n
        from (
          select coalesce(data->>'course', 'basic') as course from progress where p_app is null or p_app = 'ko'
          union all
          select app || ':' || coalesce(data->>'course', 'topik') from edition_progress where p_app is null or app = p_app
        ) c
        group by course
      ) x
    )
  ) into r;
  return r;
end;
$$;
revoke all on function public.admin_overview(int, text) from public, anon;
grant execute on function public.admin_overview(int, text) to authenticated;

-- 사용자 목록: p_app 을 고르면 그 앱을 쓰는 사람만 (total 도 그 수), 활동·공부 시간·포인트·코스·의심 신호도 그 앱 기록만
create or replace function public.admin_users(p_search text default null, p_order text default 'recent', p_limit int default 50, p_offset int default 0, p_app text default null)
returns table (
  user_id uuid, display_name text, avatar_url text, country text, created_at timestamptz, last_seen timestamptz,
  active_days int, study_seconds bigint, words bigint, questions bigint, points bigint, points_7d bigint,
  course text, topik_level int, native text, hour_caps int, fast int, correct int,
  geo_country text, geo_city text,
  login_name text, provider text, email text, apps text, last_sign_in timestamptz,
  total bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  if p_app is not null and p_app not in ('ko', 'ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  return query
  with act as (
    select da.user_id, da.day, da.last_seen, da.study_seconds, da.words_seen, da.questions from daily_activity da
    where p_app is null or p_app = 'ko'
    union all
    select ea.user_id, ea.day, ea.last_seen, ea.study_seconds, ea.words_seen, ea.questions from edition_activity ea
    where p_app is null or ea.app = p_app
  ),
  a as (
    select act.user_id, max(act.last_seen) as last_seen, count(distinct act.day)::int as days, sum(act.study_seconds)::bigint as secs,
           sum(act.words_seen)::bigint as words, sum(act.questions)::bigint as qs
    from act group by act.user_id
  ),
  geo as (
    select distinct on (da.user_id) da.user_id, da.geo_country, da.geo_city
    from daily_activity da
    where da.geo_country is not null or da.geo_city is not null
    order by da.user_id, da.day desc
  ),
  pts as (
    select e.user_id, e.points, e.created_at from point_events e
    where p_app is null or p_app = 'ko'
    union all
    select x.user_id, x.points, x.created_at from edition_points x
    where p_app is null or x.app = p_app
  ),
  pe as (
    select pts.user_id, sum(pts.points)::bigint as pts, coalesce(sum(pts.points) filter (where pts.created_at > now() - interval '7 days'), 0)::bigint as pts7
    from pts group by pts.user_id
  ),
  -- 코스·의심 신호를 읽을 학습 기록: 전체·한국어판은 progress, 판을 고르면 그 판의 edition_progress
  prog as (
    select g.user_id, g.data from progress g
    where p_app is null or p_app = 'ko'
    union all
    select ep.user_id, ep.data from edition_progress ep
    where ep.app = p_app
  ),
  used as (
    select g.user_id, 'ko'::text as app from progress g
    union select da.user_id, 'ko' from daily_activity da
    union select ep.user_id, ep.app from edition_progress ep
    union select ea.user_id, ea.app from edition_activity ea
    union select dv.user_id, dv.app from device_activity dv where dv.user_id is not null
  ),
  apps as (
    select used.user_id, string_agg(used.app, ',' order by array_position(array['ko', 'ja', 'en', 'lo'], used.app)) as apps
    from used group by used.user_id
  ),
  rows as (
    select p.id, p.display_name, p.avatar_url, p.country, coalesce(u.created_at, p.created_at) as created_at, a.last_seen,
           coalesce(a.days, 0) as days, coalesce(a.secs, 0)::bigint as secs, coalesce(a.words, 0)::bigint as words, coalesce(a.qs, 0)::bigint as qs,
           coalesce(pe.pts, 0)::bigint as pts, coalesce(pe.pts7, 0)::bigint as pts7,
           coalesce(g.data->>'course', case when p_app is null or p_app = 'ko' then 'basic' else 'topik' end) as course,
           case when (g.data->>'topikLevel') ~ '^[0-9]+$' then (g.data->>'topikLevel')::int else null end as topik,
           pp.native,
           case when (g.data->'cheat'->>'hourCaps') ~ '^[0-9]+$' then (g.data->'cheat'->>'hourCaps')::int else 0 end as caps,
           case when (g.data->'cheat'->>'fast') ~ '^[0-9]+$' then (g.data->'cheat'->>'fast')::int else 0 end as fast,
           case when (g.data->'cheat'->>'correct') ~ '^[0-9]+$' then (g.data->'cheat'->>'correct')::int else 0 end as correct,
           geo.geo_country, geo.geo_city,
           coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), nullif(u.raw_user_meta_data->>'name', ''), nullif(u.raw_user_meta_data->>'nickname', ''),
                    nullif(u.raw_user_meta_data->>'preferred_username', ''), nullif(u.raw_user_meta_data->>'user_name', '')) as login_name,
           u.raw_app_meta_data->>'provider' as provider,
           u.email::text as email,
           ap.apps,
           u.last_sign_in_at as last_sign_in
    from profiles p
    left join auth.users u on u.id = p.id
    left join a on a.user_id = p.id
    left join geo on geo.user_id = p.id
    left join pe on pe.user_id = p.id
    left join prog g on g.user_id = p.id
    left join profile_private pp on pp.user_id = p.id
    left join apps ap on ap.user_id = p.id
    where (p_app is null or exists (select 1 from used x where x.user_id = p.id and x.app = p_app))
      and (p_search is null or p_search = ''
       or p.display_name ilike '%' || p_search || '%'
       or u.raw_user_meta_data::text ilike '%' || p_search || '%'
       or u.email ilike '%' || p_search || '%')
  )
  select r.id, r.display_name, r.avatar_url, r.country, r.created_at, r.last_seen, r.days, r.secs, r.words, r.qs, r.pts, r.pts7,
         r.course, r.topik, r.native, r.caps, r.fast, r.correct, r.geo_country, r.geo_city,
         r.login_name, r.provider, r.email, r.apps, r.last_sign_in, count(*) over ()
  from rows r
  order by
    case when p_order = 'new' then extract(epoch from r.created_at) end desc nulls last,
    case when p_order = 'points' then r.pts end desc nulls last,
    case when p_order = 'time' then r.secs end desc nulls last,
    case when p_order = 'suspect' then r.caps * 100 + case when r.correct >= 20 then (r.fast * 100 / r.correct) else 0 end end desc nulls last,
    greatest(r.last_seen, r.last_sign_in) desc nulls last,
    r.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
revoke all on function public.admin_users(text, text, int, int, text) from public, anon;
grant execute on function public.admin_users(text, text, int, int, text) to authenticated;

-- '접속한 나라 · 도시': p_app 을 고르면 그 앱의 기록만 (한국어판 계정 위치 daily_activity 는 ko · 기기 위치 device_activity 는 그 앱)
create or replace function public.admin_access_places(p_days int default 30, p_app text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  d int := least(greatest(coalesce(p_days, 30), 1), 180);
  v_today date := (now() at time zone 'Asia/Vientiane')::date;
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  if p_app is not null and p_app not in ('ko', 'ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  return (
    with p as (
      select 'u:' || da.user_id::text as who, 'ko'::text as app, da.geo_country, da.geo_city
      from daily_activity da
      where (p_app is null or p_app = 'ko') and da.day > v_today - d and (da.geo_country is not null or da.geo_city is not null)
      union all
      select coalesce('u:' || dv.user_id::text, 'd:' || dv.device_id::text), dv.app, dv.geo_country, dv.geo_city
      from device_activity dv
      where (p_app is null or dv.app = p_app) and dv.day > v_today - d and (dv.geo_country is not null or dv.geo_city is not null)
    )
    select jsonb_build_object(
      'app', p_app,
      'countries', (
        select coalesce(jsonb_object_agg(geo_country, n), '{}'::jsonb)
        from (select geo_country, count(distinct who) as n from p where geo_country is not null group by geo_country) x
      ),
      'cities', (
        select coalesce(jsonb_agg(jsonb_build_object('country', geo_country, 'city', geo_city, 'n', n) order by n desc), '[]'::jsonb)
        from (
          select geo_country, geo_city, count(distinct who) as n
          from p where geo_city is not null
          group by geo_country, geo_city order by n desc limit 30
        ) x
      ),
      'by_app', (
        select coalesce(jsonb_object_agg(app, c), '{}'::jsonb)
        from (
          select app, jsonb_object_agg(geo_country, n) as c
          from (select app, geo_country, count(distinct who) as n from p where geo_country is not null group by app, geo_country) y
          group by app
        ) z
      ),
      'people', (select count(distinct who) from p),
      'anon_devices', (select count(distinct who) from p where who like 'd:%')
    )
  );
end;
$$;
revoke all on function public.admin_access_places(int, text) from public, anon;
grant execute on function public.admin_access_places(int, text) to authenticated;
