-- Bỏ khóa phiếu: mọi tài khoản đang hoạt động đều SỬA được mọi phiếu / dòng bảng kiểm / NV xuất VT (không còn giới hạn 24 giờ và "Yêu cầu sửa").
-- Tài khoản "Chỉ xem" vẫn bị chặn ghi bởi policy restrictive *_viewer_no_update (000034). XÓA giữ nguyên: người tạo trong 24 giờ hoặc admin (can_edit_row).
-- Giữ chữ ký hàm (4 tham số) để policy hiện có và can_edit_plan (bảng nối NV xuất VT) tự theo. Dán vào SQL Editor chạy lại được.
begin;

create or replace function public.can_update_row(p_created_by uuid, p_created_at timestamptz, p_plan_id bigint, p_detail_id bigint default null)
returns boolean language sql stable security definer set search_path = ''
as $$ select public.is_active_user() $$;

do $$
begin
  assert public.can_update_row(null, now() - interval '48 hours', 1, null) is not distinct from public.is_active_user(), 'can_update_row phải chỉ phụ thuộc người dùng đang hoạt động';
  assert pg_get_functiondef('public.can_edit_plan(bigint)'::regprocedure) like '%can_update_row%', 'can_edit_plan phải dùng can_update_row';
end $$;

commit;
