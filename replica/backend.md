# Máy chủ và bảo mật

- [x] bí mật chỉ ở biến môi trường, `.env` trong `.gitignore`, bản web không có khóa nào
- [x] mọi đường ghi kiểm dữ liệu bằng zod ở máy chủ
- [x] mọi đọc và ghi kiểm quyền và chi nhánh; bài "sai chi nhánh -> 403" và các bài quyền trong `test/api.test.ts`
- [x] đăng nhập sai 5 lần khóa 5 phút; mật khẩu băm scrypt; phiên là cookie http-only
- [x] webhook: app không có webhook nào
- [x] file Excel đọc ngay trên máy người dùng, tối đa 10 MB và 5.000 dòng, máy chủ kiểm lại từng dòng
- [x] không ghi tên, số điện thoại khách ra log máy chủ
- [x] `npm audit`: 0 lỗ hổng (22/12/2026)
- [x] chính sách quyền riêng tư: dùng nội bộ, không gửi dữ liệu cho bên thứ ba nào

Sao lưu bản chạy thử: chép thư mục `du-lieu` khi app đã tắt. Đã thử khôi phục từ bản chép (xem README).

## Khi đưa lên máy chủ thật, cần chủ dự án quyết

- Nơi đặt máy chủ, tên miền, PostgreSQL, sao lưu tự động hằng ngày và thử khôi phục.
- Tài khoản nhận tiền nếu muốn mã VietQR tự báo đã nhận tiền.
- Nhà cung cấp hóa đơn điện tử.
