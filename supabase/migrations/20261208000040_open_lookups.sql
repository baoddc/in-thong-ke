-- Danh mục: mọi tài khoản đang hoạt động (trừ Chỉ xem) được sửa/xóa mục, không còn riêng admin.
-- Chỉ xem vẫn bị chặn bởi chính sách restrictive lookup_items_viewer_no_update/no_delete.
drop policy if exists lookup_items_update on public.lookup_items;
create policy lookup_items_update on public.lookup_items for update to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));

drop policy if exists lookup_items_delete on public.lookup_items;
create policy lookup_items_delete on public.lookup_items for delete to authenticated
  using ((select public.is_active_user()));

create or replace function public.delete_lookup_item(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_user() or public.is_viewer() then
    raise exception 'Tài khoản Chỉ xem không được xóa mục danh mục' using errcode = '42501';
  end if;
  begin
    delete from public.lookup_items where id = p_id;
    if not found then return 'missing'; end if;
    return 'deleted';
  exception when foreign_key_violation then
    update public.lookup_items set archived_at = now() where id = p_id;
    return 'archived';
  end;
end $$;
