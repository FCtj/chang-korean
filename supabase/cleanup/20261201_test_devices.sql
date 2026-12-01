-- 자동 화면 점검(클라우드 Playwright)이 남긴 '가짜 기기' 지우기 — 2026-12-01
-- 증상: 관리자 📊 현황 '접속한 나라'에 미국 66대 (도시 없음). 클라우드 기계가 미국에 있고 위치 서비스가 막혀서 도시가 비었음.
-- 2026-12-01 부터 앱은 자동 브라우저(navigator.webdriver)에서 사용 현황을 안 보냄 (src/backend.ts automated()).
-- 가짜 기기로 보는 것: 로그인한 적 없고 · 접속 나라가 미국뿐이고 · 도시가 한 번도 안 잡힌 기기 (진짜 미국 사용자는 보통 도시가 잡힘)
-- Supabase SQL 편집기에서 ① 먼저 실행해 숫자를 보고, 맞으면 ② 실행

-- ① 미리 보기: 지울 기기 수 · 그 기기들의 공부 시간(분) · 앱별
with t as (
  select device_id
  from public.device_activity
  group by device_id
  having bool_and(user_id is null)
     and bool_and(geo_city is null)
     and bool_and(geo_country is null or geo_country = 'US')
     and bool_or(geo_country = 'US')
)
select a.app, count(distinct a.device_id) as 기기, round(sum(a.study_seconds) / 60.0) as 공부_분, min(a.day) as 처음, max(a.day) as 마지막
from public.device_activity a join t using (device_id)
group by a.app
order by a.app;

-- ② 지우기 (위 숫자가 맞으면 아래 주석 두 줄(-- )을 지우고 실행)
-- delete from public.device_activity where device_id in (
--   select device_id from public.device_activity group by device_id
--   having bool_and(user_id is null) and bool_and(geo_city is null) and bool_and(geo_country is null or geo_country = 'US') and bool_or(geo_country = 'US'));
