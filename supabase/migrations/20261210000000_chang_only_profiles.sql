-- Chang 앱에서 온 계정만 Chang 회원으로 — Karn 등 같은 Supabase 를 쓰는 다른 서비스 계정은 뺌
-- 왜: Karn 물류 앱(*.karn.needslab.co.kr)도 같은 Supabase 계정(Auth)을 씀. 가입하면 바로 프로필을 만들던 장치
--     (on_auth_user_created → handle_new_user, 20261122100000_profiles_for_all)가 Karn 계정 · Karn 시험 계정에도
--     Chang 프로필을 만들어 → 관리자 '날짜별 신규 가입' · 전체 가입자 · 랭킹에 섞였음
--     (Karn 은 관리자 API 로 표시 없이 계정을 만들어서, 가입 순간에는 어느 서비스 계정인지 알 수 없음)
-- · 장치를 끔: 이제 Chang 프로필은 Chang 앱(ko · ja · en · lo)에 로그인할 때 앱이 만듦 (src/backend.ts — 프로필이 없으면 upsert)
-- · 이미 생긴 프로필 중 Chang 을 쓴 흔적이 하나도 없는 것은 지움. 계정(auth.users)은 그대로 → Karn 로그인은 영향 없음
--   흔적 = public 의 다른 표(학습 기록 · 로그인 기록 · 기기 기록 · 포인트 · 설정 등, auth.users 를 가리키는 모든 표)에 그 계정 줄이 있음
--   지워진 사람이 나중에 Chang 에 로그인하면 프로필이 다시 생김
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

do $$
declare
  r record;
  n int;
begin
  drop table if exists pg_temp.chang_users;
  create temp table chang_users (id uuid primary key);
  for r in
    select c.conrelid::regclass as tbl, a.attname as col
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
      and array_length(c.conkey, 1) = 1
      and c.connamespace = 'public'::regnamespace
      and c.conrelid <> 'public.profiles'::regclass
  loop
    execute format('insert into chang_users select distinct %I from %s where %I is not null on conflict do nothing', r.col, r.tbl, r.col);
  end loop;
  delete from public.profiles p where not exists (select 1 from chang_users c where c.id = p.id);
  get diagnostics n = row_count;
  raise notice 'Chang 흔적이 없는 프로필 %개를 지움', n;
  drop table chang_users;
end $$;

-- 관리자 로그인 현황의 '실제로 생긴 계정'도 Chang 계정만
create or replace function public.admin_login_overview(p_days int default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  d int := least(greatest(coalesce(p_days, 7), 1), 90);
  since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 90));
  v_by jsonb;
  v_recent jsonb;
  v_signups jsonb;
  v_pending jsonb := '[]'::jsonb;
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  select coalesce(jsonb_agg(x order by x.app, x.provider), '[]'::jsonb) into v_by from (
    select app, provider,
           count(*) filter (where stage = 'start')::int as start,
           count(*) filter (where stage = 'success')::int as success,
           count(*) filter (where stage = 'error')::int as error,
           count(*) filter (where stage = 'abandoned')::int as abandoned,
           count(distinct device_id)::int as devices
    from login_attempts where created_at >= since group by app, provider
  ) x;
  select coalesce(jsonb_agg(r order by r.at desc), '[]'::jsonb) into v_recent from (
    select created_at as at, app, provider, stage, error, browser, user_id is not null as linked, device_id
    from login_attempts where created_at >= since order by created_at desc limit 40
  ) r;
  -- 실제로 생긴 계정 (서버) — 로그인 방법별. Chang 앱에 로그인한 계정(프로필 있음)만 — Karn 등 같은 Supabase 의 다른 서비스 계정은 뺌
  select coalesce(jsonb_agg(s), '[]'::jsonb) into v_signups from (
    select coalesce(u.raw_app_meta_data->>'provider', 'unknown') as provider, count(*)::int as n
    from auth.users u join profiles p on p.id = u.id where u.created_at >= since group by 1 order by 2 desc
  ) s;
  -- Supabase 가 시작했지만 끝나지 않은 OAuth (성공하면 지워지므로 여기 남은 것은 대부분 중간에 막힌 것)
  if to_regclass('auth.flow_state') is not null then
    execute $q$
      select coalesce(jsonb_agg(f), '[]'::jsonb) from (
        select provider_type as provider, count(*)::int as n, max(created_at) as last_at
        from auth.flow_state where created_at >= $1 and user_id is null group by provider_type
      ) f
    $q$ into v_pending using since;
  end if;
  return jsonb_build_object('days', d, 'by', v_by, 'recent', v_recent, 'signups', v_signups, 'server_pending', v_pending);
end;
$$;
revoke all on function public.admin_login_overview(int) from public, anon;
grant execute on function public.admin_login_overview(int) to authenticated;
