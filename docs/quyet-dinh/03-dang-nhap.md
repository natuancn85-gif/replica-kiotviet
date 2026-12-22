# QĐ 03. Đăng nhập bằng mật khẩu lần đầu, sau đó PIN trên máy đã nhớ

- **Ngày:** 22/12/2026. **Trạng thái:** đang dùng.
- **Bối cảnh:** ở quầy nhiều người thay nhau, gõ mật khẩu dài mỗi lần thì chậm, dùng chung tài khoản thì không biết ai bán.
- **Quyết định:** mật khẩu băm argon2id, từ 10 ký tự. Máy đã đăng nhập đúng một lần thì được nhớ, lần sau chọn tên và gõ PIN 4 đến 6 số. PIN sai 5 lần phải quay về mật khẩu. Chủ, quản lý, kế toán bắt buộc có mã hai bước trên máy thật. Mã phiên nằm trong cookie HttpOnly, sống ngắn; mã làm mới dùng một lần, bị dùng lại là hủy cả phiên và báo chủ.
- **Đã cân nhắc:** JWT để ở localStorage (mã độc trên trang đọc được, không thu hồi được); đăng nhập qua Google (mất mạng ra ngoài là không vào được).
- **Hệ quả:** nhân viên nghỉ thì tắt tài khoản, mọi máy bị đăng xuất ngay.
