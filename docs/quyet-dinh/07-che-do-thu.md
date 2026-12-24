# QĐ 07. Chế độ thử: mật khẩu ngắn, không mã, nhưng chỉ trong mạng nhà

- **Ngày:** 24/12/2026. **Trạng thái:** đang dùng, tắt trước ngày bán thật.
- **Bối cảnh:** trong lúc dùng thử, chủ dự án muốn vào nhanh bằng mật khẩu 123456 và không gõ mã 6 số. Địa chỉ web đang mở ra internet nên làm vậy thì người lạ cũng vào được. Chủ dự án chọn cách chỉ mở trong mạng nhà.
- **Quyết định:** một công tắc `CHE_DO_THU` làm cả hai việc. App từ chối mọi yêu cầu không đến từ địa chỉ mạng nhà (`MANG_NHA`), kể cả tệp giao diện và cổng HTTPS trong tiệm; bật mà thiếu địa chỉ thì máy chủ không chạy. Chỉ lúc đó mới nhận mật khẩu 123456 và bỏ mã hai bước, mã duyệt máy. Hạn số máy và báo động máy mới vẫn giữ. Lệnh `van-hanh/che-do-thu.sh` tự lấy địa chỉ, thử khóa, hỏng thì tắt lại.
- **Đã cân nhắc:** khóa bằng luật của Cloudflare (hai công tắc ở hai nơi, dễ bỏ mã mà quên khóa); mở ra internet với 123456 (ai cũng đoán được); tắt mã mà giữ mật khẩu dài (không đúng yêu cầu).
- **Hệ quả:** 4G và nơi khác không vào được. Ai dùng chung wifi nhà, kể cả khách, đều mở được trang đăng nhập. Mạng nhà đổi địa chỉ thì phải bấm đúp tệp Mo-Lai-Mang-Nha trên máy chủ. Khi tắt phải đổi hết mật khẩu 123456, mọi phiên và PIN lúc thử bị bỏ; máy đã nhận lúc thử vẫn giữ chỗ nên cần xem lại danh sách máy.
