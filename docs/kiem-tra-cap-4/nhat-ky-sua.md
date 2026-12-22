# Nhật ký sửa

Mỗi dòng một lần sửa, ghi ngay khi sửa. Cột cuối là bài thử giữ cho lỗi không quay lại.

| Tiêu chí | Lỗi | Tệp sửa | Bài thử |
|---|---|---|---|
| 1.34 | Thu ngân tự điều chỉnh nợ của khách về 0, tự ghi chiết khấu khi thu nợ, tự cộng điểm: che được tiền thu rồi giữ lại. Tách thành quyền riêng cho quản lý, kế toán | `shared/quyen.ts`, `server/routes/doi-tac.ts`, `server/routes/khuyen-mai.ts`, `server/migrations/0006` | `test/quet-vai-tro.test.ts`, `test/bang-quyen.txt` |
| 1.35 | Xem lịch sử lô bằng mã số của chi nhánh khác trả lời "có" kèm danh sách rỗng, làm lộ là lô có tồn tại. Nay trả lời không thấy | `server/routes/hang-hoa.ts` | `test/quet-chi-nhanh.test.ts` |
| 2.19 | Đổi hàng gửi lại lần hai trả kết quả thiếu số tiền chênh, người bán không biết phải thu hay trả bao nhiêu | `server/chung-tu.ts` | `test/quet-hai-lan.test.ts` |
| 2.19 | Thêm, sửa, xóa người dùng và vai trò gửi lại lần hai bị báo lỗi hoặc ghi nhật ký hai lần | `server/routes/nguoi-dung.ts` | `test/quet-hai-lan.test.ts` |
| 7.10 | Đổi PIN, bật tắt xác thực hai bước với ô mật khẩu trống làm máy chủ báo lỗi 500 | `server/mat-khau.ts` | `test/quet-xau.test.ts` |
| 5.3 | Sửa chi nhánh không còn tồn tại vẫn báo đã lưu. Bốn đường xem với mã số lạ trả danh sách rỗng như thể có thật | `server/routes/thiet-lap.ts`, `hang-hoa.ts`, `khuyen-mai.ts` | `test/quet-xau.test.ts` |
| 1.18 | Danh sách khách che số điện thoại nhưng cột phụ dùng để tìm kiếm vẫn gửi kèm đủ số, ai mở công cụ của trình duyệt là thấy | `server/routes/doi-tac.ts` | `test/an-ninh.test.ts` 1.18, quét mọi đường xem |
| 1.37 | Gửi hàng chục mã hai bước cùng một lúc thì vượt được giới hạn 10 lần thử, vì so mã trước rồi mới đếm | `server/routes/dang-nhap.ts` | `test/an-ninh.test.ts` 1.37 |
