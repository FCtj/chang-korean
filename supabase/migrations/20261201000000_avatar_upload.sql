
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
