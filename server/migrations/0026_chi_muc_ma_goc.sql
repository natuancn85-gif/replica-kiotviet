-- Tìm phiếu theo mã gốc, là phần đứng trước dấu chấm: hóa đơn HD000123 đã sửa mang mã HD000123.01, HD000123.02.
-- Dùng khi gõ hay quét đủ mã ở danh sách phiếu, và mỗi lần sửa hóa đơn, vốn phải đọc hết sổ để đếm đã sửa mấy lần.
-- Chỉ thêm chỉ mục, không đổi số liệu nào.
create index on chung_tu (split_part(ma, '.', 1));
