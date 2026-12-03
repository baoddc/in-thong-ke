-- Một tài khoản chỉ đăng nhập được trên MỘT máy: máy đăng nhập sau "giành" phiên, máy trước nhận báo qua Realtime rồi bị đăng xuất.
--   user_sessions(user_id, device_id): máy (trình duyệt) đang giữ phiên của tài khoản. FE tạo device_id lưu ở localStorage.
--   claim_session(p_device): gọi ngay sau khi đăng nhập mật khẩu thành công → đặt máy hiện tại là máy giữ phiên.
-- Máy cũ nghe UPDATE dòng của mình (RLS: chỉ thấy dòng mình), thấy device_id khác → hiện thông báo đếm ngược rồi đăng xuất;
-- máy mới còn gọi auth.signOut({scope:'others'}) để thu hồi refresh token của máy cũ (không đăng nhập lại được dù bỏ qua thông báo).
begin;

create table if not exists public.user_sessions (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  device_id  text not null check (char_length(device_id) between 8 and 64),
  updated_at timestamptz not null default now()
);
alter table public.user_sessions enable row level security;

drop policy if exists user_sessions_select_own on public.user_sessions;
create policy user_sessions_select_own on public.user_sessions for select to authenticated using (user_id = (select auth.uid()));
-- Không có policy insert/update/delete: chỉ ghi qua claim_session.
revoke all on public.user_sessions from public, anon, authenticated;
grant select on public.user_sessions to authenticated;

create or replace function public.claim_session(p_device text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Chưa đăng nhập'; end if;
  if p_device is null or char_length(p_device) not between 8 and 64 then raise exception 'Mã máy không hợp lệ'; end if;
  insert into public.user_sessions (user_id, device_id) values ((select auth.uid()), p_device)
  on conflict (user_id) do update set device_id = excluded.device_id, updated_at = now();
end $$;
revoke all on function public.claim_session(text) from public, anon;
grant execute on function public.claim_session(text) to authenticated;

-- Realtime: máy cũ nhận UPDATE (payload `new` luôn đủ cột; RLS select tự áp).
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_sessions') then
    alter publication supabase_realtime add table public.user_sessions;
  end if;
end $$;

do $$
begin
  assert exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and c.relname = 'user_sessions' and c.relrowsecurity), 'user_sessions chưa bật RLS';
  assert not has_table_privilege('anon', 'public.user_sessions', 'select')
     and not has_table_privilege('authenticated', 'public.user_sessions', 'insert')
     and not has_table_privilege('authenticated', 'public.user_sessions', 'update'), 'user_sessions chỉ cho authenticated đọc';
  assert has_function_privilege('authenticated', 'public.claim_session(text)', 'execute')
     and not has_function_privilege('anon', 'public.claim_session(text)', 'execute'), 'quyền claim_session sai';
  assert exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_sessions'),
    'user_sessions chưa trong publication supabase_realtime';
end $$;

commit;
