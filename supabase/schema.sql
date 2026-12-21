-- Chang Korean 데이터베이스 (Supabase / PostgreSQL)
-- Supabase 대시보드 → SQL Editor 에 이 파일 전체를 붙여 넣고 Run 하면 됩니다. 여러 번 실행해도 안전합니다.
-- 같은 내용이 supabase/migrations/ 에도 있습니다. Supabase의 GitHub 연동에서 'Deploy to production' 을 켜 두면
-- main 에 올릴 때 자동으로 적용됩니다. 스키마를 바꿀 때는 새 migration 파일을 만들고, 같은 SQL 을 이 파일 끝에 그대로 붙이세요
-- (npm run test:db 가 migrations 를 이어 붙인 것 = 이 파일인지 검사).
--
-- 테이블
--   profiles      사용자 정보 (Facebook 이름·사진, 나라)          — 누구나 읽기, 본인만 쓰기
--   progress      학습 기록 (STEP·외운 단어·통과한 회차 등 JSON)   — 본인만 읽기/쓰기
--   point_events  점수 기록 (랭킹 계산용)                          — 누구나 읽기, 쓰기는 award_points() 로만
--   groups / group_members / posts / reactions  스터디 그룹·피드 (아래 "스터디 그룹" 부분 참고) — 같은 그룹 멤버만 읽기
-- 함수
--   award_points(kind, ref, points)   점수 적립 (서버에서 하루 상한·중복 보너스 막음)
--   get_leaderboard(period, country)  랭킹 (period: 'today' 실시간 / 'month' 월간, country: 'LA' 등 또는 null=전체)
--   get_my_rank(period, country)      내 순위
--   delete_my_data()                  내 데이터 전부 삭제 (Facebook 데이터 삭제 요구사항, 그룹 글·반응·멤버십 포함)
--   create_group / join_group / my_groups / leave_group / group_feed / group_ranking / toggle_reaction  스터디 그룹
-- 하루·한 주·한 달의 기준 시간대: 라오스/태국 시간 (Asia/Vientiane, UTC+7), 한 주는 월요일 0시부터

-- ───────── 테이블 ─────────

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  country text not null default 'LA' check (country ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.point_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('study', 'exam', 'promo')),
  ref text,
  points int not null check (points > 0),
  created_at timestamptz not null default now()
);

create index if not exists point_events_created_idx on public.point_events (created_at);
create index if not exists point_events_user_kind_idx on public.point_events (user_id, kind, created_at);
create unique index if not exists point_events_bonus_once on public.point_events (user_id, kind, ref) where kind in ('exam', 'promo');

-- ───────── 권한 (RLS) ─────────

alter table public.profiles enable row level security;
alter table public.progress enable row level security;
alter table public.point_events enable row level security;

drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public" on public.profiles for select using (true);
drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "read own progress" on public.progress;
create policy "read own progress" on public.progress for select using (auth.uid() = user_id);
drop policy if exists "insert own progress" on public.progress;
create policy "insert own progress" on public.progress for insert with check (auth.uid() = user_id);
drop policy if exists "update own progress" on public.progress;
create policy "update own progress" on public.progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 점수 기록은 랭킹·실시간 업데이트용으로 누구나 읽을 수 있음 (직접 쓰기는 불가, award_points() 로만)
drop policy if exists "points are public" on public.point_events;
create policy "points are public" on public.point_events for select using (true);

-- ───────── 점수 적립 ─────────

create or replace function public.award_points(p_kind text, p_ref text, p_points int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Vientiane') at time zone 'Asia/Vientiane';
  today_total int;
  allowed int;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if p_points is null or p_points <= 0 then
    return 0;
  end if;

  if p_kind = 'study' then
    -- 공부 점수: 한 번에 최대 10점, 하루 최대 400점
    select coalesce(sum(points), 0) into today_total
      from point_events where user_id = uid and kind = 'study' and created_at >= day_start;
    allowed := least(p_points, 10, greatest(0, 400 - today_total));
  elsif p_kind = 'exam' then
    -- 졸업시험 첫 통과 보너스: 회차마다 한 번, 최대 100점
    if p_ref is null or p_ref !~ '^r([1-9]|[1-9][0-9])$' then return 0; end if;
    if exists (select 1 from point_events where user_id = uid and kind = 'exam' and ref = p_ref) then return 0; end if;
    allowed := least(p_points, 100);
  elsif p_kind = 'promo' then
    -- 승급시험 보너스: 계급마다 한 번, 최대 300점
    if p_ref is null or p_ref !~ '^[1-9]$' then return 0; end if;
    if exists (select 1 from point_events where user_id = uid and kind = 'promo' and ref = p_ref) then return 0; end if;
    allowed := least(p_points, 300);
  else
    return 0;
  end if;

  if allowed <= 0 then
    return 0;
  end if;
  insert into point_events (user_id, kind, ref, points) values (uid, p_kind, p_ref, allowed);
  return allowed;
end;
$$;

-- ───────── 랭킹 ─────────

create or replace function public.period_start(p_period text)
returns timestamptz
language sql
stable
as $$
  select case
    when p_period = 'today' then date_trunc('day', now() at time zone 'Asia/Vientiane') at time zone 'Asia/Vientiane'
    -- 'week' = 이번 주 월요일 0시 (ISO 주)
    when p_period = 'week' then date_trunc('week', now() at time zone 'Asia/Vientiane') at time zone 'Asia/Vientiane'
    else date_trunc('month', now() at time zone 'Asia/Vientiane') at time zone 'Asia/Vientiane'
  end;
$$;

create or replace function public.get_leaderboard(p_period text, p_country text default null, p_limit int default 50)
returns table (rank bigint, user_id uuid, display_name text, avatar_url text, country text, points bigint)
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
  )
  select rank() over (order by s.points desc) as rank, p.id, p.display_name, p.avatar_url, p.country, s.points
  from sums s
  join profiles p on p.id = s.user_id
  where p_country is null or p.country = p_country
  order by s.points desc, p.display_name
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

create or replace function public.get_my_rank(p_period text, p_country text default null)
returns table (rank bigint, points bigint, total bigint)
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
  ), ranked as (
    select s.user_id, s.points, rank() over (order by s.points desc) as rank, count(*) over () as total
    from sums s
    join profiles p on p.id = s.user_id
    where p_country is null or p.country = p_country
  )
  select rank, points, total from ranked where user_id = auth.uid();
$$;

-- ───────── 내 데이터 삭제 ─────────

create or replace function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g record;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  -- 스터디 그룹: 내 반응·글 삭제 후 모든 그룹에서 나가기
  -- (방장이었던 그룹은 leave_group 과 똑같이 가장 먼저 들어온 멤버에게 넘기거나, 아무도 없으면 삭제 — group_members 삭제 트리거가 처리)
  delete from reactions where user_id = auth.uid();
  delete from posts where user_id = auth.uid();
  delete from group_members where user_id = auth.uid();
  for g in select id from groups where owner = auth.uid() loop
    perform group_owner_left(g.id, auth.uid());
  end loop;
  delete from point_events where user_id = auth.uid();
  delete from progress where user_id = auth.uid();
  delete from profiles where id = auth.uid();
end;
$$;

revoke all on function public.award_points(text, text, int) from public, anon;
grant execute on function public.award_points(text, text, int) to authenticated;
grant execute on function public.get_leaderboard(text, text, int) to anon, authenticated;
grant execute on function public.get_my_rank(text, text) to authenticated;
revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;

-- ───────── 실시간 (랭킹 자동 갱신) ─────────
do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'point_events'
  ) then
    alter publication supabase_realtime add table public.point_events;
  end if;
end $$;

-- ═════════════════ 스터디 그룹 / 커뮤니티 ═════════════════
-- 테이블
--   groups         스터디 그룹 (이름·이모지·초대 코드 6자리)   — 멤버만 읽기, 방장만 이름·이모지 수정, 만들기는 create_group() 로만
--   group_members  그룹 멤버 (owner 방장 / member)            — 같은 그룹 멤버만 읽기, 가입은 join_group() 로만, 삭제는 본인(나가기) 또는 방장(내보내기)
--   posts          그룹 피드 글 (brag 자랑 / text 글 / achievement 시험 통과 인증 — 서버만 씀) — 멤버만 읽기·쓰기, 수정 불가
--   reactions      글 반응 (👏 🔥 💪 ❤️ 😂)                   — 멤버만 읽기, 본인 반응만 달기/지우기
-- 함수 (모두 로그인 필요, 아니면 'not_logged_in')
--   create_group(name, emoji)         그룹 만들기 → {id,name,emoji,code,owner,member_count,role} (방장은 최대 10개 → 'too_many')
--   join_group(code)                  초대 코드로 가입 (대소문자·앞뒤 공백 무시, 'not_found' / 그룹당 50명 'full' / 한 사람 20개 그룹 'too_many')
--   my_groups()                       내 그룹 목록 (들어간 순서)
--   leave_group(group)                나가기 (방장이 나가면 가장 먼저 들어온 멤버가 방장, 아무도 없으면 그룹 삭제)
--   group_feed(group, before, limit)  피드 (최신순, 반응 수·내 반응 포함, 멤버 아니면 'not_member')
--   group_ranking(group, period)      그룹 안 랭킹 (period: 'week' 이번 주(기본) / 'today' / 'month')
--   toggle_reaction(post, emoji)      반응 달기/취소 (true = 달림, false = 취소됨)
-- 졸업시험·승급시험 보너스(point_events kind 'exam'/'promo')가 적립되면 내가 속한 모든 그룹 피드에 인증 글(achievement, verified)이 자동으로 올라감

-- ───────── 그룹 테이블 ─────────

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 30),
  emoji text not null default '🐘' check (char_length(emoji) <= 8),
  code text not null unique,
  owner uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz default now()
);

create table if not exists public.group_members (
  group_id uuid references public.groups (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz default now(),
  primary key (group_id, user_id)
);

create index if not exists group_members_user_idx on public.group_members (user_id, joined_at);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('brag', 'text', 'achievement')),
  body text not null default '' check (char_length(body) <= 500),
  data jsonb not null default '{}' check (pg_column_size(data) < 2000),
  verified boolean not null default false,
  created_at timestamptz default now()
);

create index if not exists posts_group_created_idx on public.posts (group_id, created_at desc);

create table if not exists public.reactions (
  post_id uuid references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  emoji text not null check (emoji in ('👏', '🔥', '💪', '❤️', '😂')),
  created_at timestamptz default now(),
  primary key (post_id, user_id, emoji)
);

-- 글 시각은 서버 시각으로 (앱이 미래 시각을 넣어 피드 맨 위에 고정하는 것 방지)
create or replace function public.posts_set_created_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists posts_set_created_at on public.posts;
create trigger posts_set_created_at before insert on public.posts
  for each row execute function public.posts_set_created_at();

-- ───────── 그룹 도우미 함수 ─────────

-- 내가 이 그룹 멤버인가? (RLS 정책에서 사용. security definer 라서 group_members 정책을 다시 타지 않음 → 재귀 없음)
create or replace function public.is_group_member(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from group_members where group_id = p_group and user_id = auth.uid());
$$;

-- (내부용) 그룹 정보 JSON {id, name, emoji, code, owner, member_count, role}
create or replace function public.group_json(p_group uuid, p_user uuid)
returns json
language sql
stable
set search_path = public
as $$
  select json_build_object(
    'id', g.id,
    'name', g.name,
    'emoji', g.emoji,
    'code', g.code,
    'owner', g.owner,
    'member_count', (select count(*)::int from group_members c where c.group_id = g.id),
    'role', m.role
  )
  from groups g
  join group_members m on m.group_id = g.id and m.user_id = p_user
  where g.id = p_group;
$$;

-- (내부용) 방장이 그룹을 떠났을 때: 가장 먼저 들어온 남은 멤버에게 방장을 넘기고, 아무도 없으면 그룹 삭제
create or replace function public.group_owner_left(p_group uuid, p_user uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_next uuid;
begin
  if not exists (select 1 from groups where id = p_group and owner = p_user) then
    return;
  end if;
  select user_id into v_next
    from group_members
    where group_id = p_group and user_id <> p_user
    order by joined_at, user_id
    limit 1;
  if v_next is null then
    delete from groups where id = p_group;
  else
    update groups set owner = v_next where id = p_group;
    update group_members set role = 'owner' where group_id = p_group and user_id = v_next;
  end if;
end;
$$;

-- 멤버 행이 지워질 때마다 (leave_group, 직접 삭제, delete_my_data) 방장 승계 처리
create or replace function public.group_member_deleted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform group_owner_left(old.group_id, old.user_id);
  return null;
end;
$$;

drop trigger if exists group_members_owner_left on public.group_members;
create trigger group_members_owner_left after delete on public.group_members
  for each row execute function public.group_member_deleted();

-- ───────── 그룹 권한 (RLS) ─────────

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.posts enable row level security;
alter table public.reactions enable row level security;

-- groups: 멤버만 읽기. 만들기·삭제는 함수로만. 방장은 이름·이모지만 수정 가능
drop policy if exists "members read group" on public.groups;
create policy "members read group" on public.groups for select using (public.is_group_member(id));
drop policy if exists "owner updates group" on public.groups;
create policy "owner updates group" on public.groups for update using (auth.uid() = owner) with check (auth.uid() = owner);
revoke update on public.groups from anon, authenticated;
grant update (name, emoji) on public.groups to authenticated;

-- group_members: 같은 그룹 멤버만 읽기. 가입은 join_group() 로만. 삭제는 본인(나가기) 또는 방장(내보내기)
drop policy if exists "members read members" on public.group_members;
create policy "members read members" on public.group_members for select using (public.is_group_member(group_id));
drop policy if exists "leave or owner removes" on public.group_members;
create policy "leave or owner removes" on public.group_members for delete using (
  auth.uid() = user_id
  or exists (select 1 from public.groups g where g.id = group_members.group_id and g.owner = auth.uid())
);

-- posts: 멤버만 읽기. 멤버는 본인 이름으로 brag/text 만 쓰기 (achievement·verified 는 서버만). 삭제는 글쓴이 또는 방장. 수정 불가
drop policy if exists "members read posts" on public.posts;
create policy "members read posts" on public.posts for select using (public.is_group_member(group_id));
drop policy if exists "members write posts" on public.posts;
create policy "members write posts" on public.posts for insert with check (
  auth.uid() = user_id
  and kind in ('brag', 'text')
  and verified = false
  and public.is_group_member(group_id)
);
drop policy if exists "author or owner deletes post" on public.posts;
create policy "author or owner deletes post" on public.posts for delete using (
  auth.uid() = user_id
  or exists (select 1 from public.groups g where g.id = posts.group_id and g.owner = auth.uid())
);

-- reactions: 글이 있는 그룹의 멤버만 읽기. 본인 반응만, 멤버일 때만 달기/지우기
drop policy if exists "members read reactions" on public.reactions;
create policy "members read reactions" on public.reactions for select using (
  exists (select 1 from public.posts p where p.id = reactions.post_id and public.is_group_member(p.group_id))
);
drop policy if exists "members add own reaction" on public.reactions;
create policy "members add own reaction" on public.reactions for insert with check (
  auth.uid() = user_id
  and exists (select 1 from public.posts p where p.id = reactions.post_id and public.is_group_member(p.group_id))
);
drop policy if exists "members remove own reaction" on public.reactions;
create policy "members remove own reaction" on public.reactions for delete using (
  auth.uid() = user_id
  and exists (select 1 from public.posts p where p.id = reactions.post_id and public.is_group_member(p.group_id))
);

-- ───────── 그룹 함수 ─────────

create or replace function public.create_group(p_name text, p_emoji text default '🐘')
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 헷갈리는 I O 0 1 제외
  v_code text;
  v_id uuid;
  v_tries int := 0;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  -- 방장은 최대 10개 그룹, 한 사람은 최대 20개 그룹
  if (select count(*) from groups where owner = uid) >= 10
     or (select count(*) from group_members where user_id = uid) >= 20 then
    raise exception 'too_many';
  end if;
  -- 초대 코드 6자리, 겹치면 다시 만듦
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    begin
      insert into groups (name, emoji, code, owner)
        values (btrim(p_name), coalesce(nullif(btrim(p_emoji), ''), '🐘'), v_code, uid)
        returning id into v_id;
      exit;
    exception when unique_violation then
      v_tries := v_tries + 1;
      if v_tries >= 20 then
        raise;
      end if;
    end;
  end loop;
  insert into group_members (group_id, user_id, role) values (v_id, uid, 'owner');
  return group_json(v_id, uid);
end;
$$;

create or replace function public.join_group(p_code text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_id uuid;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  select id into v_id
    from groups
    where code = upper(regexp_replace(coalesce(p_code, ''), '^\s+|\s+$', '', 'g'))
    for update; -- 동시에 가입해도 50명을 넘지 않게
  if v_id is null then
    raise exception 'not_found';
  end if;
  if exists (select 1 from group_members where group_id = v_id and user_id = uid) then
    return group_json(v_id, uid);
  end if;
  if (select count(*) from group_members where group_id = v_id) >= 50 then
    raise exception 'full';
  end if;
  if (select count(*) from group_members where user_id = uid) >= 20 then
    raise exception 'too_many';
  end if;
  insert into group_members (group_id, user_id, role) values (v_id, uid, 'member');
  return group_json(v_id, uid);
end;
$$;

create or replace function public.my_groups()
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v json;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  select coalesce(json_agg(group_json(m.group_id, uid) order by m.joined_at, m.group_id), '[]'::json) into v
    from group_members m
    where m.user_id = uid;
  return v;
end;
$$;

create or replace function public.leave_group(p_group uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  -- 방장이었다면 group_members 삭제 트리거가 방장을 넘기거나 그룹을 삭제함
  delete from group_members where group_id = p_group and user_id = uid;
  perform group_owner_left(p_group, uid); -- 멤버 행 없이 방장만 남아 있던 경우까지 정리
end;
$$;

create or replace function public.group_feed(p_group uuid, p_before timestamptz default null, p_limit int default 30)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v json;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if not is_group_member(p_group) then
    raise exception 'not_member';
  end if;
  select coalesce(json_agg(json_build_object(
      'id', p.id,
      'user_id', p.user_id,
      'name', pr.display_name,
      'avatar', pr.avatar_url,
      'kind', p.kind,
      'body', p.body,
      'data', p.data,
      'verified', p.verified,
      'created_at', p.created_at,
      'reactions', (
        select coalesce(json_object_agg(r.emoji, r.n order by r.first_at), '{}'::json)
        from (
          select emoji, count(*)::int as n, min(created_at) as first_at
          from reactions where post_id = p.id group by emoji
        ) r
      ),
      'mine', (
        select coalesce(json_agg(r.emoji order by r.created_at), '[]'::json)
        from reactions r where r.post_id = p.id and r.user_id = uid
      )
    ) order by p.created_at desc, p.id desc), '[]'::json) into v
  from (
    select * from posts
    where group_id = p_group and (p_before is null or created_at < p_before)
    order by created_at desc, id desc
    limit least(greatest(coalesce(p_limit, 30), 1), 50)
  ) p
  left join profiles pr on pr.id = p.user_id;
  return v;
end;
$$;

create or replace function public.group_ranking(p_group uuid, p_period text default 'week')
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_since timestamptz := period_start(p_period);
  v json;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if not is_group_member(p_group) then
    raise exception 'not_member';
  end if;
  select coalesce(json_agg(json_build_object(
      'user_id', m.user_id,
      'name', pr.display_name,
      'avatar', pr.avatar_url,
      'country', pr.country,
      'role', m.role,
      'points', m.points
    ) order by m.points desc, m.joined_at, m.user_id), '[]'::json) into v
  from (
    select gm.user_id, gm.role, gm.joined_at,
      coalesce((select sum(e.points) from point_events e where e.user_id = gm.user_id and e.created_at >= v_since), 0)::bigint as points
    from group_members gm
    where gm.group_id = p_group
  ) m
  left join profiles pr on pr.id = m.user_id;
  return v;
end;
$$;

create or replace function public.toggle_reaction(p_post uuid, p_emoji text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_group uuid;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  select group_id into v_group from posts where id = p_post;
  if v_group is null or not is_group_member(v_group) then
    raise exception 'not_member';
  end if;
  delete from reactions where post_id = p_post and user_id = uid and emoji = p_emoji;
  if found then
    return false;
  end if;
  insert into reactions (post_id, user_id, emoji) values (p_post, uid, p_emoji) on conflict do nothing;
  return true;
end;
$$;

-- 졸업시험·승급시험 보너스가 적립되면 내가 속한 모든 그룹에 인증 글 자동 게시
create or replace function public.post_achievement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into posts (group_id, user_id, kind, body, data, verified)
  select m.group_id, new.user_id, 'achievement', '',
         jsonb_build_object('type', new.kind, 'ref', new.ref, 'points', new.points), true
  from group_members m
  where m.user_id = new.user_id;
  return null;
end;
$$;

drop trigger if exists point_events_achievement on public.point_events;
create trigger point_events_achievement after insert on public.point_events
  for each row when (new.kind in ('exam', 'promo')) execute function public.post_achievement();

revoke all on function public.is_group_member(uuid) from public;
grant execute on function public.is_group_member(uuid) to anon, authenticated; -- RLS 정책이 호출하므로 필요 (로그인 안 했으면 false)
revoke all on function public.group_json(uuid, uuid) from public, anon, authenticated;
revoke all on function public.group_owner_left(uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_group(text, text) from public, anon;
grant execute on function public.create_group(text, text) to authenticated;
revoke all on function public.join_group(text) from public, anon;
grant execute on function public.join_group(text) to authenticated;
revoke all on function public.my_groups() from public, anon;
grant execute on function public.my_groups() to authenticated;
revoke all on function public.leave_group(uuid) from public, anon;
grant execute on function public.leave_group(uuid) to authenticated;
revoke all on function public.group_feed(uuid, timestamptz, int) from public, anon;
grant execute on function public.group_feed(uuid, timestamptz, int) to authenticated;
revoke all on function public.group_ranking(uuid, text) from public, anon;
grant execute on function public.group_ranking(uuid, text) to authenticated;
revoke all on function public.toggle_reaction(uuid, text) from public, anon;
grant execute on function public.toggle_reaction(uuid, text) to authenticated;

-- ───────── 실시간 (그룹 피드 자동 갱신) ─────────
do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'posts'
  ) then
    alter publication supabase_realtime add table public.posts;
  end if;
end $$;

-- ───────── 테이블 권한 (2026-11-21 추가) ─────────
-- 새 Supabase 프로젝트는 anon(로그인 전)·authenticated(로그인 후) 역할에 테이블 권한을 자동으로 주지 않아서
-- 앱이 "permission denied for table …" 로 막힙니다. 여기서 테이블에 접근할 수 있는 권한만 열고,
-- 어떤 행을 보고 쓸 수 있는지는 위의 RLS 정책이 그대로 정합니다. 여러 번 실행해도 안전합니다.
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.point_events to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select, insert, update on public.progress to authenticated;
grant select on public.groups to authenticated;
grant update (name, emoji) on public.groups to authenticated;
grant select, delete on public.group_members to authenticated;
grant select, insert, delete on public.posts to authenticated;
grant select, insert, delete on public.reactions to authenticated;

-- ───────── 하루 학습 기록 · 비공개 프로필 (2026-11-22 추가) ─────────
-- 테이블
--   daily_activity   하루 학습 요약 (사용자·날짜마다 한 줄: 공부 시간(초)·본 단어·푼 문제·앱 연 횟수, 마지막 접속 시각)
--                    — 본인만 읽기, 쓰기는 log_activity() 로만 (화면마다 기록하는 추적이 아니라 하루 합계만)
--   profile_private  동의한 사람만 적는 선택 정보 (성별 f/m, 모국어 lo/th/vi, 동의 시각) — 절대 공개 안 함, 본인만 읽기·쓰기·삭제
-- 함수
--   log_activity(day, seconds, words, questions, sessions)  그날 합계에 더함 (로그인 필요 'not_logged_in')
--       day 는 라오스 시간(Asia/Vientiane) 기준 오늘 또는 어제만 ('bad_day'), 음수·null 은 'bad_value'
--       한 번에 최대 3600초·단어 2000·문제 2000·20회 (넘으면 조용히 줄임), 하루 합계는 86400초·20000·20000·1000 에서 멈춤
--   delete_my_data()  위 두 테이블의 내 행도 함께 지우도록 다시 만듦 (나머지 동작은 그대로)

create table if not exists public.daily_activity (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  study_seconds int not null default 0 check (study_seconds between 0 and 86400),
  words_seen int not null default 0 check (words_seen between 0 and 20000),
  questions int not null default 0 check (questions between 0 and 20000),
  sessions int not null default 0 check (sessions between 0 and 1000),
  last_seen timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.profile_private (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  gender text check (gender in ('f', 'm')),
  native text check (native in ('lo', 'th', 'vi')),
  consent_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.daily_activity enable row level security;
alter table public.profile_private enable row level security;

-- daily_activity: 본인 행만 읽기. 쓰기 정책 없음 → 직접 쓰기 불가, log_activity() 로만
drop policy if exists "read own activity" on public.daily_activity;
create policy "read own activity" on public.daily_activity for select using (auth.uid() = user_id);

-- profile_private: 본인 행만 읽기·쓰기·삭제 (다른 사람·로그인 전에는 절대 안 보임)
drop policy if exists "read own private profile" on public.profile_private;
create policy "read own private profile" on public.profile_private for select using (auth.uid() = user_id);
drop policy if exists "insert own private profile" on public.profile_private;
create policy "insert own private profile" on public.profile_private for insert with check (auth.uid() = user_id);
drop policy if exists "update own private profile" on public.profile_private;
create policy "update own private profile" on public.profile_private for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "delete own private profile" on public.profile_private;
create policy "delete own private profile" on public.profile_private for delete using (auth.uid() = user_id);

grant select on public.daily_activity to authenticated;
grant select, insert, update, delete on public.profile_private to authenticated;

create or replace function public.log_activity(p_day date, p_seconds int, p_words int, p_questions int, p_sessions int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Vientiane')::date;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if p_day is null or p_seconds is null or p_words is null or p_questions is null or p_sessions is null
     or p_seconds < 0 or p_words < 0 or p_questions < 0 or p_sessions < 0 then
    raise exception 'bad_value';
  end if;
  if p_day <> v_today and p_day <> v_today - 1 then
    raise exception 'bad_day';
  end if;
  insert into daily_activity as a (user_id, day, study_seconds, words_seen, questions, sessions, last_seen)
    values (uid, p_day, least(p_seconds, 3600), least(p_words, 2000), least(p_questions, 2000), least(p_sessions, 20), now())
  on conflict (user_id, day) do update set
    study_seconds = least(a.study_seconds + excluded.study_seconds, 86400),
    words_seen = least(a.words_seen + excluded.words_seen, 20000),
    questions = least(a.questions + excluded.questions, 20000),
    sessions = least(a.sessions + excluded.sessions, 1000),
    last_seen = now();
end;
$$;

revoke all on function public.log_activity(date, int, int, int, int) from public, anon;
grant execute on function public.log_activity(date, int, int, int, int) to authenticated;

-- 내 데이터 삭제: 하루 학습 기록·비공개 프로필도 함께
create or replace function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g record;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  -- 스터디 그룹: 내 반응·글 삭제 후 모든 그룹에서 나가기
  -- (방장이었던 그룹은 leave_group 과 똑같이 가장 먼저 들어온 멤버에게 넘기거나, 아무도 없으면 삭제 — group_members 삭제 트리거가 처리)
  delete from reactions where user_id = auth.uid();
  delete from posts where user_id = auth.uid();
  delete from group_members where user_id = auth.uid();
  for g in select id from groups where owner = auth.uid() loop
    perform group_owner_left(g.id, auth.uid());
  end loop;
  delete from point_events where user_id = auth.uid();
  delete from progress where user_id = auth.uid();
  delete from daily_activity where user_id = auth.uid();
  delete from profile_private where user_id = auth.uid();
  delete from profiles where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;

-- ───────── 번역 검수 (2026-11-22 추가) ─────────
-- 원어민이 앱의 번역(라오어·태국어·베트남어)을 보고 [맞아요] / [고칠게요]를 남기는 곳.
-- 단어 id 는 내용이 바뀌면 달라질 수 있어서, 단원 id + 한국어 + 그때 보던 번역을 함께 저장합니다.
-- 한 사람이 같은 항목·언어에는 한 번만 (다시 보내면 고쳐짐). 본인 것만 보이고, 결과는 운영자가 SQL Editor 에서 봅니다:
--   select unit_id, ko, lang, current_text, verdict, suggestion, count(*) from translation_reviews
--   group by 1,2,3,4,5,6 order by 1,2;
create table if not exists public.translation_reviews (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  unit_id text not null check (char_length(unit_id) between 1 and 80),
  ko text not null check (char_length(ko) between 1 and 200),
  lang text not null check (lang in ('lo', 'th', 'vi')),
  current_text text not null default '' check (char_length(current_text) <= 300),
  verdict text not null check (verdict in ('ok', 'fix')),
  suggestion text not null default '' check (char_length(suggestion) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, unit_id, ko, lang)
);
create index if not exists translation_reviews_item_idx on public.translation_reviews (unit_id, lang);

alter table public.translation_reviews enable row level security;
drop policy if exists "read own reviews" on public.translation_reviews;
create policy "read own reviews" on public.translation_reviews for select using (auth.uid() = user_id);
drop policy if exists "write own reviews" on public.translation_reviews;
create policy "write own reviews" on public.translation_reviews for insert with check (auth.uid() = user_id);
drop policy if exists "update own reviews" on public.translation_reviews;
create policy "update own reviews" on public.translation_reviews for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "delete own reviews" on public.translation_reviews;
create policy "delete own reviews" on public.translation_reviews for delete using (auth.uid() = user_id);
grant select, insert, update, delete on public.translation_reviews to authenticated;

-- 내 데이터 삭제 때 검수 기록도 지움 (on delete cascade 는 계정 삭제 때만이라 여기서 따로)
create or replace function public.delete_my_review_data()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.translation_reviews where user_id = auth.uid();
$$;
revoke all on function public.delete_my_review_data() from public, anon;
grant execute on function public.delete_my_review_data() to authenticated;

-- ═════════ 몽골어 학습자 (v0.20) ═════════
-- 학습자 언어(native)·번역 검수 언어(lang)에 'mn' 추가. 두 번 실행해도 안전
alter table public.profile_private drop constraint if exists profile_private_native_check;
alter table public.profile_private add constraint profile_private_native_check check (native in ('lo', 'th', 'vi', 'mn'));
alter table public.translation_reviews drop constraint if exists translation_reviews_lang_check;
alter table public.translation_reviews add constraint translation_reviews_lang_check check (lang in ('lo', 'th', 'vi', 'mn'));

-- ═════════ 아랍어 학습자 · 레바논 (v0.21) ═════════
-- 학습자 언어(native)·번역 검수 언어(lang)에 'ar' 추가. 두 번 실행해도 안전
alter table public.profile_private drop constraint if exists profile_private_native_check;
alter table public.profile_private add constraint profile_private_native_check check (native in ('lo', 'th', 'vi', 'mn', 'ar'));
alter table public.translation_reviews drop constraint if exists translation_reviews_lang_check;
alter table public.translation_reviews add constraint translation_reviews_lang_check check (lang in ('lo', 'th', 'vi', 'mn', 'ar'));

-- ═════════ 관리자 · 사용 현황 (v0.22) ═════════
-- admins           관리자 계정 목록. 정책이 없어 앱(anon·authenticated)에서는 읽기·쓰기 모두 불가 → SQL 편집기에서만 추가·삭제
--                  예) insert into public.admins (user_id) select id from auth.users where email = '관리자 이메일';
-- is_admin()       지금 로그인한 계정이 관리자인지 (설정 화면에 '관리자' 버튼을 보일지)
-- admin_overview(days)   가입·활동 합계, 날짜별 신규 가입·활동자, 나라·언어·코스별 사용자 수 (관리자만, 아니면 'not_admin')
-- admin_users(search, order, limit, offset)   사용자별 사용 현황 목록 (관리자만)
-- admin_user_detail(user)   한 사람의 최근 60일 학습·최근 포인트 기록 (관리자만)
-- 이름·사진은 profiles 에 올라간 값 그대로 = 본인이 '이름 일부 가리기'를 켰으면 관리자에게도 가린 채로 보임
-- 날짜는 앱과 같이 라오스 시간(Asia/Vientiane) 기준

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (select 1 from admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create or replace function public.admin_overview(p_days int default 30)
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
  with days as (
    select (v_today - g)::date as day from generate_series(0, d - 1) g
  ),
  signups as (
    select (created_at at time zone 'Asia/Vientiane')::date as day, count(*)::int as n from profiles group by 1
  ),
  act as (
    select day, count(*)::int as users, sum(study_seconds)::bigint as seconds from daily_activity where day > v_today - d group by day
  )
  select jsonb_build_object(
    'today', v_today,
    'users', (select count(*) from profiles),
    'new_today', coalesce((select n from signups where day = v_today), 0),
    'new_7d', (select count(*) from profiles where (created_at at time zone 'Asia/Vientiane')::date > v_today - 7),
    'new_30d', (select count(*) from profiles where (created_at at time zone 'Asia/Vientiane')::date > v_today - 30),
    'active_today', (select count(distinct user_id) from daily_activity where day = v_today),
    'active_7d', (select count(distinct user_id) from daily_activity where day > v_today - 7),
    'active_30d', (select count(distinct user_id) from daily_activity where day > v_today - 30),
    'seconds_7d', (select coalesce(sum(study_seconds), 0) from daily_activity where day > v_today - 7),
    'points_7d', (select coalesce(sum(points), 0) from point_events where created_at > now() - interval '7 days'),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object('day', days.day, 'signups', coalesce(s.n, 0), 'active', coalesce(a.users, 0), 'seconds', coalesce(a.seconds, 0)) order by days.day), '[]'::jsonb)
      from days left join signups s on s.day = days.day left join act a on a.day = days.day
    ),
    'countries', (select coalesce(jsonb_object_agg(country, n), '{}'::jsonb) from (select country, count(*) as n from profiles group by country) x),
    'natives', (select coalesce(jsonb_object_agg(native, n), '{}'::jsonb) from (select coalesce(native, '?') as native, count(*) as n from profile_private group by 1) x),
    'courses', (select coalesce(jsonb_object_agg(course, n), '{}'::jsonb) from (select coalesce(data->>'course', 'basic') as course, count(*) as n from progress group by 1) x)
  ) into r;
  return r;
end;
$$;
revoke all on function public.admin_overview(int) from public, anon;
grant execute on function public.admin_overview(int) to authenticated;

-- 다음 마이그레이션(접속 위치)에서 반환 열이 늘어나므로, 다시 실행해도 되게 먼저 지움
drop function if exists public.admin_users(text, text, int, int);
create or replace function public.admin_users(p_search text default null, p_order text default 'recent', p_limit int default 50, p_offset int default 0)
returns table (
  user_id uuid, display_name text, avatar_url text, country text, created_at timestamptz, last_seen timestamptz,
  active_days int, study_seconds bigint, words bigint, questions bigint, points bigint, points_7d bigint,
  course text, topik_level int, native text, hour_caps int, fast int, correct int, total bigint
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
  return query
  with a as (
    select da.user_id, max(da.last_seen) as last_seen, count(*)::int as days, sum(da.study_seconds)::bigint as secs,
           sum(da.words_seen)::bigint as words, sum(da.questions)::bigint as qs
    from daily_activity da group by da.user_id
  ),
  pe as (
    select e.user_id, sum(e.points)::bigint as pts, coalesce(sum(e.points) filter (where e.created_at > now() - interval '7 days'), 0)::bigint as pts7
    from point_events e group by e.user_id
  ),
  rows as (
    select p.id, p.display_name, p.avatar_url, p.country, p.created_at, a.last_seen,
           coalesce(a.days, 0) as days, coalesce(a.secs, 0)::bigint as secs, coalesce(a.words, 0)::bigint as words, coalesce(a.qs, 0)::bigint as qs,
           coalesce(pe.pts, 0)::bigint as pts, coalesce(pe.pts7, 0)::bigint as pts7,
           coalesce(g.data->>'course', 'basic') as course,
           case when (g.data->>'topikLevel') ~ '^[0-9]+$' then (g.data->>'topikLevel')::int else null end as topik,
           pp.native,
           case when (g.data->'cheat'->>'hourCaps') ~ '^[0-9]+$' then (g.data->'cheat'->>'hourCaps')::int else 0 end as caps,
           case when (g.data->'cheat'->>'fast') ~ '^[0-9]+$' then (g.data->'cheat'->>'fast')::int else 0 end as fast,
           case when (g.data->'cheat'->>'correct') ~ '^[0-9]+$' then (g.data->'cheat'->>'correct')::int else 0 end as correct
    from profiles p
    left join a on a.user_id = p.id
    left join pe on pe.user_id = p.id
    left join progress g on g.user_id = p.id
    left join profile_private pp on pp.user_id = p.id
    where p_search is null or p_search = '' or p.display_name ilike '%' || p_search || '%'
  )
  select r.id, r.display_name, r.avatar_url, r.country, r.created_at, r.last_seen, r.days, r.secs, r.words, r.qs, r.pts, r.pts7,
         r.course, r.topik, r.native, r.caps, r.fast, r.correct, count(*) over ()
  from rows r
  order by
    case when p_order = 'new' then extract(epoch from r.created_at) end desc nulls last,
    case when p_order = 'points' then r.pts end desc nulls last,
    case when p_order = 'time' then r.secs end desc nulls last,
    case when p_order = 'suspect' then r.caps * 100 + case when r.correct >= 20 then (r.fast * 100 / r.correct) else 0 end end desc nulls last,
    r.last_seen desc nulls last,
    r.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
revoke all on function public.admin_users(text, text, int, int) from public, anon;
grant execute on function public.admin_users(text, text, int, int) to authenticated;

create or replace function public.admin_user_detail(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Vientiane')::date;
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  return jsonb_build_object(
    'activity', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'seconds', study_seconds, 'words', words_seen, 'questions', questions, 'sessions', sessions) order by day), '[]'::jsonb)
      from daily_activity where user_id = p_user and day > v_today - 60
    ),
    'points', (
      select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb)
      from (select kind, ref, points, created_at from point_events where user_id = p_user order by created_at desc limit 50) x
    ),
    'groups', (select count(*) from group_members where user_id = p_user),
    'study_days', (select coalesce(jsonb_array_length(data->'studyDays'), 0) from progress where user_id = p_user),
    'streak', (select data->'streak' from progress where user_id = p_user)
  );
end;
$$;
revoke all on function public.admin_user_detail(uuid) from public, anon;
grant execute on function public.admin_user_detail(uuid) to authenticated;

-- ═════════ 접속 위치 (대략적인 나라·도시) · 관리자 화면용 (v0.23) ═════════
-- daily_activity 에 그날 접속한 나라·도시만 적음. IP 주소 자체는 어디에도 저장하지 않음
-- log_geo(country, city)   로그인한 사람만, 하루 한 번 앱이 부름
--   나라: 서버가 받은 요청의 cf-ipcountry 헤더(있으면) → 없으면 앱이 보낸 값. 두 글자 대문자만
--   도시: 앱이 IP 위치 서비스(GeoJS)로 알아낸 대략적인 도시 이름 (80자까지, 틀릴 수 있음)
-- admin_users 에 마지막 접속 나라·도시, admin_overview 에 최근 30일 접속 도시별 사람 수, admin_user_detail 날짜별 위치 추가
-- 내 데이터 삭제(delete_my_data) 때 daily_activity 와 함께 지워짐

alter table public.daily_activity add column if not exists geo_country text;
alter table public.daily_activity add column if not exists geo_city text;
alter table public.daily_activity drop constraint if exists daily_activity_geo_country_check;
alter table public.daily_activity add constraint daily_activity_geo_country_check check (geo_country is null or geo_country ~ '^[A-Z]{2}$');
alter table public.daily_activity drop constraint if exists daily_activity_geo_city_check;
alter table public.daily_activity add constraint daily_activity_geo_city_check check (geo_city is null or char_length(geo_city) between 1 and 80);

create or replace function public.log_geo(p_country text default null, p_city text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Vientiane')::date;
  v_header text := upper(coalesce(nullif(current_setting('request.headers', true), '')::json->>'cf-ipcountry', ''));
  v_country text;
  v_city text := nullif(left(btrim(regexp_replace(coalesce(p_city, ''), '[[:cntrl:]<>]', '', 'g')), 80), '');
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  v_country := case
    when v_header ~ '^[A-Z]{2}$' and v_header not in ('XX', 'T1') then v_header
    when upper(coalesce(p_country, '')) ~ '^[A-Z]{2}$' then upper(p_country)
    else null
  end;
  if v_country is null and v_city is null then
    return;
  end if;
  insert into daily_activity as a (user_id, day, geo_country, geo_city, last_seen)
    values (uid, v_today, v_country, v_city, now())
  on conflict (user_id, day) do update set
    geo_country = coalesce(excluded.geo_country, a.geo_country),
    geo_city = coalesce(excluded.geo_city, a.geo_city);
end;
$$;
revoke all on function public.log_geo(text, text) from public, anon;
grant execute on function public.log_geo(text, text) to authenticated;

-- 반환 열이 늘어서 다시 만듦
drop function if exists public.admin_users(text, text, int, int);
create or replace function public.admin_users(p_search text default null, p_order text default 'recent', p_limit int default 50, p_offset int default 0)
returns table (
  user_id uuid, display_name text, avatar_url text, country text, created_at timestamptz, last_seen timestamptz,
  active_days int, study_seconds bigint, words bigint, questions bigint, points bigint, points_7d bigint,
  course text, topik_level int, native text, hour_caps int, fast int, correct int,
  geo_country text, geo_city text, total bigint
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
  return query
  with a as (
    select da.user_id, max(da.last_seen) as last_seen, count(*)::int as days, sum(da.study_seconds)::bigint as secs,
           sum(da.words_seen)::bigint as words, sum(da.questions)::bigint as qs
    from daily_activity da group by da.user_id
  ),
  geo as (
    select distinct on (da.user_id) da.user_id, da.geo_country, da.geo_city
    from daily_activity da
    where da.geo_country is not null or da.geo_city is not null
    order by da.user_id, da.day desc
  ),
  pe as (
    select e.user_id, sum(e.points)::bigint as pts, coalesce(sum(e.points) filter (where e.created_at > now() - interval '7 days'), 0)::bigint as pts7
    from point_events e group by e.user_id
  ),
  rows as (
    select p.id, p.display_name, p.avatar_url, p.country, p.created_at, a.last_seen,
           coalesce(a.days, 0) as days, coalesce(a.secs, 0)::bigint as secs, coalesce(a.words, 0)::bigint as words, coalesce(a.qs, 0)::bigint as qs,
           coalesce(pe.pts, 0)::bigint as pts, coalesce(pe.pts7, 0)::bigint as pts7,
           coalesce(g.data->>'course', 'basic') as course,
           case when (g.data->>'topikLevel') ~ '^[0-9]+$' then (g.data->>'topikLevel')::int else null end as topik,
           pp.native,
           case when (g.data->'cheat'->>'hourCaps') ~ '^[0-9]+$' then (g.data->'cheat'->>'hourCaps')::int else 0 end as caps,
           case when (g.data->'cheat'->>'fast') ~ '^[0-9]+$' then (g.data->'cheat'->>'fast')::int else 0 end as fast,
           case when (g.data->'cheat'->>'correct') ~ '^[0-9]+$' then (g.data->'cheat'->>'correct')::int else 0 end as correct,
           geo.geo_country, geo.geo_city
    from profiles p
    left join a on a.user_id = p.id
    left join geo on geo.user_id = p.id
    left join pe on pe.user_id = p.id
    left join progress g on g.user_id = p.id
    left join profile_private pp on pp.user_id = p.id
    where p_search is null or p_search = '' or p.display_name ilike '%' || p_search || '%'
  )
  select r.id, r.display_name, r.avatar_url, r.country, r.created_at, r.last_seen, r.days, r.secs, r.words, r.qs, r.pts, r.pts7,
         r.course, r.topik, r.native, r.caps, r.fast, r.correct, r.geo_country, r.geo_city, count(*) over ()
  from rows r
  order by
    case when p_order = 'new' then extract(epoch from r.created_at) end desc nulls last,
    case when p_order = 'points' then r.pts end desc nulls last,
    case when p_order = 'time' then r.secs end desc nulls last,
    case when p_order = 'suspect' then r.caps * 100 + case when r.correct >= 20 then (r.fast * 100 / r.correct) else 0 end end desc nulls last,
    r.last_seen desc nulls last,
    r.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
revoke all on function public.admin_users(text, text, int, int) from public, anon;
grant execute on function public.admin_users(text, text, int, int) to authenticated;

-- 개요: 최근 30일 접속 도시별·나라별 사람 수 추가 (나머지는 그대로)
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
  return jsonb_build_object(
    'countries', (
      select coalesce(jsonb_object_agg(geo_country, n), '{}'::jsonb)
      from (select geo_country, count(distinct user_id) as n from daily_activity where day > v_today - d and geo_country is not null group by geo_country) x
    ),
    'cities', (
      select coalesce(jsonb_agg(jsonb_build_object('country', geo_country, 'city', geo_city, 'n', n) order by n desc), '[]'::jsonb)
      from (
        select geo_country, geo_city, count(distinct user_id) as n
        from daily_activity where day > v_today - d and geo_city is not null
        group by geo_country, geo_city order by n desc limit 30
      ) x
    )
  );
end;
$$;
revoke all on function public.admin_access_places(int) from public, anon;
grant execute on function public.admin_access_places(int) to authenticated;

-- 한 사람 상세: 날짜별 위치도
create or replace function public.admin_user_detail(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Vientiane')::date;
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  return jsonb_build_object(
    'activity', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'seconds', study_seconds, 'words', words_seen, 'questions', questions, 'sessions', sessions, 'country', geo_country, 'city', geo_city) order by day), '[]'::jsonb)
      from daily_activity where user_id = p_user and day > v_today - 60
    ),
    'points', (
      select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb)
      from (select kind, ref, points, created_at from point_events where user_id = p_user order by created_at desc limit 50) x
    ),
    'groups', (select count(*) from group_members where user_id = p_user),
    'study_days', (select coalesce(jsonb_array_length(data->'studyDays'), 0) from progress where user_id = p_user),
    'streak', (select data->'streak' from progress where user_id = p_user)
  );
end;
$$;
revoke all on function public.admin_user_detail(uuid) from public, anon;
grant execute on function public.admin_user_detail(uuid) to authenticated;

-- ═════════ 커뮤니티 v2: 전체 공개 글 · 댓글 · 신고 · 차단 · 관리자 관리 (v0.24) ═════════
-- 글은 두 가지
--   전체 공개 (visibility 'public', group_id 없음) — 누구나 읽기(로그인 전에도), 로그인한 사람이 쓰기. 말머리: 질문·공부 인증·일·생활·자유
--   그룹 (visibility 'group') — 지금까지처럼 그 그룹 멤버만
-- 댓글(comments): 글을 볼 수 있는 사람만 읽고 쓰기. 지우기는 댓글 쓴 사람 · 글쓴이 · 그룹 방장 · 관리자
-- 신고(reports): 서로 다른 3명이 신고하면 자동으로 숨김 → 관리자가 확인(숨김 유지 · 되살리기 · 삭제)
-- 차단(user_blocks): 내가 차단한 사람의 글·댓글은 나에게 안 보임
-- 쓰기는 모두 함수로만 (하루 글 공개 10개 · 그룹 50개, 댓글 100개까지). 테이블 직접 읽기·쓰기 불가
-- 함수: public_feed · create_post · post_thread · add_comment · delete_comment · report_content · block_user · my_blocks · my_activity
--       admin_reports · admin_moderate (관리자만). group_feed 에 댓글 수 추가 · 숨긴 글/차단한 사람 제외. toggle_reaction 은 공개 글에도
-- delete_my_data 는 댓글 · 신고 · 차단 기록도 함께 삭제

alter table public.posts alter column group_id drop not null;
alter table public.posts add column if not exists visibility text not null default 'group';
alter table public.posts add column if not exists category text;
alter table public.posts add column if not exists hidden boolean not null default false;
alter table public.posts drop constraint if exists posts_visibility_check;
alter table public.posts add constraint posts_visibility_check check ((visibility = 'group' and group_id is not null) or (visibility = 'public' and group_id is null));
alter table public.posts drop constraint if exists posts_category_check;
alter table public.posts add constraint posts_category_check check (category is null or category in ('question', 'study', 'life', 'free'));
alter table public.posts drop constraint if exists posts_body_check;
alter table public.posts add constraint posts_body_check check (char_length(body) <= 1000);
create index if not exists posts_public_created_idx on public.posts (created_at desc) where visibility = 'public';
create index if not exists posts_user_created_idx on public.posts (user_id, created_at desc);

-- 공개 글은 누구나 읽을 수 있음 (그룹 글 정책은 그대로)
drop policy if exists "anyone reads public posts" on public.posts;
create policy "anyone reads public posts" on public.posts for select using (visibility = 'public' and not hidden);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists comments_post_idx on public.comments (post_id, created_at);
create index if not exists comments_user_idx on public.comments (user_id, created_at desc);
alter table public.comments enable row level security;
revoke all on public.comments from anon, authenticated;
drop trigger if exists comments_set_created_at on public.comments;
create trigger comments_set_created_at before insert on public.comments
  for each row execute function public.posts_set_created_at();

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  reason text not null check (reason in ('spam', 'abuse', 'sexual', 'privacy', 'other')),
  created_at timestamptz not null default now(),
  check ((post_id is null) <> (comment_id is null))
);
create unique index if not exists reports_once on public.reports (reporter, coalesce(post_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(comment_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

create table if not exists public.user_blocks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;

-- 이 글을 지금 사람이 볼 수 있나 (숨김 아님 + 공개이거나 그 그룹 멤버)
create or replace function public.can_see_post(p_post uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from posts p
    where p.id = p_post and not p.hidden and (p.visibility = 'public' or public.is_group_member(p.group_id))
  );
$$;
revoke all on function public.can_see_post(uuid) from public, anon;
grant execute on function public.can_see_post(uuid) to authenticated;

-- 글 한 개를 앱에 보낼 모양 (피드·상세 공통)
create or replace function public.post_json(p_post uuid, p_uid uuid)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'name', coalesce(pr.display_name, ''),
    'avatar', pr.avatar_url,
    'country', pr.country,
    'visibility', p.visibility,
    'group_id', p.group_id,
    'group_name', g.name,
    'group_emoji', g.emoji,
    'category', p.category,
    'kind', p.kind,
    'body', p.body,
    'data', p.data,
    'verified', p.verified,
    'created_at', p.created_at,
    'reactions', (
      select coalesce(json_object_agg(r.emoji, r.n order by r.first_at), '{}'::json)
      from (select emoji, count(*)::int as n, min(created_at) as first_at from reactions where post_id = p.id group by emoji) r
    ),
    'mine', (select coalesce(json_agg(r.emoji order by r.created_at), '[]'::json) from reactions r where r.post_id = p.id and r.user_id = p_uid),
    'comments', (
      select count(*)::int from comments c
      where c.post_id = p.id and not c.hidden
        and (p_uid is null or not exists (select 1 from user_blocks b where b.user_id = p_uid and b.blocked_id = c.user_id))
    )
  )
  from posts p
  left join profiles pr on pr.id = p.user_id
  left join groups g on g.id = p.group_id
  where p.id = p_post;
$$;
revoke all on function public.post_json(uuid, uuid) from public, anon, authenticated;

create or replace function public.public_feed(p_category text default null, p_country text default null, p_before timestamptz default null, p_limit int default 20)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v json;
begin
  select coalesce(json_agg(post_json(x.id, uid) order by x.created_at desc, x.id desc), '[]'::json) into v
  from (
    select p.id, p.created_at
    from posts p
    left join profiles pr on pr.id = p.user_id
    where p.visibility = 'public' and not p.hidden
      and (p_category is null or p.category = p_category)
      and (p_country is null or pr.country = p_country)
      and (p_before is null or p.created_at < p_before)
      and (uid is null or not exists (select 1 from user_blocks b where b.user_id = uid and b.blocked_id = p.user_id))
    order by p.created_at desc, p.id desc
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
  ) x;
  return v;
end;
$$;
grant execute on function public.public_feed(text, text, timestamptz, int) to anon, authenticated;

create or replace function public.create_post(p_visibility text, p_group uuid default null, p_category text default null, p_body text default '')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 1000 then
    raise exception 'bad_body';
  end if;
  if p_visibility = 'public' then
    if (select count(*) from posts where user_id = uid and visibility = 'public' and created_at > now() - interval '1 day') >= 10 then
      raise exception 'too_many_posts';
    end if;
    insert into posts (group_id, user_id, kind, body, visibility, category)
      values (null, uid, 'text', v_body, 'public', case when p_category in ('question', 'study', 'life', 'free') then p_category else 'free' end)
      returning id into v_id;
  elsif p_visibility = 'group' then
    if p_group is null or not is_group_member(p_group) then
      raise exception 'not_member';
    end if;
    if (select count(*) from posts where user_id = uid and visibility = 'group' and created_at > now() - interval '1 day') >= 50 then
      raise exception 'too_many_posts';
    end if;
    insert into posts (group_id, user_id, kind, body, visibility) values (p_group, uid, 'text', v_body, 'group') returning id into v_id;
  else
    raise exception 'bad_visibility';
  end if;
  return v_id;
end;
$$;
revoke all on function public.create_post(text, uuid, text, text) from public, anon;
grant execute on function public.create_post(text, uuid, text, text) to authenticated;

-- 글 + 댓글 (공개 글은 로그인 전에도)
create or replace function public.post_thread(p_post uuid)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_vis text;
begin
  select visibility into v_vis from posts where id = p_post and not hidden;
  if v_vis is null or (v_vis = 'group' and (uid is null or not is_group_member((select group_id from posts where id = p_post)))) then
    raise exception 'not_found';
  end if;
  return json_build_object(
    'post', post_json(p_post, uid),
    'comments', (
      select coalesce(json_agg(json_build_object(
          'id', c.id, 'user_id', c.user_id, 'name', coalesce(pr.display_name, ''), 'avatar', pr.avatar_url, 'country', pr.country,
          'body', c.body, 'created_at', c.created_at, 'mine', c.user_id = uid
        ) order by c.created_at, c.id), '[]'::json)
      from comments c
      left join profiles pr on pr.id = c.user_id
      where c.post_id = p_post and not c.hidden
        and (uid is null or not exists (select 1 from user_blocks b where b.user_id = uid and b.blocked_id = c.user_id))
    )
  );
end;
$$;
grant execute on function public.post_thread(uuid) to anon, authenticated;

create or replace function public.add_comment(p_post uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if not can_see_post(p_post) then
    raise exception 'not_found';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 500 then
    raise exception 'bad_body';
  end if;
  if (select count(*) from comments where user_id = uid and created_at > now() - interval '1 day') >= 100 then
    raise exception 'too_many_comments';
  end if;
  insert into comments (post_id, user_id, body) values (p_post, uid, v_body) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.add_comment(uuid, text) from public, anon;
grant execute on function public.add_comment(uuid, text) to authenticated;

create or replace function public.delete_comment(p_comment uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  delete from comments c
  using posts p
  where c.id = p_comment and p.id = c.post_id
    and (c.user_id = uid or p.user_id = uid or exists (select 1 from groups g where g.id = p.group_id and g.owner = uid) or is_admin());
  if not found then
    raise exception 'not_allowed';
  end if;
end;
$$;
revoke all on function public.delete_comment(uuid) from public, anon;
grant execute on function public.delete_comment(uuid) to authenticated;

-- 신고: 같은 것을 한 사람이 한 번만. 서로 다른 3명이 신고하면 숨김. 숨겨졌는지 돌려줌
create or replace function public.report_content(p_post uuid default null, p_comment uuid default null, p_reason text default 'other')
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_post uuid := p_post;
  n int;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if (p_post is null) = (p_comment is null) then
    raise exception 'bad_target';
  end if;
  if p_comment is not null then
    select post_id into v_post from comments where id = p_comment;
  end if;
  if v_post is null or not can_see_post(v_post) then
    raise exception 'not_found';
  end if;
  insert into reports (reporter, post_id, comment_id, reason)
    values (uid, p_post, p_comment, case when p_reason in ('spam', 'abuse', 'sexual', 'privacy', 'other') then p_reason else 'other' end)
  on conflict do nothing;
  if p_comment is not null then
    select count(distinct reporter) into n from reports where comment_id = p_comment;
    if n >= 3 then
      update comments set hidden = true where id = p_comment;
      return true;
    end if;
  else
    select count(distinct reporter) into n from reports where post_id = p_post;
    if n >= 3 then
      update posts set hidden = true where id = p_post;
      return true;
    end if;
  end if;
  return false;
end;
$$;
revoke all on function public.report_content(uuid, uuid, text) from public, anon;
grant execute on function public.report_content(uuid, uuid, text) to authenticated;

create or replace function public.block_user(p_user uuid, p_block boolean default true)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if p_user is null or p_user = uid then
    raise exception 'bad_target';
  end if;
  if p_block then
    insert into user_blocks (user_id, blocked_id) values (uid, p_user) on conflict do nothing;
  else
    delete from user_blocks where user_id = uid and blocked_id = p_user;
  end if;
end;
$$;
revoke all on function public.block_user(uuid, boolean) from public, anon;
grant execute on function public.block_user(uuid, boolean) to authenticated;

create or replace function public.my_blocks()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(json_agg(json_build_object('user_id', b.blocked_id, 'name', coalesce(pr.display_name, ''), 'avatar', pr.avatar_url) order by b.created_at desc), '[]'::json)
  from user_blocks b left join profiles pr on pr.id = b.blocked_id
  where b.user_id = auth.uid();
$$;
revoke all on function public.my_blocks() from public, anon;
grant execute on function public.my_blocks() to authenticated;

-- 내 활동: 내가 쓴 글(공개·그룹, 마지막 댓글 시각) · 내가 쓴 댓글
create or replace function public.my_activity()
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  return json_build_object(
    'posts', (
      select coalesce(json_agg(json_build_object(
          'id', p.id, 'visibility', p.visibility, 'group_name', g.name, 'group_emoji', g.emoji, 'category', p.category,
          'body', left(p.body, 140), 'created_at', p.created_at, 'hidden', p.hidden,
          'comments', (select count(*)::int from comments c where c.post_id = p.id and not c.hidden),
          'last_comment_at', (select max(c.created_at) from comments c where c.post_id = p.id and c.user_id <> uid and not c.hidden)
        ) order by p.created_at desc), '[]'::json)
      from (select * from posts where user_id = uid and kind = 'text' order by created_at desc limit 30) p
      left join groups g on g.id = p.group_id
      where p.visibility = 'public' or is_group_member(p.group_id)
    ),
    'comments', (
      select coalesce(json_agg(json_build_object(
          'id', c.id, 'post_id', c.post_id, 'body', left(c.body, 140), 'created_at', c.created_at,
          'post_body', left(p.body, 60), 'visibility', p.visibility, 'group_name', g.name
        ) order by c.created_at desc), '[]'::json)
      from (select * from comments where user_id = uid order by created_at desc limit 30) c
      join posts p on p.id = c.post_id
      left join groups g on g.id = p.group_id
      where not p.hidden and (p.visibility = 'public' or is_group_member(p.group_id))
    )
  );
end;
$$;
revoke all on function public.my_activity() from public, anon;
grant execute on function public.my_activity() to authenticated;

-- 그룹 피드: 댓글 수 · 숨긴 글과 차단한 사람 제외 (모양은 post_json 과 같음)
create or replace function public.group_feed(p_group uuid, p_before timestamptz default null, p_limit int default 30)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v json;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if not is_group_member(p_group) then
    raise exception 'not_member';
  end if;
  select coalesce(json_agg(post_json(x.id, uid) order by x.created_at desc, x.id desc), '[]'::json) into v
  from (
    select p.id, p.created_at from posts p
    where p.group_id = p_group and not p.hidden
      and (p_before is null or p.created_at < p_before)
      and not exists (select 1 from user_blocks b where b.user_id = uid and b.blocked_id = p.user_id)
    order by p.created_at desc, p.id desc
    limit least(greatest(coalesce(p_limit, 30), 1), 50)
  ) x;
  return v;
end;
$$;

-- 반응: 볼 수 있는 글이면 (공개 글 포함)
create or replace function public.toggle_reaction(p_post uuid, p_emoji text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if not can_see_post(p_post) then
    raise exception 'not_member';
  end if;
  delete from reactions where post_id = p_post and user_id = uid and emoji = p_emoji;
  if found then
    return false;
  end if;
  insert into reactions (post_id, user_id, emoji) values (p_post, uid, p_emoji) on conflict do nothing;
  return true;
end;
$$;

-- 관리자: 신고된 글·댓글 목록 (숨김 여부 · 신고 수 · 이유)
create or replace function public.admin_reports()
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  return (
    select coalesce(json_agg(x order by x.hidden desc, x.n desc, x.last_at desc), '[]'::json)
    from (
      select 'post' as type, p.id, p.id as post_id, p.body, p.hidden, p.visibility, p.user_id, coalesce(pr.display_name, '') as name,
             count(distinct r.reporter)::int as n, json_agg(distinct r.reason) as reasons, max(r.created_at) as last_at
      from reports r join posts p on p.id = r.post_id left join profiles pr on pr.id = p.user_id
      group by p.id, pr.display_name
      union all
      select 'comment', c.id, c.post_id, c.body, c.hidden, p.visibility, c.user_id, coalesce(pr.display_name, ''),
             count(distinct r.reporter)::int, json_agg(distinct r.reason), max(r.created_at)
      from reports r join comments c on c.id = r.comment_id join posts p on p.id = c.post_id left join profiles pr on pr.id = c.user_id
      group by c.id, p.visibility, pr.display_name
    ) x
  );
end;
$$;
revoke all on function public.admin_reports() from public, anon;
grant execute on function public.admin_reports() to authenticated;

-- 관리자: hide 숨기기 · dismiss 신고 지우고 되살리기 · delete 삭제
create or replace function public.admin_moderate(p_post uuid default null, p_comment uuid default null, p_action text default 'hide')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  if (p_post is null) = (p_comment is null) then
    raise exception 'bad_target';
  end if;
  if p_action = 'hide' then
    update posts set hidden = true where id = p_post;
    update comments set hidden = true where id = p_comment;
  elsif p_action = 'dismiss' then
    delete from reports where post_id = p_post or comment_id = p_comment;
    update posts set hidden = false where id = p_post;
    update comments set hidden = false where id = p_comment;
  elsif p_action = 'delete' then
    delete from posts where id = p_post;
    delete from comments where id = p_comment;
  else
    raise exception 'bad_action';
  end if;
end;
$$;
revoke all on function public.admin_moderate(uuid, uuid, text) from public, anon;
grant execute on function public.admin_moderate(uuid, uuid, text) to authenticated;

-- 내 데이터 삭제: 댓글 · 신고 · 차단 기록도 함께
create or replace function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g record;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from reports where reporter = auth.uid();
  delete from user_blocks where user_id = auth.uid() or blocked_id = auth.uid();
  delete from comments where user_id = auth.uid();
  delete from reactions where user_id = auth.uid();
  delete from posts where user_id = auth.uid();
  delete from group_members where user_id = auth.uid();
  for g in select id from groups where owner = auth.uid() loop
    perform group_owner_left(g.id, auth.uid());
  end loop;
  delete from point_events where user_id = auth.uid();
  delete from progress where user_id = auth.uid();
  delete from daily_activity where user_id = auth.uid();
  delete from profile_private where user_id = auth.uid();
  delete from profiles where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;
-- ───────── 일본어판·영어판 (한국인이 일본어·영어를 배우는 판) — 로그인 기록을 판마다 따로 ─────────
-- 같은 계정(카카오·Facebook)으로 한국어판·일본어판·영어판을 써도 학습 기록이 섞이지 않게
--   edition_progress   판마다 학습 기록 (사용자 · 판마다 한 줄)  — 본인만 읽기/쓰기
--   edition_activity   판마다 하루 학습 요약 (사용자 · 판 · 날짜마다 한 줄) — log_edition_activity() 로만 씀
-- 한국어판 표(progress · daily_activity)와 관리자 함수는 그대로 둠
-- 날짜는 한국 시간(Asia/Seoul) 기준

create table if not exists public.edition_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  app text not null check (app in ('ja', 'en')),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, app)
);
alter table public.edition_progress enable row level security;
drop policy if exists "read own edition progress" on public.edition_progress;
create policy "read own edition progress" on public.edition_progress for select using (auth.uid() = user_id);
drop policy if exists "insert own edition progress" on public.edition_progress;
create policy "insert own edition progress" on public.edition_progress for insert with check (auth.uid() = user_id);
drop policy if exists "update own edition progress" on public.edition_progress;
create policy "update own edition progress" on public.edition_progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.edition_progress to authenticated;

create table if not exists public.edition_activity (
  user_id uuid not null references auth.users (id) on delete cascade,
  app text not null check (app in ('ja', 'en')),
  day date not null,
  study_seconds int not null default 0 check (study_seconds >= 0),
  words_seen int not null default 0 check (words_seen >= 0),
  questions int not null default 0 check (questions >= 0),
  sessions int not null default 0 check (sessions >= 0),
  last_seen timestamptz not null default now(),
  primary key (user_id, app, day)
);
alter table public.edition_activity enable row level security;
drop policy if exists "read own edition activity" on public.edition_activity;
create policy "read own edition activity" on public.edition_activity for select using (auth.uid() = user_id);
grant select on public.edition_activity to authenticated;

create or replace function public.log_edition_activity(p_app text, p_day date, p_seconds int, p_words int, p_questions int, p_sessions int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if p_app is null or p_app not in ('ja', 'en') then
    raise exception 'bad_app';
  end if;
  if p_day is null or p_seconds is null or p_words is null or p_questions is null or p_sessions is null
     or p_seconds < 0 or p_words < 0 or p_questions < 0 or p_sessions < 0 then
    raise exception 'bad_value';
  end if;
  if p_day <> v_today and p_day <> v_today - 1 then
    raise exception 'bad_day';
  end if;
  insert into edition_activity as a (user_id, app, day, study_seconds, words_seen, questions, sessions, last_seen)
    values (uid, p_app, p_day, least(p_seconds, 3600), least(p_words, 2000), least(p_questions, 2000), least(p_sessions, 20), now())
  on conflict (user_id, app, day) do update set
    study_seconds = least(a.study_seconds + excluded.study_seconds, 86400),
    words_seen = least(a.words_seen + excluded.words_seen, 20000),
    questions = least(a.questions + excluded.questions, 20000),
    sessions = least(a.sessions + excluded.sessions, 1000),
    last_seen = now();
end;
$$;
revoke all on function public.log_edition_activity(text, date, int, int, int, int) from public, anon;
grant execute on function public.log_edition_activity(text, date, int, int, int, int) to authenticated;

-- 관리자: 일본어판·영어판 사용 현황 (판마다 가입자 · 오늘/7일/30일 활동 · 공부 시간 · 날짜별)
create or replace function public.admin_edition_overview(p_days int default 14)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  d int := least(greatest(coalesce(p_days, 14), 1), 90);
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  return coalesce((
    select jsonb_object_agg(x.app, x.info)
    from (
      select apps.app, jsonb_build_object(
        'users', (select count(*) from edition_progress where app = apps.app),
        'active_today', (select count(distinct user_id) from edition_activity where app = apps.app and day = v_today),
        'active_7d', (select count(distinct user_id) from edition_activity where app = apps.app and day > v_today - 7),
        'active_30d', (select count(distinct user_id) from edition_activity where app = apps.app and day > v_today - 30),
        'seconds_7d', (select coalesce(sum(study_seconds), 0) from edition_activity where app = apps.app and day > v_today - 7),
        'days', (
          select coalesce(jsonb_agg(jsonb_build_object('day', day, 'users', users, 'seconds', seconds) order by day), '[]'::jsonb)
          from (select day, count(*)::int as users, sum(study_seconds)::bigint as seconds from edition_activity where app = apps.app and day > v_today - d group by day) s
        )
      ) as info
      from (values ('ja'), ('en')) as apps(app)
    ) x
  ), '{}'::jsonb);
end;
$$;
revoke all on function public.admin_edition_overview(int) from public, anon;
grant execute on function public.admin_edition_overview(int) to authenticated;

-- 내 데이터 삭제: 일본어판·영어판 기록도 함께
create or replace function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g record;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from reports where reporter = auth.uid();
  delete from user_blocks where user_id = auth.uid() or blocked_id = auth.uid();
  delete from comments where user_id = auth.uid();
  delete from reactions where user_id = auth.uid();
  delete from posts where user_id = auth.uid();
  delete from group_members where user_id = auth.uid();
  for g in select id from groups where owner = auth.uid() loop
    perform group_owner_left(g.id, auth.uid());
  end loop;
  delete from point_events where user_id = auth.uid();
  delete from progress where user_id = auth.uid();
  delete from daily_activity where user_id = auth.uid();
  delete from edition_progress where user_id = auth.uid();
  delete from edition_activity where user_id = auth.uid();
  delete from profile_private where user_id = auth.uid();
  delete from profiles where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;
-- 수정 요청 · 제안 (단어의 발음·뜻·예문·그림이 틀렸을 때, 앱에 대한 의견)
-- · 누구나(로그인하지 않아도) 보낼 수 있음 — 표에 직접 쓰기는 막고 submit_feedback() 만 열어 둠
-- · 너무 많이 보내기 막기: 로그인한 사람 하루 30건, 로그인 안 한 사람 전체 1시간 200건
-- · 관리자만 보기 · 처리 표시: admin_feedback(), admin_feedback_set()
-- · 내 정보 삭제(delete_my_data)나 계정 삭제 때 내가 보낸 요청도 지움

create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete cascade,
  app text not null check (app in ('ko', 'ja', 'en')),
  kind text not null check (kind in ('word', 'app')),
  category text not null check (category in ('pron', 'meaning', 'example', 'picture', 'bug', 'idea', 'other')),
  target text check (char_length(target) <= 200),
  context text check (char_length(context) <= 300),
  message text not null check (char_length(message) between 1 and 1000),
  ui text check (char_length(ui) <= 8),
  status text not null default 'new' check (status in ('new', 'done', 'skip'))
);
create index if not exists feedback_created_idx on public.feedback (created_at desc);
create index if not exists feedback_user_idx on public.feedback (user_id, created_at desc);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

create or replace function public.submit_feedback(
  p_app text,
  p_kind text,
  p_category text,
  p_target text,
  p_context text,
  p_message text,
  p_ui text default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_msg text := left(btrim(coalesce(p_message, '')), 1000);
begin
  if char_length(v_msg) = 0 then
    raise exception 'empty_message';
  end if;
  if auth.uid() is not null then
    if (select count(*) from feedback where user_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then
      raise exception 'too_many';
    end if;
  elsif (select count(*) from feedback where user_id is null and created_at > now() - interval '1 hour') >= 200 then
    raise exception 'too_many';
  end if;
  insert into feedback (user_id, app, kind, category, target, context, message, ui)
  values (auth.uid(), p_app, p_kind, p_category, left(p_target, 200), left(p_context, 300), v_msg, left(p_ui, 8))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.submit_feedback(text, text, text, text, text, text, text) from public;
grant execute on function public.submit_feedback(text, text, text, text, text, text, text) to anon, authenticated;

-- 관리자: 처리 안 한 것 먼저, 최신 순 (반환 열이 20261124010000_feedback_workflow.sql 에서 늘어나서, 다시 실행해도 되게 먼저 지움)
drop function if exists public.admin_feedback(text, int);
create or replace function public.admin_feedback(p_status text default null, p_limit int default 100)
returns table (
  id bigint, created_at timestamptz, app text, kind text, category text, target text, context text,
  message text, ui text, status text, user_id uuid, display_name text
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
  return query
    select f.id, f.created_at, f.app, f.kind, f.category, f.target, f.context, f.message, f.ui, f.status, f.user_id, p.display_name
    from feedback f
    left join profiles p on p.id = f.user_id
    where p_status is null or f.status = p_status
    order by (f.status = 'new') desc, f.created_at desc
    limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;
revoke all on function public.admin_feedback(text, int) from public, anon;
grant execute on function public.admin_feedback(text, int) to authenticated;

create or replace function public.admin_feedback_set(p_id bigint, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  if p_status = 'delete' then
    delete from feedback where id = p_id;
  else
    update feedback set status = p_status where id = p_id;
  end if;
end;
$$;
revoke all on function public.admin_feedback_set(bigint, text) from public, anon;
grant execute on function public.admin_feedback_set(bigint, text) to authenticated;

-- 내 정보 삭제: 내가 보낸 수정 요청도 지움 (나머지는 20261122070000_editions.sql 과 같음)
create or replace function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g record;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from reports where reporter = auth.uid();
  delete from user_blocks where user_id = auth.uid() or blocked_id = auth.uid();
  delete from comments where user_id = auth.uid();
  delete from reactions where user_id = auth.uid();
  delete from posts where user_id = auth.uid();
  delete from group_members where user_id = auth.uid();
  for g in select id from groups where owner = auth.uid() loop
    perform group_owner_left(g.id, auth.uid());
  end loop;
  delete from point_events where user_id = auth.uid();
  delete from progress where user_id = auth.uid();
  delete from daily_activity where user_id = auth.uid();
  delete from edition_progress where user_id = auth.uid();
  delete from edition_activity where user_id = auth.uid();
  delete from feedback where user_id = auth.uid();
  delete from profile_private where user_id = auth.uid();
  delete from profiles where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;
-- 일본어판 · 영어판 랭킹 (판마다 따로, 한국 시간 기준)
-- · 점수는 award_edition_points() 로만 쌓임: 공부 점수 한 번에 최대 10점 · 하루 400점,
--   단원 시험 첫 통과 보너스 단원마다 한 번 최대 100점 · 하루 300점
-- · get_edition_leaderboard(): 누구나 봄 (공개 이름·사진만) · get_my_edition_rank(): 내 순위
-- · 표는 직접 읽기·쓰기 막음

create table if not exists public.edition_points (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  app text not null check (app in ('ja', 'en')),
  kind text not null check (kind in ('study', 'exam')),
  ref text check (char_length(ref) <= 80),
  points int not null check (points between 1 and 100),
  created_at timestamptz not null default now()
);
create index if not exists edition_points_app_time_idx on public.edition_points (app, created_at desc);
create index if not exists edition_points_user_idx on public.edition_points (user_id, app, kind, created_at desc);
alter table public.edition_points enable row level security;
revoke all on public.edition_points from anon, authenticated;

create or replace function public.edition_period_start(p_period text)
returns timestamptz
language sql
stable
as $$
  select case
    when p_period = 'today' then date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'
    when p_period = 'week' then date_trunc('week', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'
    else date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'
  end;
$$;

create or replace function public.award_edition_points(p_app text, p_kind text, p_ref text, p_points int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  day_start timestamptz := edition_period_start('today');
  today_total int;
  allowed int;
begin
  if uid is null or coalesce(p_points, 0) <= 0 then
    return 0;
  end if;
  if p_app is null or p_app not in ('ja', 'en') then
    raise exception 'bad_app';
  end if;
  if p_kind = 'study' then
    select coalesce(sum(points), 0) into today_total
      from edition_points where user_id = uid and app = p_app and kind = 'study' and created_at >= day_start;
    allowed := least(p_points, 10, greatest(0, 400 - today_total));
  elsif p_kind = 'exam' then
    if p_ref is null or p_ref !~ '^[A-Za-z0-9_.:-]{1,80}$' then return 0; end if;
    if exists (select 1 from edition_points where user_id = uid and app = p_app and kind = 'exam' and ref = p_ref) then return 0; end if;
    select coalesce(sum(points), 0) into today_total
      from edition_points where user_id = uid and app = p_app and kind = 'exam' and created_at >= day_start;
    allowed := least(p_points, 100, greatest(0, 300 - today_total));
  else
    return 0;
  end if;
  if allowed <= 0 then
    return 0;
  end if;
  insert into edition_points (user_id, app, kind, ref, points) values (uid, p_app, p_kind, p_ref, allowed);
  return allowed;
end;
$$;
revoke all on function public.award_edition_points(text, text, text, int) from public, anon;
grant execute on function public.award_edition_points(text, text, text, int) to authenticated;

create or replace function public.get_edition_leaderboard(p_app text, p_period text, p_limit int default 50)
returns table (rank bigint, user_id uuid, display_name text, avatar_url text, points bigint)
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
  )
  select rank() over (order by s.points desc) as rank, p.id, p.display_name, p.avatar_url, s.points
  from sums s
  join profiles p on p.id = s.user_id
  order by s.points desc, p.display_name
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke all on function public.get_edition_leaderboard(text, text, int) from public;
grant execute on function public.get_edition_leaderboard(text, text, int) to anon, authenticated;

create or replace function public.get_my_edition_rank(p_app text, p_period text)
returns table (rank bigint, points bigint, total bigint)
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
  ), ranked as (
    select s.user_id, s.points, rank() over (order by s.points desc) as rank, count(*) over () as total
    from sums s
    join profiles p on p.id = s.user_id
  )
  select rank, points, total from ranked where user_id = auth.uid();
$$;
revoke all on function public.get_my_edition_rank(text, text) from public, anon;
grant execute on function public.get_my_edition_rank(text, text) to authenticated;

-- 내 정보 삭제: 판 점수도 지움 (나머지는 20261122080000_feedback.sql 과 같음)
create or replace function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g record;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from reports where reporter = auth.uid();
  delete from user_blocks where user_id = auth.uid() or blocked_id = auth.uid();
  delete from comments where user_id = auth.uid();
  delete from reactions where user_id = auth.uid();
  delete from posts where user_id = auth.uid();
  delete from group_members where user_id = auth.uid();
  for g in select id from groups where owner = auth.uid() loop
    perform group_owner_left(g.id, auth.uid());
  end loop;
  delete from point_events where user_id = auth.uid();
  delete from edition_points where user_id = auth.uid();
  delete from progress where user_id = auth.uid();
  delete from daily_activity where user_id = auth.uid();
  delete from edition_progress where user_id = auth.uid();
  delete from edition_activity where user_id = auth.uid();
  delete from feedback where user_id = auth.uid();
  delete from profile_private where user_id = auth.uid();
  delete from profiles where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;
-- 가입하면 바로 프로필 (앱이 저장하기 전에 로그인이 끊겨도 관리자 화면·랭킹에 보이게)
-- · auth.users 에 새 계정이 생기면 profiles 한 줄을 자동으로 만듦: 이름은 일부 가림(김*나), 나라는 'ZZ'(아직 모름)
--   → 앱이 로그인 후 나라·사진을 채움 (한국어판은 'ZZ' 면 내가 고른 나라로)
-- · 이미 가입했는데 프로필이 없는 계정도 지금 채움
-- · 랭킹: 점수가 0인 사람도 그 앱을 쓰는 가입자면 아래쪽에 보임 (친구가 가입만 해도 목록에 나옴)

create or replace function public.mask_name(p text)
returns text
language sql
immutable
as $$
  select coalesce(string_agg(
    case
      when char_length(w) <= 1 then w
      when char_length(w) = 2 then left(w, 1) || '*'
      else left(w, 1) || repeat('*', char_length(w) - 2) || right(w, 1)
    end, ' ' order by i), '')
  from regexp_split_to_table(btrim(coalesce(p, '')), '\s+') with ordinality as t(w, i)
  where w <> '';
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into profiles (id, display_name, country)
  values (
    new.id,
    left(mask_name(coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      nullif(new.raw_user_meta_data->>'nickname', ''),
      nullif(new.raw_user_meta_data->>'preferred_username', ''),
      'User'
    )), 60),
    'ZZ'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 이미 가입한 계정 중 프로필이 없는 사람
insert into public.profiles (id, display_name, country)
select u.id,
       left(public.mask_name(coalesce(
         nullif(u.raw_user_meta_data->>'full_name', ''),
         nullif(u.raw_user_meta_data->>'name', ''),
         nullif(u.raw_user_meta_data->>'nickname', ''),
         nullif(u.raw_user_meta_data->>'preferred_username', ''),
         'User'
       )), 60),
       'ZZ'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- ───────── 한국어판 랭킹: 한국어판을 쓰는 가입자(학습 기록·점수·하루 기록 중 하나라도 있음)는 0점이어도 보임 ─────────
create or replace function public.get_leaderboard(p_period text, p_country text default null, p_limit int default 50)
returns table (rank bigint, user_id uuid, display_name text, avatar_url text, country text, points bigint)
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
    where s.user_id is not null
       or exists (select 1 from progress g where g.user_id = p.id)
       or exists (select 1 from point_events e where e.user_id = p.id)
       or exists (select 1 from daily_activity d where d.user_id = p.id)
  )
  select rank() over (order by m.points desc) as rank, m.id, m.display_name, m.avatar_url, m.country, m.points
  from members m
  where p_country is null or m.country = p_country
  order by m.points desc, m.display_name
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

create or replace function public.get_my_rank(p_period text, p_country text default null)
returns table (rank bigint, points bigint, total bigint)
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
    select p.id, p.country, coalesce(s.points, 0)::bigint as points
    from profiles p
    left join sums s on s.user_id = p.id
    where s.user_id is not null
       or exists (select 1 from progress g where g.user_id = p.id)
       or exists (select 1 from point_events e where e.user_id = p.id)
       or exists (select 1 from daily_activity d where d.user_id = p.id)
  ), ranked as (
    select m.id, m.points, rank() over (order by m.points desc) as rank, count(*) over () as total
    from members m
    where p_country is null or m.country = p_country
  )
  select rank, points, total from ranked where id = auth.uid();
$$;

-- ───────── 일본어·영어판 랭킹: 그 판을 쓰는 가입자(판 학습 기록·하루 기록·점수)는 0점이어도 보임 ─────────
create or replace function public.get_edition_leaderboard(p_app text, p_period text, p_limit int default 50)
returns table (rank bigint, user_id uuid, display_name text, avatar_url text, points bigint)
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
  )
  select rank() over (order by m.points desc) as rank, m.id, m.display_name, m.avatar_url, m.points
  from members m
  order by m.points desc, m.display_name
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

create or replace function public.get_my_edition_rank(p_app text, p_period text)
returns table (rank bigint, points bigint, total bigint)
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
    select p.id, coalesce(s.points, 0)::bigint as points
    from profiles p
    left join sums s on s.user_id = p.id
    where s.user_id is not null
       or exists (select 1 from edition_progress g where g.user_id = p.id and g.app = p_app)
       or exists (select 1 from edition_activity a where a.user_id = p.id and a.app = p_app)
       or exists (select 1 from edition_points e where e.user_id = p.id and e.app = p_app)
  ), ranked as (
    select m.id, m.points, rank() over (order by m.points desc) as rank, count(*) over () as total
    from members m
  )
  select rank, points, total from ranked where id = auth.uid();
$$;
-- 라오스어판 (한국인이 라오스어를 배우는 판, app = 'lo') 추가
-- 판 학습 기록 · 하루 기록 · 랭킹 점수 · 수정 요청에서 'lo' 를 받음

alter table public.edition_progress drop constraint if exists edition_progress_app_check;
alter table public.edition_progress add constraint edition_progress_app_check check (app in ('ja', 'en', 'lo'));
alter table public.edition_activity drop constraint if exists edition_activity_app_check;
alter table public.edition_activity add constraint edition_activity_app_check check (app in ('ja', 'en', 'lo'));
alter table public.edition_points drop constraint if exists edition_points_app_check;
alter table public.edition_points add constraint edition_points_app_check check (app in ('ja', 'en', 'lo'));
alter table public.feedback drop constraint if exists feedback_app_check;
alter table public.feedback add constraint feedback_app_check check (app in ('ko', 'ja', 'en', 'lo'));

create or replace function public.log_edition_activity(p_app text, p_day date, p_seconds int, p_words int, p_questions int, p_sessions int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if uid is null then
    raise exception 'not_logged_in';
  end if;
  if p_app is null or p_app not in ('ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  if p_day is null or p_seconds is null or p_words is null or p_questions is null or p_sessions is null
     or p_seconds < 0 or p_words < 0 or p_questions < 0 or p_sessions < 0 then
    raise exception 'bad_value';
  end if;
  if p_day <> v_today and p_day <> v_today - 1 then
    raise exception 'bad_day';
  end if;
  insert into edition_activity as a (user_id, app, day, study_seconds, words_seen, questions, sessions, last_seen)
    values (uid, p_app, p_day, least(p_seconds, 3600), least(p_words, 2000), least(p_questions, 2000), least(p_sessions, 20), now())
  on conflict (user_id, app, day) do update set
    study_seconds = least(a.study_seconds + excluded.study_seconds, 86400),
    words_seen = least(a.words_seen + excluded.words_seen, 20000),
    questions = least(a.questions + excluded.questions, 20000),
    sessions = least(a.sessions + excluded.sessions, 1000),
    last_seen = now();
end;
$$;
revoke all on function public.log_edition_activity(text, date, int, int, int, int) from public, anon;
grant execute on function public.log_edition_activity(text, date, int, int, int, int) to authenticated;

create or replace function public.admin_edition_overview(p_days int default 14)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  d int := least(greatest(coalesce(p_days, 14), 1), 90);
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  return coalesce((
    select jsonb_object_agg(x.app, x.info)
    from (
      select apps.app, jsonb_build_object(
        'users', (select count(*) from edition_progress where app = apps.app),
        'active_today', (select count(distinct user_id) from edition_activity where app = apps.app and day = v_today),
        'active_7d', (select count(distinct user_id) from edition_activity where app = apps.app and day > v_today - 7),
        'active_30d', (select count(distinct user_id) from edition_activity where app = apps.app and day > v_today - 30),
        'seconds_7d', (select coalesce(sum(study_seconds), 0) from edition_activity where app = apps.app and day > v_today - 7),
        'days', (
          select coalesce(jsonb_agg(jsonb_build_object('day', day, 'users', users, 'seconds', seconds) order by day), '[]'::jsonb)
          from (select day, count(*)::int as users, sum(study_seconds)::bigint as seconds from edition_activity where app = apps.app and day > v_today - d group by day) s
        )
      ) as info
      from (values ('ja'), ('en'), ('lo')) as apps(app)
    ) x
  ), '{}'::jsonb);
end;
$$;
revoke all on function public.admin_edition_overview(int) from public, anon;
grant execute on function public.admin_edition_overview(int) to authenticated;

create or replace function public.award_edition_points(p_app text, p_kind text, p_ref text, p_points int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  day_start timestamptz := edition_period_start('today');
  today_total int;
  allowed int;
begin
  if uid is null or coalesce(p_points, 0) <= 0 then
    return 0;
  end if;
  if p_app is null or p_app not in ('ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  if p_kind = 'study' then
    select coalesce(sum(points), 0) into today_total
      from edition_points where user_id = uid and app = p_app and kind = 'study' and created_at >= day_start;
    allowed := least(p_points, 10, greatest(0, 400 - today_total));
  elsif p_kind = 'exam' then
    if p_ref is null or p_ref !~ '^[A-Za-z0-9_.:-]{1,80}$' then return 0; end if;
    if exists (select 1 from edition_points where user_id = uid and app = p_app and kind = 'exam' and ref = p_ref) then return 0; end if;
    select coalesce(sum(points), 0) into today_total
      from edition_points where user_id = uid and app = p_app and kind = 'exam' and created_at >= day_start;
    allowed := least(p_points, 100, greatest(0, 300 - today_total));
  else
    return 0;
  end if;
  if allowed <= 0 then
    return 0;
  end if;
  insert into edition_points (user_id, app, kind, ref, points) values (uid, p_app, p_kind, p_ref, allowed);
  return allowed;
end;
$$;
revoke all on function public.award_edition_points(text, text, text, int) from public, anon;
grant execute on function public.award_edition_points(text, text, text, int) to authenticated;
-- 로그인하지 않은 사람의 공부 기록 (관리자 통계용)
-- · 기기마다 앱이 만든 임의 번호(device_id)로 하루 합계만: 공부 시간 · 본 단어 · 푼 문제 · 앱 연 횟수 (+ 한국어판은 고른 나라·언어)
-- · 이름·연락처·IP 는 저장하지 않음. 그 기기에서 로그인하면 그 뒤 기록에 user_id 가 붙어 가입 전환을 볼 수 있음
-- · 누구나 log_device_activity() 로만 쓰고(값마다 상한), 표는 직접 읽기·쓰기 막음. 관리자만 admin_device_overview()

create table if not exists public.device_activity (
  device_id uuid not null,
  app text not null check (app in ('ko', 'ja', 'en', 'lo')),
  day date not null,
  user_id uuid references auth.users (id) on delete set null,
  country text check (country ~ '^[A-Z]{2}$'),
  native text check (char_length(native) <= 8),
  study_seconds int not null default 0,
  words_seen int not null default 0,
  questions int not null default 0,
  sessions int not null default 0,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (device_id, app, day)
);
create index if not exists device_activity_app_day_idx on public.device_activity (app, day);
create index if not exists device_activity_user_idx on public.device_activity (user_id);
alter table public.device_activity enable row level security;
revoke all on public.device_activity from anon, authenticated;

create or replace function public.log_device_activity(
  p_device uuid,
  p_app text,
  p_day date,
  p_seconds int,
  p_words int,
  p_questions int,
  p_sessions int,
  p_country text default null,
  p_native text default null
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
  insert into device_activity as a (device_id, app, day, user_id, country, native, study_seconds, words_seen, questions, sessions)
    values (p_device, p_app, p_day, auth.uid(), v_country, left(p_native, 8),
            least(p_seconds, 3600), least(p_words, 2000), least(p_questions, 2000), least(p_sessions, 20))
  on conflict (device_id, app, day) do update set
    user_id = coalesce(auth.uid(), a.user_id),
    country = coalesce(excluded.country, a.country),
    native = coalesce(excluded.native, a.native),
    study_seconds = least(a.study_seconds + excluded.study_seconds, 86400),
    words_seen = least(a.words_seen + excluded.words_seen, 20000),
    questions = least(a.questions + excluded.questions, 20000),
    sessions = least(a.sessions + excluded.sessions, 1000),
    last_seen = now();
end;
$$;
revoke all on function public.log_device_activity(uuid, text, date, int, int, int, int, text, text) from public;
grant execute on function public.log_device_activity(uuid, text, date, int, int, int, int, text, text) to anon, authenticated;

-- 관리자: 앱마다 기기 수 · 그중 로그인한 적 없는 기기 · 공부 시간 · 날짜별 · 나라별(한국어판)
create or replace function public.admin_device_overview(p_days int default 14)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'UTC')::date;
  d int := least(greatest(coalesce(p_days, 14), 1), 90);
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  return coalesce((
    with dev as (
      -- 기기별: 한 번이라도 로그인한 기록이 있으면 '로그인함'
      select device_id, bool_or(user_id is not null) as linked from device_activity group by device_id
    ), rows as (
      select a.*, coalesce(v.linked, false) as linked from device_activity a join dev v using (device_id)
    )
    select jsonb_object_agg(x.app, x.info)
    from (
      select apps.app, jsonb_build_object(
        'devices_today', (select count(distinct device_id) from rows where app = apps.app and day >= v_today - 1),
        'anon_today', (select count(distinct device_id) from rows where app = apps.app and day >= v_today - 1 and not linked),
        'devices_7d', (select count(distinct device_id) from rows where app = apps.app and day > v_today - 7),
        'anon_7d', (select count(distinct device_id) from rows where app = apps.app and day > v_today - 7 and not linked),
        'devices_30d', (select count(distinct device_id) from rows where app = apps.app and day > v_today - 30),
        'anon_30d', (select count(distinct device_id) from rows where app = apps.app and day > v_today - 30 and not linked),
        'anon_seconds_7d', (select coalesce(sum(study_seconds), 0) from rows where app = apps.app and day > v_today - 7 and not linked),
        'anon_words_7d', (select coalesce(sum(words_seen), 0) from rows where app = apps.app and day > v_today - 7 and not linked),
        'converted', (select count(distinct device_id) from rows where app = apps.app and linked),
        'countries_7d', (
          select coalesce(jsonb_object_agg(country, n), '{}'::jsonb)
          from (select country, count(distinct device_id) as n from rows where app = apps.app and day > v_today - 7 and country is not null group by country) c
        ),
        'days', (
          select coalesce(jsonb_agg(jsonb_build_object('day', day, 'devices', n, 'anon', na) order by day), '[]'::jsonb)
          from (
            select day, count(distinct device_id)::int as n, count(distinct device_id) filter (where not linked)::int as na
            from rows where app = apps.app and day > v_today - d group by day
          ) s
        )
      ) as info
      from (values ('ko'), ('ja'), ('en'), ('lo')) as apps(app)
    ) x
  ), '{}'::jsonb);
end;
$$;
revoke all on function public.admin_device_overview(int) from public, anon;
grant execute on function public.admin_device_overview(int) to authenticated;

-- 내 정보 삭제: 내 계정에 이어진 기기 기록도 지움 (나머지는 20261122090000_edition_ranking.sql 과 같음)
create or replace function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g record;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from reports where reporter = auth.uid();
  delete from user_blocks where user_id = auth.uid() or blocked_id = auth.uid();
  delete from comments where user_id = auth.uid();
  delete from reactions where user_id = auth.uid();
  delete from posts where user_id = auth.uid();
  delete from group_members where user_id = auth.uid();
  for g in select id from groups where owner = auth.uid() loop
    perform group_owner_left(g.id, auth.uid());
  end loop;
  delete from point_events where user_id = auth.uid();
  delete from edition_points where user_id = auth.uid();
  delete from progress where user_id = auth.uid();
  delete from daily_activity where user_id = auth.uid();
  delete from edition_progress where user_id = auth.uid();
  delete from edition_activity where user_id = auth.uid();
  delete from device_activity where user_id = auth.uid();
  delete from feedback where user_id = auth.uid();
  delete from profile_private where user_id = auth.uid();
  delete from profiles where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;
-- 관리자 사용자 목록: 원래 로그인 이름(카카오 닉네임 · Facebook 이름) · 로그인 방법 · 이메일 · 쓰는 앱 · 마지막 로그인
-- · 공개 이름(profiles.display_name)은 테스트 기간에 가려서 저장되므로(김*나) 관리자 화면에서는 auth.users 의 원래 이름을 같이 보여 줌
-- · 검색도 원래 이름 · 이메일로 됨
-- · 활동·점수는 한국어판(daily_activity · point_events)과 일본어·영어·라오스어판(edition_activity · edition_points)을 합침
-- 반환 칸이 바뀌어서 지우고 다시 만듦

drop function if exists public.admin_users(text, text, int, int);

create function public.admin_users(p_search text default null, p_order text default 'recent', p_limit int default 50, p_offset int default 0)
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
  return query
  with act as (
    select da.user_id, da.day, da.last_seen, da.study_seconds, da.words_seen, da.questions from daily_activity da
    union all
    select ea.user_id, ea.day, ea.last_seen, ea.study_seconds, ea.words_seen, ea.questions from edition_activity ea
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
    union all
    select x.user_id, x.points, x.created_at from edition_points x
  ),
  pe as (
    select pts.user_id, sum(pts.points)::bigint as pts, coalesce(sum(pts.points) filter (where pts.created_at > now() - interval '7 days'), 0)::bigint as pts7
    from pts group by pts.user_id
  ),
  used as (
    select g.user_id, 'ko'::text as app from progress g
    union select da.user_id, 'ko' from daily_activity da
    union select ep.user_id, ep.app from edition_progress ep
    union select ea.user_id, ea.app from edition_activity ea
  ),
  apps as (
    select used.user_id, string_agg(used.app, ',' order by array_position(array['ko', 'ja', 'en', 'lo'], used.app)) as apps
    from used group by used.user_id
  ),
  rows as (
    select p.id, p.display_name, p.avatar_url, p.country, coalesce(u.created_at, p.created_at) as created_at, a.last_seen,
           coalesce(a.days, 0) as days, coalesce(a.secs, 0)::bigint as secs, coalesce(a.words, 0)::bigint as words, coalesce(a.qs, 0)::bigint as qs,
           coalesce(pe.pts, 0)::bigint as pts, coalesce(pe.pts7, 0)::bigint as pts7,
           coalesce(g.data->>'course', 'basic') as course,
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
    left join progress g on g.user_id = p.id
    left join profile_private pp on pp.user_id = p.id
    left join apps ap on ap.user_id = p.id
    where p_search is null or p_search = ''
       or p.display_name ilike '%' || p_search || '%'
       or u.raw_user_meta_data::text ilike '%' || p_search || '%'
       or u.email ilike '%' || p_search || '%'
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
revoke all on function public.admin_users(text, text, int, int) from public, anon;
grant execute on function public.admin_users(text, text, int, int) to authenticated;
-- 로그인 시도 기록 (관리자 화면 🔑) — 친구가 '가입했다'는데 계정이 없을 때 어디서 막혔는지 보려고
-- · 앱이 남김: 로그인 버튼(start) · 성공(success) · 오류로 돌아옴(error) · 중간에 그만둠(abandoned)
--   + 기기 번호(device_activity 와 같은 임의 번호) · 앱 · 로그인 방법 · 오류 문구 · 브라우저 종류(예: 'android · 카카오톡 앱 안')
-- · 누구나 log_login_attempt() 로만 씀 (기기마다 한 시간 30번까지), 표는 직접 읽기·쓰기 막음
-- · 관리자: admin_login_overview() — 앱·방법별 합계 + 서버의 가입 수 · 끝나지 않은 OAuth(auth.flow_state) + 최근 기록

create table if not exists public.login_attempts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  device_id uuid,
  app text not null check (app in ('ko', 'ja', 'en', 'lo')),
  provider text not null check (provider in ('kakao', 'facebook', 'email', 'unknown')),
  stage text not null check (stage in ('start', 'success', 'error', 'abandoned')),
  error text check (char_length(error) <= 300),
  browser text check (char_length(browser) <= 40),
  user_id uuid references auth.users (id) on delete set null
);
create index if not exists login_attempts_time_idx on public.login_attempts (created_at desc);
create index if not exists login_attempts_device_idx on public.login_attempts (device_id, created_at desc);
alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from anon, authenticated;

create or replace function public.log_login_attempt(
  p_device uuid,
  p_app text,
  p_provider text,
  p_stage text,
  p_error text default null,
  p_browser text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_app is null or p_app not in ('ko', 'ja', 'en', 'lo')
     or p_stage is null or p_stage not in ('start', 'success', 'error', 'abandoned') then
    raise exception 'bad_value';
  end if;
  -- 너무 많이 보내면 조용히 무시 (기기마다 한 시간 30번 · 전체 1분 300번)
  if p_device is not null and (select count(*) from login_attempts where device_id = p_device and created_at > now() - interval '1 hour') >= 30 then
    return;
  end if;
  if (select count(*) from login_attempts where created_at > now() - interval '1 minute') >= 300 then
    return;
  end if;
  insert into login_attempts (device_id, app, provider, stage, error, browser, user_id)
  values (p_device, p_app, case when p_provider in ('kakao', 'facebook', 'email') then p_provider else 'unknown' end, p_stage,
          left(p_error, 300), left(p_browser, 40), auth.uid());
end;
$$;
revoke all on function public.log_login_attempt(uuid, text, text, text, text, text) from public;
grant execute on function public.log_login_attempt(uuid, text, text, text, text, text) to anon, authenticated;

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
  -- 실제로 생긴 계정 (서버) — 로그인 방법별
  select coalesce(jsonb_agg(s), '[]'::jsonb) into v_signups from (
    select coalesce(u.raw_app_meta_data->>'provider', 'unknown') as provider, count(*)::int as n
    from auth.users u where u.created_at >= since group by 1 order by 2 desc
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
-- 관리자 회원 상세(admin_user_detail): 한국어판 기록만 보던 것을 일본어·영어·라오스어판까지 함께
-- - 최근 60일 공부 시간: daily_activity + edition_activity 를 날짜별로 합침 (그날 쓴 앱 apps)
-- - 최근 포인트 기록: point_events + edition_points (어느 앱인지 app)
-- - 공부한 날 · 연속 학습일: progress + edition_progress 의 studyDays / streak
-- 목록(admin_users)은 이미 모든 앱을 합쳐서 보여 주고 있어, 목록의 '공부 시간'과 상세 그래프가 어긋났음
create or replace function public.admin_user_detail(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Vientiane')::date;
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  return jsonb_build_object(
    'activity', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', x.day, 'seconds', x.seconds, 'words', x.words, 'questions', x.questions, 'sessions', x.sessions,
        'country', x.country, 'city', x.city, 'apps', to_jsonb(x.apps)) order by x.day), '[]'::jsonb)
      from (
        select a.day,
               sum(a.study_seconds)::int as seconds,
               sum(a.words_seen)::int as words,
               sum(a.questions)::int as questions,
               sum(a.sessions)::int as sessions,
               max(a.geo_country) as country,
               max(a.geo_city) as city,
               array_agg(distinct a.app) filter (where a.study_seconds > 0 or a.words_seen > 0 or a.questions > 0) as apps
        from (
          select da.day, 'ko'::text as app, da.study_seconds, da.words_seen, da.questions, da.sessions, da.geo_country, da.geo_city
          from daily_activity da where da.user_id = p_user and da.day > v_today - 60
          union all
          select ea.day, ea.app, ea.study_seconds, ea.words_seen, ea.questions, ea.sessions, null::text, null::text
          from edition_activity ea where ea.user_id = p_user and ea.day > v_today - 60
        ) a
        group by a.day
      ) x
    ),
    'points', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
      from (
        select u.kind, u.ref, u.points, u.created_at, u.app
        from (
          select pe.kind, pe.ref, pe.points, pe.created_at, 'ko'::text as app from point_events pe where pe.user_id = p_user
          union all
          select ep.kind, ep.ref, ep.points, ep.created_at, ep.app from edition_points ep where ep.user_id = p_user
        ) u
        order by u.created_at desc
        limit 50
      ) x
    ),
    'groups', (select count(*) from group_members where user_id = p_user),
    'study_days', (
      select count(distinct s.d)::int
      from (
        select jsonb_array_elements_text(p.data->'studyDays') as d
        from (
          select data from progress where user_id = p_user
          union all
          select data from edition_progress where user_id = p_user
        ) p
        where jsonb_typeof(p.data->'studyDays') = 'array'
      ) s
    ),
    'streak', (
      select max((p.data->>'streak')::int)
      from (
        select data from progress where user_id = p_user
        union all
        select data from edition_progress where user_id = p_user
      ) p
      where jsonb_typeof(p.data->'streak') = 'number'
    )
  );
end;
$$;
revoke all on function public.admin_user_detail(uuid) from public, anon;
grant execute on function public.admin_user_detail(uuid) to authenticated;
-- 수정 요청 처리 흐름: 새 요청(new) → 관리자가 지시를 붙여 'Claude 에게 맡김'(todo) → 고침(done) / 넘김(skip)
-- - admin_note: 관리자가 Claude 에게 남기는 지시 (예: "뜻을 '치아'로")
-- - resolved_note: 처리 결과 (Claude 가 무엇을 고쳤는지 / 왜 넘겼는지)
-- 처리 방법은 저장소 docs/FEEDBACK.md
alter table public.feedback add column if not exists admin_note text check (char_length(admin_note) <= 1000);
alter table public.feedback add column if not exists resolved_note text check (char_length(resolved_note) <= 1000);
alter table public.feedback add column if not exists updated_at timestamptz;
alter table public.feedback drop constraint if exists feedback_status_check;
alter table public.feedback add constraint feedback_status_check check (status in ('new', 'todo', 'done', 'skip'));

-- 목록: p_status = 'new' | 'todo' | 'closed'(done+skip) | 'done' | 'skip' | null(전체). 새 요청 → 맡김 → 나머지, 최신 순
drop function if exists public.admin_feedback(text, int);
create or replace function public.admin_feedback(p_status text default null, p_limit int default 200)
returns table (
  id bigint, created_at timestamptz, app text, kind text, category text, target text, context text,
  message text, ui text, status text, user_id uuid, display_name text,
  admin_note text, resolved_note text, updated_at timestamptz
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
  return query
    select f.id, f.created_at, f.app, f.kind, f.category, f.target, f.context, f.message, f.ui, f.status, f.user_id, p.display_name,
           f.admin_note, f.resolved_note, f.updated_at
    from feedback f
    left join profiles p on p.id = f.user_id
    where p_status is null or f.status = p_status or (p_status = 'closed' and f.status in ('done', 'skip'))
    order by case f.status when 'new' then 0 when 'todo' then 1 else 2 end, coalesce(f.updated_at, f.created_at) desc
    limit least(greatest(coalesce(p_limit, 200), 1), 500);
end;
$$;
revoke all on function public.admin_feedback(text, int) from public, anon;
grant execute on function public.admin_feedback(text, int) to authenticated;

-- 상태별 개수 (관리자 화면 맨 위 📮 요약)
create or replace function public.admin_feedback_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  return (
    select jsonb_build_object(
      'new', count(*) filter (where status = 'new'),
      'todo', count(*) filter (where status = 'todo'),
      'done', count(*) filter (where status = 'done'),
      'skip', count(*) filter (where status = 'skip')
    ) from feedback
  );
end;
$$;
revoke all on function public.admin_feedback_counts() from public, anon;
grant execute on function public.admin_feedback_counts() to authenticated;

-- 상태 바꾸기 + 메모: todo 면 지시(admin_note), done/skip 이면 처리 결과(resolved_note)
drop function if exists public.admin_feedback_set(bigint, text);
create or replace function public.admin_feedback_set(p_id bigint, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  if p_status = 'delete' then
    delete from feedback where id = p_id;
    return;
  end if;
  if p_status not in ('new', 'todo', 'done', 'skip') then
    raise exception 'bad_status';
  end if;
  update feedback set
    status = p_status,
    admin_note = case when p_status = 'todo' and v_note is not null then v_note else admin_note end,
    resolved_note = case when p_status in ('done', 'skip') then coalesce(v_note, resolved_note) else null end,
    updated_at = now()
  where id = p_id;
end;
$$;
revoke all on function public.admin_feedback_set(bigint, text, text) from public, anon;
grant execute on function public.admin_feedback_set(bigint, text, text) to authenticated;
-- 관리자 첫 화면(admin_overview): 한국어판(daily_activity)만 세던 것을 일본어·영어·라오스어판(edition_activity)까지 합침
-- - '공부한 사람'은 실제로 공부한 기록(공부 시간 · 본 단어 · 푼 문제 중 하나라도)이 있는 사람만
--   (로그인하면 하루 한 번 접속 위치만 남기는 0분짜리 줄이 생겨서, 공부 시간은 0분인데 사람 수만 잡히던 문제)
-- - 포인트도 point_events + edition_points
-- - 공부 중인 코스: 한국어판 progress + 판 edition_progress ('ja:…' 처럼 앱 이름을 붙임)
create or replace function public.admin_overview(p_days int default 30)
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
  with days as (
    select (v_today - g)::date as day from generate_series(0, d - 1) g
  ),
  signups as (
    select (created_at at time zone 'Asia/Vientiane')::date as day, count(*)::int as n from profiles group by 1
  ),
  -- 모든 앱의 하루 기록 (실제로 공부한 줄만)
  study as (
    select user_id, day, study_seconds, 'ko'::text as app from daily_activity
    where day > v_today - greatest(d, 30) and (study_seconds > 0 or words_seen > 0 or questions > 0)
    union all
    select user_id, day, study_seconds, app from edition_activity
    where day > v_today - greatest(d, 30) and (study_seconds > 0 or words_seen > 0 or questions > 0)
  ),
  act as (
    select day, count(distinct user_id)::int as users, sum(study_seconds)::bigint as seconds from study where day > v_today - d group by day
  )
  select jsonb_build_object(
    'today', v_today,
    'users', (select count(*) from profiles),
    'new_today', coalesce((select n from signups where day = v_today), 0),
    'new_7d', (select count(*) from profiles where (created_at at time zone 'Asia/Vientiane')::date > v_today - 7),
    'new_30d', (select count(*) from profiles where (created_at at time zone 'Asia/Vientiane')::date > v_today - 30),
    'active_today', (select count(distinct user_id) from study where day = v_today),
    'active_7d', (select count(distinct user_id) from study where day > v_today - 7),
    'active_30d', (select count(distinct user_id) from study where day > v_today - 30),
    'seconds_7d', (select coalesce(sum(study_seconds), 0) from study where day > v_today - 7),
    'points_7d', (
      (select coalesce(sum(points), 0) from point_events where created_at > now() - interval '7 days')
      + (select coalesce(sum(points), 0) from edition_points where created_at > now() - interval '7 days')
    ),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object('day', days.day, 'signups', coalesce(s.n, 0), 'active', coalesce(a.users, 0), 'seconds', coalesce(a.seconds, 0)) order by days.day), '[]'::jsonb)
      from days left join signups s on s.day = days.day left join act a on a.day = days.day
    ),
    'countries', (select coalesce(jsonb_object_agg(country, n), '{}'::jsonb) from (select country, count(*) as n from profiles group by country) x),
    'natives', (select coalesce(jsonb_object_agg(native, n), '{}'::jsonb) from (select coalesce(native, '?') as native, count(*) as n from profile_private group by 1) x),
    'courses', (
      select coalesce(jsonb_object_agg(course, n), '{}'::jsonb)
      from (
        select course, count(*) as n
        from (
          select coalesce(data->>'course', 'basic') as course from progress
          union all
          select app || ':' || coalesce(data->>'course', 'topik') from edition_progress
        ) c
        group by course
      ) x
    )
  ) into r;
  return r;
end;
$$;
revoke all on function public.admin_overview(int) from public, anon;
grant execute on function public.admin_overview(int) to authenticated;
-- 관리자 첫 화면(admin_overview): 로그인한 계정의 공부(모든 앱) + 로그인하지 않은 기기의 공부를 함께
-- - 그날 로그인하지 않은 기기 줄(device_activity.user_id 가 비어 있음)만 더함 → 로그인한 날의 기기 줄은 계정 기록과 같아서 두 번 세지 않음
-- - series 에 anon_active(공부한 기기 수) · anon_seconds, 합계에 anon_today · anon_7d · anon_seconds_7d
create or replace function public.admin_overview(p_days int default 30)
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
  with days as (
    select (v_today - g)::date as day from generate_series(0, d - 1) g
  ),
  signups as (
    select (created_at at time zone 'Asia/Vientiane')::date as day, count(*)::int as n from profiles group by 1
  ),
  -- 로그인한 계정: 모든 앱의 하루 기록 (실제로 공부한 줄만)
  study as (
    select user_id, day, study_seconds from daily_activity
    where day > v_today - greatest(d, 30) and (study_seconds > 0 or words_seen > 0 or questions > 0)
    union all
    select user_id, day, study_seconds from edition_activity
    where day > v_today - greatest(d, 30) and (study_seconds > 0 or words_seen > 0 or questions > 0)
  ),
  -- 로그인하지 않은 기기: 그날 계정 없이 공부한 줄
  anon as (
    select device_id, day, study_seconds from device_activity
    where user_id is null and day > v_today - greatest(d, 30) and (study_seconds > 0 or words_seen > 0 or questions > 0)
  ),
  act as (
    select day, count(distinct user_id)::int as users, sum(study_seconds)::bigint as seconds from study where day > v_today - d group by day
  ),
  anon_act as (
    select day, count(distinct device_id)::int as devices, sum(study_seconds)::bigint as seconds from anon where day > v_today - d group by day
  )
  select jsonb_build_object(
    'today', v_today,
    'users', (select count(*) from profiles),
    'new_today', coalesce((select n from signups where day = v_today), 0),
    'new_7d', (select count(*) from profiles where (created_at at time zone 'Asia/Vientiane')::date > v_today - 7),
    'new_30d', (select count(*) from profiles where (created_at at time zone 'Asia/Vientiane')::date > v_today - 30),
    'active_today', (select count(distinct user_id) from study where day = v_today),
    'active_7d', (select count(distinct user_id) from study where day > v_today - 7),
    'active_30d', (select count(distinct user_id) from study where day > v_today - 30),
    'seconds_7d', (select coalesce(sum(study_seconds), 0) from study where day > v_today - 7),
    'anon_today', (select count(distinct device_id) from anon where day = v_today),
    'anon_7d', (select count(distinct device_id) from anon where day > v_today - 7),
    'anon_seconds_7d', (select coalesce(sum(study_seconds), 0) from anon where day > v_today - 7),
    'points_7d', (
      (select coalesce(sum(points), 0) from point_events where created_at > now() - interval '7 days')
      + (select coalesce(sum(points), 0) from edition_points where created_at > now() - interval '7 days')
    ),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', days.day, 'signups', coalesce(s.n, 0),
        'active', coalesce(a.users, 0), 'seconds', coalesce(a.seconds, 0),
        'anon_active', coalesce(x.devices, 0), 'anon_seconds', coalesce(x.seconds, 0)) order by days.day), '[]'::jsonb)
      from days left join signups s on s.day = days.day left join act a on a.day = days.day left join anon_act x on x.day = days.day
    ),
    'countries', (select coalesce(jsonb_object_agg(country, n), '{}'::jsonb) from (select country, count(*) as n from profiles group by country) x),
    'natives', (select coalesce(jsonb_object_agg(native, n), '{}'::jsonb) from (select coalesce(native, '?') as native, count(*) as n from profile_private group by 1) x),
    'courses', (
      select coalesce(jsonb_object_agg(course, n), '{}'::jsonb)
      from (
        select course, count(*) as n
        from (
          select coalesce(data->>'course', 'basic') as course from progress
          union all
          select app || ':' || coalesce(data->>'course', 'topik') from edition_progress
        ) c
        group by course
      ) x
    )
  ) into r;
  return r;
end;
$$;
revoke all on function public.admin_overview(int) from public, anon;
grant execute on function public.admin_overview(int) to authenticated;
-- 📚 단어 검토 (관리자 화면): 코스의 단어·문장 카드마다 검토 상태를 남김
-- status: 'ok'       검토함 (괜찮음)
--         'excluded' 제외 — 앱이 이 카드를 빼고 보여 줌 (다음에 앱을 열 때부터)
--         'fix'      고칠 곳 — 메모와 함께 📮 수정 요청에 'Claude 에게 맡김'(todo)으로 들어감
-- word_id = 앱의 단어 id (예: t-massage-greet-01). 데이터 파일을 고칠 때 id 가 그대로면 상태도 그대로 이어짐
create table if not exists public.content_flags (
  word_id text primary key check (char_length(word_id) between 1 and 80),
  status text not null check (status in ('ok', 'excluded', 'fix')),
  note text check (char_length(note) <= 500),
  ko text check (char_length(ko) <= 200),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.content_flags enable row level security;
revoke all on public.content_flags from anon, authenticated;

-- 누구나(로그인 없이도): 제외된 카드 id 목록 — 앱이 시작할 때 받아서 그 카드를 뺌
create or replace function public.excluded_words()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(word_id order by word_id), '{}'::text[]) from content_flags where status = 'excluded';
$$;
revoke all on function public.excluded_words() from public;
grant execute on function public.excluded_words() to anon, authenticated;

-- 관리자: 검토 상태 목록 (p_prefix = 'massage' 처럼 코스 id → t-massage-… 만)
create or replace function public.admin_content_flags(p_prefix text default null)
returns table (word_id text, status text, note text, ko text, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  return query
    select c.word_id, c.status, c.note, c.ko, c.updated_at
    from content_flags c
    where p_prefix is null or c.word_id like 't-' || p_prefix || '-%'
    order by c.word_id;
end;
$$;
revoke all on function public.admin_content_flags(text) from public, anon;
grant execute on function public.admin_content_flags(text) to authenticated;

-- 관리자: 상태 바꾸기. p_status = 'ok' | 'excluded' | 'fix' | 'clear'(검토 안 함으로 되돌림)
-- 'fix' 면 수정 요청(feedback)에 todo 로 한 줄 넣음 — 관리자 메모가 Claude 에게 주는 지시가 됨
create or replace function public.admin_content_flag_set(
  p_word_id text,
  p_status text,
  p_note text default null,
  p_ko text default null,
  p_context text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
  v_ko text := nullif(left(btrim(coalesce(p_ko, '')), 200), '');
begin
  if not is_admin() then
    raise exception 'not_admin';
  end if;
  if p_word_id is null or char_length(p_word_id) not between 1 and 80 then
    raise exception 'bad_word_id';
  end if;
  if p_status = 'clear' then
    delete from content_flags where word_id = p_word_id;
    return;
  end if;
  if p_status not in ('ok', 'excluded', 'fix') then
    raise exception 'bad_status';
  end if;
  if p_status = 'fix' and v_note is null then
    raise exception 'note_required';
  end if;
  insert into content_flags (word_id, status, note, ko, updated_by, updated_at)
  values (p_word_id, p_status, v_note, v_ko, auth.uid(), now())
  on conflict (word_id) do update
    set status = excluded.status, note = excluded.note, ko = coalesce(excluded.ko, content_flags.ko),
        updated_by = excluded.updated_by, updated_at = now();
  if p_status = 'fix' then
    insert into feedback (user_id, app, kind, category, target, context, message, ui, status, admin_note, updated_at)
    values (auth.uid(), 'ko', 'word', 'other', left(p_word_id || coalesce(' ' || v_ko, ''), 200),
            nullif(left(btrim(coalesce(p_context, '')), 300), ''),
            '[관리자 단어 검토] ' || v_note, 'ko', 'todo', v_note, now());
  end if;
end;
$$;
revoke all on function public.admin_content_flag_set(text, text, text, text, text) from public, anon;
grant execute on function public.admin_content_flag_set(text, text, text, text, text) to authenticated;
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

-- ───────── 프로필 사진 올리기 (2026-12-01) ─────────
-- 로그인한 사람이 고른 사진을 Storage 'avatars' 버킷에 올려 다른 기기 · 랭킹에도 내 사진으로 (예전에는 카카오 사진만)
--   파일 위치: avatars/<내 user id>/<무작위>.jpg — 자기 폴더에만 올리고 · 목록 보고 · 지움 (고치기 없음: 늘 새 이름으로 올림)
--   보기는 공개 주소(랭킹 사진)로 누구나. 300KB · jpeg/png/webp 만 (앱 src/backend.ts uploadAvatar 가 320px JPEG 로 줄여서 올림)
--   어떤 사진을 쓰는지는 그 사람의 user_metadata.custom_avatar (본인만 바꿈), 공개 프로필 avatar_url 은 가리기 설정을 따름
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 307200, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars: upload own" on storage.objects;
create policy "avatars: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars: list own" on storage.objects;
create policy "avatars: list own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars: delete own" on storage.objects;
create policy "avatars: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- 졸업시험 보너스가 TOPIK · 일·알바 · 육아 코스(단원 id 't-…')에서도 랭킹 점수로 올라가게
-- 예전: ref 가 'r1'~'r99'(기초 한국어 단원)일 때만 받아서, 코스 단원 시험을 통과해도 서버 점수는 0 이었음
-- 지금: 'r숫자' 또는 't-소문자·숫자·-' · 단원마다 한 번 · 한 번에 최대 100점 · 시험 보너스는 하루 최대 300점(판 award_edition_points 와 같음)
create or replace function public.award_points(p_kind text, p_ref text, p_points int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Vientiane') at time zone 'Asia/Vientiane';
  today_total int;
  allowed int;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if p_points is null or p_points <= 0 then
    return 0;
  end if;

  if p_kind = 'study' then
    -- 공부 점수: 한 번에 최대 10점, 하루 최대 400점
    select coalesce(sum(points), 0) into today_total
      from point_events where user_id = uid and kind = 'study' and created_at >= day_start;
    allowed := least(p_points, 10, greatest(0, 400 - today_total));
  elsif p_kind = 'exam' then
    -- 졸업시험 첫 통과 보너스: 단원마다 한 번, 최대 100점, 하루 300점까지
    if p_ref is null or p_ref !~ '^(r([1-9]|[1-9][0-9])|t-[a-z0-9-]{1,60})$' then return 0; end if;
    if exists (select 1 from point_events where user_id = uid and kind = 'exam' and ref = p_ref) then return 0; end if;
    select coalesce(sum(points), 0) into today_total
      from point_events where user_id = uid and kind = 'exam' and created_at >= day_start;
    allowed := least(p_points, 100, greatest(0, 300 - today_total));
  elsif p_kind = 'promo' then
    -- 승급시험 보너스: 계급마다 한 번, 최대 300점
    if p_ref is null or p_ref !~ '^[1-9]$' then return 0; end if;
    if exists (select 1 from point_events where user_id = uid and kind = 'promo' and ref = p_ref) then return 0; end if;
    allowed := least(p_points, 300);
  else
    return 0;
  end if;

  if allowed <= 0 then
    return 0;
  end if;
  insert into point_events (user_id, kind, ref, points) values (uid, p_kind, p_ref, allowed);
  return allowed;
end;
$$;

revoke all on function public.award_points(text, text, int) from public, anon;
grant execute on function public.award_points(text, text, int) to authenticated;
-- 지난 코스 단원 시험 보너스를 랭킹 점수로 다시 지급 (한 번만 · 다시 실행해도 같은 단원은 또 안 줌)
-- 20261201010000 전에는 서버가 TOPIK · 일·알바 · 육아 코스 단원(id 't-…') 시험 통과 보너스를 0점으로 처리해서 랭킹에서 빠졌음.
-- 로그인한 사용자의 학습 기록(progress.data.passedRounds)에 있는 't-…' 단원마다 30점(앱의 EXAM_BONUS)을 point_events 에 넣음.
-- 지급 시각 = 지금 (이번 달 랭킹에 들어감). 그룹 '인증 글' 자동 게시는 이번 지급분에는 만들지 않음 (지난 일이라).
-- 일본어 · 영어 · 라오스어판(award_edition_points)은 처음부터 모든 단원 id 를 받아서 해당 없음.
create or replace function public.backfill_course_exam_points()
returns table (users int, exams int, points int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_users int;
  v_exams int;
begin
  with ins as (
    insert into point_events (user_id, kind, ref, points)
    select distinct p.user_id, 'exam', r.ref, 30
    from progress p
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(p.data -> 'passedRounds') = 'array' then p.data -> 'passedRounds' else '[]'::jsonb end
    ) as r(ref)
    where r.ref ~ '^t-[a-z0-9-]{1,60}$'
      and not exists (select 1 from point_events e where e.user_id = p.user_id and e.kind = 'exam' and e.ref = r.ref)
    on conflict do nothing
    returning user_id
  )
  select count(distinct user_id), count(*) into v_users, v_exams from ins;
  -- 방금 넣은 지급분이 만든 그룹 인증 글은 지움 (트리거 post_achievement · 같은 트랜잭션 시각)
  delete from posts where kind = 'achievement' and created_at = now() and data ->> 'type' = 'exam' and data ->> 'ref' like 't-%';
  return query select v_users, v_exams, v_exams * 30;
end;
$$;

revoke all on function public.backfill_course_exam_points() from public, anon, authenticated;

-- 실행: 결과 = 몇 명 · 단원 몇 개 · 모두 몇 점
select * from public.backfill_course_exam_points();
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
-- 로그인하지 않은 사람(손님)의 학습 기록을 서버에도 보관 — 폰 기록이 지워져도 '되살리기 코드'로 다시 불러옴
-- 왜: 2026-12-21 사용자 요청 "처음 유저가 공부할 때 데이터가 삭제되지 않게" — 손님 기록은 폰(localStorage)에만 있어서
--     브라우저 정리 · 앱 다시 설치 · 아이폰 사파리의 오래 안 쓴 사이트 정리 때 모두 사라졌음
-- · 앱 처음 화면에서 '기록 보관' 동의를 받은 기기만 보냄 (src/guestBackup.ts)
-- · 이름 · 사진 · 연락처는 보내지 않음 — 외운 단어 · 진도 · 점수 같은 학습 기록만 (backend.ts 의 계정 동기화와 같은 항목)
-- · 열쇠는 기기가 만든 12자리 되살리기 코드. 서버에는 코드의 sha256 만 둠 → 코드를 아는 사람만 읽고 · 쓰고 · 지움
-- · 내 기록 지우기(설정): 보관한 기록 + 이 기기의 손님 랭킹 점수 · 기기 사용 기록을 지움 (기기 번호는 그 기기만 앎)
create table if not exists public.guest_backups (
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  app text not null check (app in ('ko', 'ja', 'en', 'lo')),
  data jsonb not null,
  device_id uuid,
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (code_hash, app)
);
alter table public.guest_backups enable row level security;
revoke all on public.guest_backups from public, anon, authenticated;

create or replace function public.guest_code_hash(p_code text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if c !~ '^[A-Z2-9]{12}$' then
    raise exception 'bad_code';
  end if;
  return encode(sha256(convert_to(c, 'UTF8')), 'hex');
end;
$$;
revoke all on function public.guest_code_hash(text) from public, anon, authenticated;

-- 보관 (같은 코드 · 앱이면 덮어씀)
create or replace function public.guest_backup_save(p_code text, p_app text, p_data jsonb, p_device uuid default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  h text := guest_code_hash(p_code);
begin
  if p_app is null or p_app not in ('ko', 'ja', 'en', 'lo') then
    raise exception 'bad_app';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 1500000 then
    raise exception 'bad_data';
  end if;
  insert into guest_backups (code_hash, app, data, device_id)
  values (h, p_app, p_data, p_device)
  on conflict (code_hash, app) do update
    set data = excluded.data, device_id = coalesce(excluded.device_id, guest_backups.device_id), updated_at = now();
  return true;
end;
$$;

-- 되살리기
create or replace function public.guest_backup_load(p_code text, p_app text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r jsonb;
begin
  select data into r from guest_backups where code_hash = guest_code_hash(p_code) and app = p_app;
  return r;
end;
$$;

-- 지우기: 보관한 기록(모든 판) + (기기 번호를 주면) 이 기기의 손님 랭킹 점수 · 손님 줄 · 로그인 안 한 사용 기록
create or replace function public.guest_backup_delete(p_code text default null, p_device uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  nb int := 0;
  np int := 0;
  nd int := 0;
begin
  if p_code is not null and p_code <> '' then
    delete from guest_backups where code_hash = guest_code_hash(p_code);
    get diagnostics nb = row_count;
  end if;
  if p_device is not null then
    delete from guest_points where device = p_device;
    get diagnostics np = row_count;
    delete from guests where device = p_device;
    delete from device_activity where device_id = p_device and user_id is null;
    get diagnostics nd = row_count;
  end if;
  return jsonb_build_object('backups', nb, 'points', np, 'days', nd);
end;
$$;

revoke all on function public.guest_backup_save(text, text, jsonb, uuid) from public;
revoke all on function public.guest_backup_load(text, text) from public;
revoke all on function public.guest_backup_delete(text, uuid) from public;
grant execute on function public.guest_backup_save(text, text, jsonb, uuid) to anon, authenticated;
grant execute on function public.guest_backup_load(text, text) to anon, authenticated;
grant execute on function public.guest_backup_delete(text, uuid) to anon, authenticated;
