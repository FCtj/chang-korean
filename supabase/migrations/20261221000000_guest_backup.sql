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
