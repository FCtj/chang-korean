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
