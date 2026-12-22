# Mục tiêu phục hồi

| Mục tiêu | Mức | Đạt bằng gì | Đo ở đâu |
|---|---|---|---|
| Mất dữ liệu tối đa (RPO) | 15 phút | PostgreSQL đẩy nhật ký ghi ra chậm nhất 5 phút một lần, lịch mã hóa và chép đi mỗi phút | `van-hanh/thu-van-hanh.sh`, chạy trong CI |
| Thời gian phục hồi (RTO) | 60 phút | Lệnh phục hồi tự đếm lại từng dòng rồi mới thay dữ liệu | cùng bài thử, in ra số giây và báo hỏng nếu quá 3.600 giây |

Bản sao lưu đầy đủ chạy lúc 8:00, 10:00, 12:00, 15:30 và 20:00. Máy tắt đúng giờ đó thì chạy bù khi bật lại và ghi chữ SOT vào nhật ký. Bản nền cho phục hồi tới từng phút chạy mỗi tuần.

Số đo trong CI là trên dữ liệu thử. Số thật của cửa hàng phải lấy từ lần diễn tập trên máy chủ thật (xem `so-tay-su-co.md`).
