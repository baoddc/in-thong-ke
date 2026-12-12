-- Nhật ký thao tác cho MỌI tài khoản (Người dùng, Admin, Root, kể cả tài khoản tạo sau này) và ghi cả THÊM MỚI.
-- Trước đây chỉ ghi admin/root và chỉ sửa/xóa. Vẫn: chỉ root xem; không ai sửa/xóa nhật ký qua API; SQL Editor/import/đồng bộ Sheet (auth.uid() null) không ghi.
-- Không cần cấu hình theo từng tài khoản: trigger áp cho mọi người đang hoạt động. Chạy lại được. Phụ thuộc 000025-000028.
begin;

-- 1. Người thao tác = bất kỳ tài khoản đang hoạt động (bỏ giới hạn vai trò admin/root).
create or replace function public.audit_actor(out id uuid, out name text, out role text)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(nullif(p.full_name, ''), p.username), p.role
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active
$$;
revoke all on function public.audit_actor() from public, anon, authenticated;

-- 2. audit_row: như 000027 + nhánh THÊM MỚI (changes = toàn bộ dòng vừa thêm).
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a record;
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  pass record := case when tg_when = 'BEFORE' then old end; -- trigger BEFORE DELETE phải trả old để xóa tiếp
  diff jsonb;
  act text;
begin
  if coalesce(current_setting('app.audit_restoring', true), '') = 'on' then return pass; end if; -- restore_audit tự ghi dòng 'restore'
  select * into a from public.audit_actor();
  if a.id is null then return pass; end if;

  if tg_op = 'INSERT' then
    act := 'insert'; diff := n;
  elsif tg_op = 'DELETE' then
    act := 'delete'; diff := o;
    if tg_table_name = 'transport_plans' then
      diff := diff || jsonb_build_object('material_exporters', (
        select coalesce(jsonb_agg(l.name order by m.sort_order, m.lookup_id), '[]')
        from public.transport_plan_material_exporters m join public.lookup_items l on l.id = m.lookup_id
        where m.plan_id = old.id));
    end if;
  else
    select jsonb_object_agg(k.key, jsonb_build_array(k.value, n->k.key)) into diff
    from jsonb_each(o) k
    where k.key not in ('updated_at', 'updated_by') and k.value is distinct from n->k.key;
    if diff is null then return pass; end if;
    act := case
      when tg_table_name = 'edit_requests' then
        case when n->>'status' = 'approved' and o->>'status' <> 'approved' then 'approve'
             when n->>'status' = 'rejected' and o->>'status' <> 'rejected' then 'reject' end
      when tg_table_name = 'lookup_items' and diff ? 'archived_at' and n->>'archived_at' is not null then 'archive'
      else 'update' end;
    if act is null then return pass; end if;
  end if;

  insert into public.audit_log (actor_id, actor_name, actor_role, action, table_name, row_id, label, changes)
  values (a.id, a.name, a.role, act, tg_table_name, (coalesce(n, o)->>'id')::bigint,
          public.audit_label(tg_table_name, coalesce(n, o)), diff);
  return pass;
end $$;
revoke all on function public.audit_row() from public, anon, authenticated;

-- 3. Trigger thêm mới: phiếu, dòng bảng kiểm, danh mục.
drop trigger if exists transport_plans_audit_ins on public.transport_plans;
create trigger transport_plans_audit_ins after insert on public.transport_plans
  for each row execute function public.audit_row();
drop trigger if exists inspection_details_audit_ins on public.inspection_details;
create trigger inspection_details_audit_ins after insert on public.inspection_details
  for each row execute function public.audit_row();
drop trigger if exists lookup_items_audit_ins on public.lookup_items;
create trigger lookup_items_audit_ins after insert on public.lookup_items
  for each row execute function public.audit_row();

do $$
begin
  assert (select count(*) from pg_trigger where tgname in ('transport_plans_audit_ins', 'inspection_details_audit_ins', 'lookup_items_audit_ins') and not tgisinternal) = 3, 'thiếu trigger nhật ký thêm mới';
  assert pg_get_functiondef('public.audit_actor()'::regprocedure) not like '%admin%', 'audit_actor không được giới hạn vai trò';
end $$;

commit;
