-- Phiếu nhập lưu tạm nhớ cách trả tiền và tài khoản đã chọn, cùng cách với chung_tu_dong.lo_tam. Hoàn thành thì sổ quỹ giữ, ô này trống.
alter table chung_tu add column tra_tam jsonb;
