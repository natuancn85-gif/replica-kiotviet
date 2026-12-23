-- Lương theo ca trả theo phần công đã chấm, nên lần chấm phải nhớ trọn ca lúc đó là mấy công: đổi ca về sau không làm đổi lương đã chấm.
alter table cham_cong add column cong_ca numeric(3,2) check (cong_ca > 0);
update cham_cong k set cong_ca = c.cong from ca_truc c where c.id = k.ca_id;

-- Chủ hủy hay sửa hóa đơn tiền mặt của thu ngân thì tiền ra từ két của thu ngân. Trống: tính vào ca của người lập phiếu.
alter table phieu_quy add column ca_cua_id uuid references nguoi_dung(id) on delete restrict;
create index on phieu_quy (ca_cua_id) where ca_cua_id is not null;
