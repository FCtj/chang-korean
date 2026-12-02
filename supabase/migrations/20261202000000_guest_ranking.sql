-- 익명 랭킹 (2026-12-02): 로그인하지 않은 기기(손님)가 공부해서 얻은 점수도 랭킹에 — 로그인한 사람이 50명이 안 되는 동안만
-- · 손님은 이름 없이 '익명 #4F2A' (글자는 앱이 언어에 맞게, 서버는 '#4F2A' 만). 사진 없음 · 나라 국기만
-- · 기기 번호(device)는 그 기기만 아는 임의 번호 — 랭킹에는 따로 만든 gid 만 나감
-- · 점수 상한은 가입자와 같음: 공부 한 번에 10점 · 하루 400점 / 시험 단원마다 한 번 · 100점 · 하루 300점
-- · 로그인하면 그 기기의 손님 점수를 계정으로 옮김 (계정의 하루 400점 상한 안에서) → guest_link
-- · 이상한 손님 줄은 관리자가 SQL 로 숨김: update guests set hidden = true where gid = '…';

create table if not exists public.guests (
  device uuid not null,
  app text not null check (app in ('ko', 'ja', 'en', 'lo')),
  gid uuid not null default gen_random_uuid() unique,
  country text check (country ~ '^[A-Z]{2}$'),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (device, app)
);
alter table public.guests enable row level security;
revoke all on public.guests from anon, authenticated;

create table if not exists public.guest_points (
  id bigint generated always as identity primary key,
  device uuid not null,
  app text not null check (app in ('ko', 'ja', 'en', 'lo')),
  kind text not null check (kind in ('study', 'exam')),
  ref text check (char_length(ref) <= 80),
  points int not null check (points between 1 and 100),
  created_at timestamptz not null default now()
);
create index if not exists guest_points_app_time_idx on public.guest_points (app, created_at);
create index if not exists guest_points_device_idx on public.guest_points (device, app, kind, created_at);
create unique index if not exists guest_points_exam_once on public.guest_points (device, app, ref) where kind = 'exam';
alter table public.guest_points enable row level security;
revoke all on public.guest_points from anon, authenticated;

-- 하루 · 이번 달의 시작: 한국어판 = 라오스 시간, 판 = 한국 시간 (각 랭킹과 같음)
create or replace function public.app_period_start(p_app text, p_period text)
returns timestamptz
language sql
stable
set search_path = public
as $$
  select case when p_app = 'ko' then period_start(p_period) else edition_period_start(p_period) end;
$$;

-- ───────── 손님 점수 받기 (로그인 안 해도) ─────────
create or replace function public.award_guest_points(p_device uuid, p_app text, p_kind text, p_ref text, p_points int, p_country text default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  day_start timestamptz;
  today_total int;
  allowed int;
  v_country text := case when upper(coalesce(p_country, '')) ~ '^[A-Z]{2}$' and upper(p_country) <> 'ZZ' then upper(p_country) else null end;
begin
  if p_device is null or coalesce(p_points, 0) <= 0 then
    return 0;
  end if;
  if p_app is null or p_app not in ('ko', 'ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  day_start := app_period_start(p_app, 'today');
  if p_kind = 'study' then
    select coalesce(sum(points), 0) into today_total
      from guest_points where device = p_device and app = p_app and kind = 'study' and created_at >= day_start;
    allowed := least(p_points, 10, greatest(0, 400 - today_total));
  elsif p_kind = 'exam' then
    if p_ref is null
       or (p_app = 'ko' and p_ref !~ '^(r([1-9]|[1-9][0-9])|t-[a-z0-9-]{1,60})$')
       or (p_app <> 'ko' and p_ref !~ '^[A-Za-z0-9_.:-]{1,80}$') then
      return 0;
    end if;
    if exists (select 1 from guest_points where device = p_device and app = p_app and kind = 'exam' and ref = p_ref) then
      return 0;
    end if;
    select coalesce(sum(points), 0) into today_total
      from guest_points where device = p_device and app = p_app and kind = 'exam' and created_at >= day_start;
    allowed := least(p_points, 100, greatest(0, 300 - today_total));
  else
    return 0;
  end if;
  if allowed <= 0 then
    return 0;
  end if;
  insert into guests as g (device, app, country) values (p_device, p_app, v_country)
    on conflict (device, app) do update set country = coalesce(excluded.country, g.country), updated_at = now();
  insert into guest_points (device, app, kind, ref, points) values (p_device, p_app, p_kind, p_ref, allowed);
  return allowed;
end;
$$;
revoke all on function public.award_guest_points(uuid, text, text, text, int, text) from public;
grant execute on function public.award_guest_points(uuid, text, text, text, int, text) to anon, authenticated;

-- ───────── 랭킹 전체 (가입자 + 손님) ─────────
-- 한국어판: 가입자 규칙은 예전과 같음(학습 기록·점수·하루 기록 중 하나라도 있으면 0점이어도). 손님은 이 기간에 점수가 있는 기기만,
-- 그리고 (나라를 골랐으면 그 나라) 가입자가 50명이 안 될 때만
create or replace function public.ko_board(p_period text, p_country text)
returns table (rank bigint, user_id uuid, display_name text, avatar_url text, country text, points bigint, is_guest boolean)
language sql
stable
security definer
set search_path = public
as $$
  with sums as (
    select e.user_id, sum(e.points)::bigint as points
    from point_events e
    where e.created_at >= period_start(p_period)
    group by e.user_id
  ), members as (
    select p.id, p.display_name, p.avatar_url, p.country, coalesce(s.points, 0)::bigint as points
    from profiles p
    left join sums s on s.user_id = p.id
    where (p_country is null or p.country = p_country)
      and (s.user_id is not null
       or exists (select 1 from progress g where g.user_id = p.id)
       or exists (select 1 from point_events e where e.user_id = p.id)
       or exists (select 1 from daily_activity d where d.user_id = p.id))
  ), gsums as (
    select g.device, sum(g.points)::bigint as points
    from guest_points g
    where g.app = 'ko' and g.created_at >= period_start(p_period)
    group by g.device
  ), guest_rows as (
    select gu.gid as id, '#' || upper(left(replace(gu.gid::text, '-', ''), 4)) as display_name, null::text as avatar_url,
           coalesce(gu.country, 'ZZ') as country, gs.points
    from gsums gs
    join guests gu on gu.device = gs.device and gu.app = 'ko'
    where not gu.hidden
      and (p_country is null or gu.country = p_country)
      and (select count(*) from members) < 50
  ), board as (
    select m.id, m.display_name, m.avatar_url, m.country, m.points, false as is_guest from members m
    union all
    select g.id, g.display_name, g.avatar_url, g.country, g.points, true from guest_rows g
  )
  select rank() over (order by b.points desc), b.id, b.display_name, b.avatar_url, b.country, b.points, b.is_guest
  from board b;
$$;
revoke all on function public.ko_board(text, text) from public, anon, authenticated;

-- 일본어 · 영어 · 라오스어판 (나라 없음)
create or replace function public.edition_board(p_app text, p_period text)
returns table (rank bigint, user_id uuid, display_name text, avatar_url text, points bigint, is_guest boolean)
language sql
stable
security definer
set search_path = public
as $$
  with sums as (
    select e.user_id, sum(e.points)::bigint as points
    from edition_points e
    where e.app = p_app and e.created_at >= edition_period_start(p_period)
    group by e.user_id
  ), members as (
    select p.id, p.display_name, p.avatar_url, coalesce(s.points, 0)::bigint as points
    from profiles p
    left join sums s on s.user_id = p.id
    where s.user_id is not null
       or exists (select 1 from edition_progress g where g.user_id = p.id and g.app = p_app)
       or exists (select 1 from edition_activity a where a.user_id = p.id and a.app = p_app)
       or exists (select 1 from edition_points e where e.user_id = p.id and e.app = p_app)
  ), gsums as (
    select g.device, sum(g.points)::bigint as points
    from guest_points g
    where g.app = p_app and g.created_at >= edition_period_start(p_period)
    group by g.device
  ), guest_rows as (
    select gu.gid as id, '#' || upper(left(replace(gu.gid::text, '-', ''), 4)) as display_name, null::text as avatar_url, gs.points
    from gsums gs
    join guests gu on gu.device = gs.device and gu.app = p_app
    where not gu.hidden
      and (select count(*) from members) < 50
  ), board as (
    select m.id, m.display_name, m.avatar_url, m.points, false as is_guest from members m
    union all
    select g.id, g.display_name, g.avatar_url, g.points, true from guest_rows g
  )
  select rank() over (order by b.points desc), b.id, b.display_name, b.avatar_url, b.points, b.is_guest
  from board b;
$$;
revoke all on function public.edition_board(text, text) from public, anon, authenticated;

-- 예전 함수(예전 앱 · 설치된 APK 가 부름): 돌려주는 열은 그대로, 손님도 들어감 (예전 앱은 손님 이름을 '#4F2A' 로 보여 줌)
create or replace function public.get_leaderboard(p_period text, p_country text default null, p_limit int default 50)
returns table (rank bigint, user_id uuid, display_name text, avatar_url text, country text, points bigint)
language sql
stable
security definer
set search_path = public
as $$
  select b.rank, b.user_id, b.display_name, b.avatar_url, b.country, b.points
  from ko_board(p_period, p_country) b
  order by b.points desc, b.is_guest, b.display_name
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

create or replace function public.get_my_rank(p_period text, p_country text default null)
returns table (rank bigint, points bigint, total bigint)
language sql
stable
security definer
set search_path = public
as $$
  with b as (select * from ko_board(p_period, p_country))
  select b.rank, b.points, (select count(*) from b)::bigint
  from b
  where b.user_id = auth.uid() and not b.is_guest;
$$;
revoke all on function public.get_my_rank(text, text) from public, anon;
grant execute on function public.get_my_rank(text, text) to authenticated;

create or replace function public.get_edition_leaderboard(p_app text, p_period text, p_limit int default 50)
returns table (rank bigint, user_id uuid, display_name text, avatar_url text, points bigint)
language sql
stable
security definer
set search_path = public
as $$
  select b.rank, b.user_id, b.display_name, b.avatar_url, b.points
  from edition_board(p_app, p_period) b
  order by b.points desc, b.is_guest, b.display_name
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

create or replace function public.get_my_edition_rank(p_app text, p_period text)
returns table (rank bigint, points bigint, total bigint)
language sql
stable
security definer
set search_path = public
as $$
  with b as (select * from edition_board(p_app, p_period))
  select b.rank, b.points, (select count(*) from b)::bigint
  from b
  where b.user_id = auth.uid() and not b.is_guest;
$$;
revoke all on function public.get_my_edition_rank(text, text) from public, anon;
grant execute on function public.get_my_edition_rank(text, text) to authenticated;

-- ───────── 새 앱이 부르는 랭킹 (네 앱 모두, 손님인지 is_guest 로 알려 줌) ─────────
create or replace function public.get_ranking(p_app text, p_period text, p_country text default null, p_limit int default 50)
returns table (rank bigint, user_id uuid, display_name text, avatar_url text, country text, points bigint, is_guest boolean)
language sql
stable
security definer
set search_path = public
as $$
  select * from (
    select k.rank, k.user_id, k.display_name, k.avatar_url, k.country, k.points, k.is_guest
    from ko_board(p_period, p_country) k
    where p_app = 'ko'
    union all
    select e.rank, e.user_id, e.display_name, e.avatar_url, null::text, e.points, e.is_guest
    from edition_board(p_app, p_period) e
    where p_app in ('ja', 'en', 'lo')
  ) b
  order by b.points desc, b.is_guest, b.display_name
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke all on function public.get_ranking(text, text, text, int) from public;
grant execute on function public.get_ranking(text, text, text, int) to anon, authenticated;

-- ───────── 손님의 내 순위 (gid 도 같이 → 앱이 목록에서 '나' 줄을 찾음) ─────────
create or replace function public.get_guest_rank(p_device uuid, p_app text, p_period text, p_country text default null)
returns table (gid uuid, rank bigint, points bigint, total bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_gid uuid;
begin
  select g.gid into v_gid from guests g where g.device = p_device and g.app = p_app;
  if v_gid is null then
    return;
  end if;
  if p_app = 'ko' then
    return query
      with b as (select * from ko_board(p_period, p_country))
      select v_gid, b.rank, b.points, (select count(*) from b)::bigint from b where b.user_id = v_gid;
  else
    return query
      with b as (select * from edition_board(p_app, p_period))
      select v_gid, b.rank, b.points, (select count(*) from b)::bigint from b where b.user_id = v_gid;
  end if;
end;
$$;
revoke all on function public.get_guest_rank(uuid, text, text, text) from public;
grant execute on function public.get_guest_rank(uuid, text, text, text) to anon, authenticated;

-- ───────── 로그인하면: 이 기기의 손님 점수를 계정으로 (계정의 하루 400점 · 시험 단원마다 한 번 그대로) ─────────
create or replace function public.guest_link(p_device uuid, p_app text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  tz text := case when p_app = 'ko' then 'Asia/Vientiane' else 'Asia/Seoul' end;
  r record;
  have int;
  allowed int;
  chunk int;
  moved int := 0;
  n int;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if p_app is null or p_app not in ('ko', 'ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  if p_device is null then
    return 0;
  end if;
  -- 공부 점수: 날마다 계정의 그날 점수와 합쳐 400점까지
  for r in
    select (g.created_at at time zone tz)::date as d, sum(g.points)::int as pts, max(g.created_at) as last_at
    from guest_points g
    where g.device = p_device and g.app = p_app and g.kind = 'study'
    group by 1
  loop
    if p_app = 'ko' then
      select coalesce(sum(e.points), 0) into have from point_events e
        where e.user_id = uid and e.kind = 'study' and (e.created_at at time zone tz)::date = r.d;
    else
      select coalesce(sum(e.points), 0) into have from edition_points e
        where e.user_id = uid and e.app = p_app and e.kind = 'study' and (e.created_at at time zone tz)::date = r.d;
    end if;
    allowed := least(r.pts, greatest(0, 400 - have));
    while allowed > 0 loop
      chunk := least(allowed, 100);
      if p_app = 'ko' then
        insert into point_events (user_id, kind, ref, points, created_at) values (uid, 'study', null, chunk, r.last_at);
      else
        insert into edition_points (user_id, app, kind, ref, points, created_at) values (uid, p_app, 'study', null, chunk, r.last_at);
      end if;
      moved := moved + chunk;
      allowed := allowed - chunk;
    end loop;
  end loop;
  -- 시험 보너스: 계정에 아직 없는 단원만
  if p_app = 'ko' then
    with ins as (
      insert into point_events (user_id, kind, ref, points, created_at)
      select uid, 'exam', g.ref, g.points, g.created_at
      from guest_points g
      where g.device = p_device and g.app = 'ko' and g.kind = 'exam'
        and not exists (select 1 from point_events e where e.user_id = uid and e.kind = 'exam' and e.ref = g.ref)
      on conflict do nothing
      returning points
    )
    select coalesce(sum(points), 0)::int into n from ins;
  else
    with ins as (
      insert into edition_points (user_id, app, kind, ref, points, created_at)
      select uid, p_app, 'exam', g.ref, g.points, g.created_at
      from guest_points g
      where g.device = p_device and g.app = p_app and g.kind = 'exam'
        and not exists (select 1 from edition_points e where e.user_id = uid and e.app = p_app and e.kind = 'exam' and e.ref = g.ref)
      returning points
    )
    select coalesce(sum(points), 0)::int into n from ins;
  end if;
  moved := moved + n;
  delete from guest_points where device = p_device and app = p_app;
  return moved;
end;
$$;
revoke all on function public.guest_link(uuid, text) from public, anon;
grant execute on function public.guest_link(uuid, text) to authenticated;
