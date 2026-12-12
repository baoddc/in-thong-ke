-- Mọi tài khoản đang hoạt động (trừ Chỉ xem) XÓA được mọi phiếu / dòng bảng kiểm, kể cả của người khác; không còn giới hạn "người tạo trong 24 giờ".
-- Chỉ xem vẫn bị chặn bởi policy restrictive *_viewer_no_delete. Bảng nối NV xuất VT xóa qua can_edit_plan (= can_update_row = is_active_user) nên tự theo.
-- Lịch sử xóa vẫn nằm ở nhật ký thao tác (admin khôi phục được). Dán vào SQL Editor chạy lại được.
begin;

drop policy if exists transport_plans_delete on public.transport_plans;
create policy transport_plans_delete on public.transport_plans for delete to authenticated
  using ((select public.is_active_user()));

drop policy if exists inspection_details_delete on public.inspection_details;
create policy inspection_details_delete on public.inspection_details for delete to authenticated
  using ((select public.is_active_user()));

do $$
begin
  assert pg_get_functiondef('public.can_edit_plan(bigint)'::regprocedure) like '%can_update_row%', 'can_edit_plan phải dùng can_update_row (để xóa NV xuất VT theo phiếu)';
end $$;

commit;
