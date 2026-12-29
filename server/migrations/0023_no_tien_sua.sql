-- Khách lấy máy mà chưa trả đủ tiền sửa thì phần còn thiếu vào công nợ của khách, và dòng nợ đó mở ra được đúng phiếu sửa.
-- Chỉ thêm cột, thêm chỉ mục và một loại dòng nợ, không đổi số liệu nào.
alter table so_no add column sua_chua_id uuid references sua_chua(id) on delete restrict;
create index on so_no (sua_chua_id) where sua_chua_id is not null;
alter table so_no drop constraint so_no_loai_check;
alter table so_no add constraint so_no_loai_check check (loai in ('ban_hang','tra_hang','nhap_hang','tra_nhap','mua_dich_vu','sua_chua','thu_no','tra_no','dieu_chinh','chiet_khau','can_tru','thu_ho','phi_giao','huy')) not valid;
alter table so_no add constraint so_no_sua_chua_check check ((loai = 'sua_chua') = (sua_chua_id is not null)) not valid;
