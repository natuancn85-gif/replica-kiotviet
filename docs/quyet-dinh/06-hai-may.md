# QĐ 06. Mỗi tài khoản 2 máy, máy mới phải có mã chủ cửa hàng đọc cho

- **Ngày:** 22/12/2026. **Trạng thái:** đang dùng.
- **Bối cảnh:** khóa bằng mã gửi về email của Cloudflare bắt nhân viên lấy mã nhiều lần, khó dùng. Chủ dự án yêu cầu gắn mỗi tài khoản với 2 máy, máy lạ chỉ vào được khi chủ đọc mã cho.
- **Quyết định:** máy là một trình duyệt trên một thiết bị, nhận ra bằng cookie HttpOnly đổi mới mỗi lần vào. Máy lạ gõ đúng mật khẩu thì app sinh mã 6 số cho chủ. Mã luôn hiện trong app của chủ, và gửi thêm qua Zalo Bot nếu đã nối. Gõ đúng mã là được duyệt. Đủ 2 máy thì phải gỡ một máy trước. Máy đầu tiên của chủ được vào thẳng một lần vì chưa ai đọc được mã. Chủ mất hết máy thì xem mã bằng lệnh ngay trên máy chủ.
- **Đã cân nhắc:** nhận máy bằng địa chỉ mạng hay cấu hình trình duyệt (đổi luôn, giả được); gửi mã qua Zalo OA (cần OA doanh nghiệp đã xác thực, gói trả phí và mẫu tin được duyệt); gửi mã thẳng cho nhân viên (lộ mật khẩu và điện thoại là vào được, chủ không biết); điều khiển tài khoản Zalo cá nhân (trái điều khoản, dễ bị khóa).
- **Hệ quả:** xóa dữ liệu trình duyệt, mở cửa sổ ẩn danh hay đổi trình duyệt đều phải xin mã lại. Quản lý, kế toán và chủ vẫn có thêm mã hai bước như QĐ 03.
- **Sửa ngày 23/12/2026 (1.4.3):** chủ cửa hàng gõ đúng mã hai bước ở máy lạ thì máy được duyệt luôn, không hỏi thêm mã duyệt, vì chủ là người đọc mã đó. Vẫn trong hạn 2 máy và vẫn ghi báo động an ninh. Chủ chưa bật mã hai bước, và mọi vai trò khác, thì như cũ.
- **Sửa ngày 24/12/2026 (1.5.2):** chủ dự án cần thêm 5 máy cho tài khoản chủ, nên vai trò chủ cửa hàng được 7 máy, vai trò khác vẫn 2. Số máy theo vai trò, không đặt riêng từng tài khoản, để không có thêm một ô phải nhớ và phải bảo vệ.
