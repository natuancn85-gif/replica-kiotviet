# QĐ 05. Một máy chủ, bốn hộp Docker, tự quay về bản cũ

- **Ngày:** 22/12/2026. **Trạng thái:** đang dùng.
- **Bối cảnh:** cửa hàng không có người trực máy. Lệnh cài và cập nhật phải chạy được bằng một dòng, hỏng thì tự lùi.
- **Quyết định:** PostgreSQL, app, sao lưu và cổng HTTPS (Caddy) chạy bằng `docker compose`, thêm người gác. Cơ sở dữ liệu nằm ở mạng trong, không mở cổng. App không chạy quyền cao nhất, ổ đĩa chỉ đọc. `van-hanh/cap-nhat.sh` sao lưu trước, dựng bản mới trong khi bản cũ vẫn chạy, đợi app báo sẵn sàng, không được thì quay về.
- **Đã cân nhắc:** nhiều máy chủ (tốn tiền, khó giữ sổ khớp, chưa cần ở cỡ này); nền tảng thuê ngoài (tiện nhưng dữ liệu ở nơi khác, tốn phí hằng tháng).
- **Hệ quả:** migration phải chạy được với bản cũ, nên không xóa hay đổi tên cột trong cùng một bản. `test/` chặn các câu đó.
