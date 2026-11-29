-- 📍 접속 위치를 로그인하지 않은 기기에도 (대략적인 나라·도시, IP 주소는 저장하지 않음)
-- 예전에는 로그인한 사람만(log_geo → daily_activity) 남겨서, 로그인 없이 쓰는 라오스 사용자 · 라오스어판 사용자가 관리자 '접속한 나라'에 안 잡혔음
-- log_device_geo(device, app, day, country, city)  앱이 하루 한 번 (로그인 안 해도) — device_activity 의 그날 줄에 적음
--   나라: 서버가 받은 요청의 cf-ipcountry 헤더(있으면) → 없으면 앱이 GeoJS 로 알아낸 값. 두 글자 대문자만
-- admin_access_places: 로그인한 사람(계정) + 로그인 안 한 기기를 합쳐서 셈 (같은 사람은 한 번)

alter table public.device_activity add column if not exists geo_country text;
alter table public.device_activity add column if not exists geo_city text;
alter table public.device_activity drop constraint if exists device_activity_geo_country_check;
alter table public.device_activity add constraint device_activity_geo_country_check check (geo_country is null or geo_country ~ '^[A-Z]{2}$');
alter table public.device_activity drop constraint if exists device_activity_geo_city_check;
alter table public.device_activity add constraint device_activity_geo_city_check check (geo_city is null or char_length(geo_city) between 1 and 80);

create or replace function public.log_device_geo(p_device uuid, p_app text, p_day date, p_country text default null, p_city text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Vientiane')::date;
  v_header text := upper(coalesce(nullif(current_setting('request.headers', true), '')::json->>'cf-ipcountry', ''));
  v_country text;
  v_city text := nullif(left(btrim(regexp_replace(coalesce(p_city, ''), '[[:cntrl:]<>]', '', 'g')), 80), '');
begin
  if p_device is null then
    raise exception 'bad_value';
  end if;
  if p_app is null or p_app not in ('ko', 'ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  -- 기기 시계가 조금 달라도 받되, 오래된 날짜·먼 미래는 거절
  if p_day is null or p_day < v_today - 2 or p_day > v_today + 1 then
    raise exception 'bad_day';
  end if;
  v_country := case
    when v_header ~ '^[A-Z]{2}$' and v_header not in ('XX', 'T1') then v_header
    when upper(coalesce(p_country, '')) ~ '^[A-Z]{2}$' then upper(p_country)
    else null
  end;
  if v_country is null and v_city is null then
    return;
  end if;
  insert into device_activity as a (device_id, app, day, user_id, geo_country, geo_city)
    values (p_device, p_app, p_day, auth.uid(), v_country, v_city)
  on conflict (device_id, app, day) do update set
    geo_country = coalesce(excluded.geo_country, a.geo_country),
    geo_city = coalesce(excluded.geo_city, a.geo_city),
    user_id = coalesce(a.user_id, excluded.user_id),
    last_seen = now();
end;
$$;
revoke all on function public.log_device_geo(uuid, text, date, text, text) from public;
grant execute on function public.log_device_geo(uuid, text, date, text, text) to anon, authenticated;

-- 관리자 '접속한 나라 · 도시': 계정(로그인) + 로그인 안 한 기기. 로그인한 기기는 계정으로 셈(겹치지 않게)
-- 앱별로도: by_app = { ko: {LA: 3, …}, lo: {…} }
create or replace function public.admin_access_places(p_days int default 30)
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
  return (
    with p as (
      select 'u:' || da.user_id::text as who, 'ko'::text as app, da.geo_country, da.geo_city
      from daily_activity da
      where da.day > v_today - d and (da.geo_country is not null or da.geo_city is not null)
      union all
      select coalesce('u:' || dv.user_id::text, 'd:' || dv.device_id::text), dv.app, dv.geo_country, dv.geo_city
      from device_activity dv
      where dv.day > v_today - d and (dv.geo_country is not null or dv.geo_city is not null)
    )
    select jsonb_build_object(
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
revoke all on function public.admin_access_places(int) from public, anon;
grant execute on function public.admin_access_places(int) to authenticated;
