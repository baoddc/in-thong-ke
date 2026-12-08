-- Bỏ khóa thao tác khi phiếu/dòng thiếu thông tin quá 24 giờ: không ai còn bị khóa.
-- is_blocked_incomplete() luôn false → trigger guard_blocked_incomplete (phiếu, dòng bảng kiểm) và reserve_tk_number (000024) tự cho qua.
-- Dữ liệu thiếu không bị xóa. Dán vào SQL Editor chạy lại được.
create or replace function public.is_blocked_incomplete()
returns boolean language sql stable security definer set search_path = '' as $$ select false $$;
