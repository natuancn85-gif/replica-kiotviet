-- Tài khoản chủ cửa hàng dùng được 7 máy. Số máy theo vai trò do server/may.ts giữ, các vai trò khác vẫn 2 máy.
alter table thiet_bi_nguoi
  drop constraint thiet_bi_nguoi_o_may_check,
  add constraint thiet_bi_nguoi_o_may_check check (o_may between 1 and 7);
