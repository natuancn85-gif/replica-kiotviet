-- Số giờ và cách tính tiền làm thêm, ghi lại lúc chốt lương để phiếu lương nói rõ. Chỉ thêm một cột, không đổi số liệu nào.
-- Bảng lương đã chốt từ trước để trống, phiếu lương hiện như cũ.
alter table bang_luong add column cach_them jsonb;
