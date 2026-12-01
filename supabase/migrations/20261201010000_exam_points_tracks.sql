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
