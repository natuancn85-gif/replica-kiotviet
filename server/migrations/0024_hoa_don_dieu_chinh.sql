-- Hóa đơn điện tử đã phát hành rồi hóa đơn bị hủy, hoặc phiếu trả đã lập hóa đơn điều chỉnh rồi lại bị hủy: ghi được số hóa đơn lập sau khi hủy,
-- để danh sách phải điều chỉnh có lúc hết việc. Chỉ thêm cột trống, không đổi số liệu nào.
alter table hoa_don_dien_tu add column huy_ky_hieu text, add column huy_so text, add column huy_ngay date;
alter table hoa_don_dien_tu add constraint hoa_don_dien_tu_huy_check check (num_nulls(huy_ky_hieu, huy_so, huy_ngay) in (0, 3));
create unique index on hoa_don_dien_tu (huy_ky_hieu, huy_so) where huy_so is not null;
