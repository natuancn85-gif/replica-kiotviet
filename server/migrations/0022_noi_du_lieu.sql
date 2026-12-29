-- Nối những phần đang rời nhau. Chỉ thêm cột, thêm chỉ mục và một loại phiếu quỹ, không đổi số liệu nào.

-- Phụ tùng của phiếu sửa chữa lấy từ kho bằng phiếu xuất dùng nội bộ: phiếu xuất ghi rõ xuất cho phiếu sửa nào.
alter table chung_tu add column sua_chua_id uuid references sua_chua(id) on delete restrict;
alter table chung_tu add constraint chung_tu_sua_chua_check check (sua_chua_id is null or (loai = 'XH' and loai_xuat = 'noi_bo')) not valid;
create index on chung_tu (sua_chua_id) where sua_chua_id is not null;

-- Khách đặt mà kho thiếu thì đặt nhà cung cấp: đơn đặt hàng nhập ghi rõ đặt cho đơn nào của khách.
alter table chung_tu add column cho_don_id uuid references chung_tu(id) on delete restrict;
alter table chung_tu add constraint chung_tu_cho_don_check check (cho_don_id is null or loai = 'DN') not valid;
create index on chung_tu (cho_don_id) where cho_don_id is not null;

-- Mở hóa đơn cũ thì thấy hóa đơn thay cho nó.
create index on chung_tu (thay_cho_id) where thay_cho_id is not null;

-- Phiếu sửa chữa của một khách, của một món đã bán.
create index on sua_chua (doi_tac_id) where doi_tac_id is not null;
create index on sua_chua (dong_id) where dong_id is not null;
create index on sua_chua (phieu_id) where phieu_id is not null;
create index on sua_chua (ky_thuat_id) where ky_thuat_id is not null;

-- Tiền thừa, thiếu lúc kết ca ghi được vào sổ quỹ. Mỗi ca chỉ có một phiếu còn hiệu lực; hủy phiếu thì ghi lại được.
alter table phieu_quy add column ca_lech_id uuid references ca_lam(id) on delete restrict;
alter table phieu_quy drop constraint phieu_quy_loai_check;
alter table phieu_quy add constraint phieu_quy_loai_check check (loai in ('ban_hang','tra_hang','nhap_hang','tra_nhap','chi_phi_nhap','mua_dich_vu','thu_no','tra_no','dat_coc','sua_chua','tam_ung','luong','chuyen_quy','ban_voucher','lech_ca','khac')) not valid;
alter table phieu_quy add constraint phieu_quy_ca_lech_check check (ca_lech_id is null or (loai = 'lech_ca' and phuong_thuc = 'tien_mat')) not valid;
create unique index phieu_quy_ca_lech_id_key on phieu_quy (ca_lech_id) where ca_lech_id is not null and not da_huy;
create index on ca_lam (chi_nhanh_id, ket_luc);
