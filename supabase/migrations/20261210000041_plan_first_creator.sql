-- Bản in: khi phiếu TK không có NV xuất TP/BTP thì in tên người tạo dòng bảng kiểm đầu tiên của phiếu.
-- security definer vì user thường không đọc được profiles của người khác; chỉ trả đúng 1 tên.
create or replace function public.plan_first_creator(p_plan_id bigint) returns text
language sql stable security definer set search_path = '' as $$
  select p.full_name
  from public.inspection_details d
  join public.profiles p on p.id = d.created_by
  where d.plan_id = p_plan_id and public.is_active_user()
  order by d.created_at, d.id
  limit 1
$$;
revoke all on function public.plan_first_creator(bigint) from public, anon;
grant execute on function public.plan_first_creator(bigint) to authenticated;
