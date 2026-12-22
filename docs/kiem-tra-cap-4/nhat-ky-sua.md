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
| 2.18 | Giảm giá gần hết tiền hàng trên hóa đơn nhiều dòng: phần làm tròn dồn hết vào dòng cuối làm dòng đó âm vài đồng, doanh thu theo mặt hàng và thuế của dòng sai. Bốc ngẫu nhiên thì khoảng 5% số hóa đơn kiểu này bị | `shared/tinh.ts` phanBo | `test/thuoc-tinh.test.ts` phân bổ giảm giá, 2.000 bộ số |
| 2.22 | Hai người trở lên cùng đếm một món rồi cùng gửi phiếu kiểm: phần lệch bị ghi nhiều lần (8 người đếm thấy hết 1 món thì tồn thành -7) | `server/chung-tu.ts` chanKiemTrung | `test/tranh-nhau.test.ts` kiểm kho |
| 5.3 | Hai người cùng hoàn thành một phiếu tạm: người sau thấy "Không thấy chứng từ" khó hiểu. Nay nói rõ phiếu vừa được người khác hoàn thành | `server/chung-tu.ts` khoaPhieuTam | `test/tranh-nhau.test.ts` hoàn thành cùng một phiếu tạm |
| 2.21 | Trả nhà cung cấp cả phiếu nhập máy có serial trong khi một chiếc đã bán: máy chủ vẫn nhận, tồn kho thấp hơn số serial còn trong kho | `server/lo.ts` traLo | `test/ngau-nhien.test.ts` hạt 20261222 bước 181 |
| 2.14 | Khóa sổ rồi vẫn điều chỉnh nợ, sửa điểm, báo đã giao (thu hộ) được, vì ba việc này không sinh chứng từ hay phiếu quỹ | `server/migrations/0007` | `test/khop-so.test.ts` 2.14, tự liệt kê mọi lệnh |
| 3.4 | 30 cột tiền và số lượng chưa có chốt không âm trong cơ sở dữ liệu; loại phiếu quỹ là chữ tự do | `server/migrations/0007` | `test/co-so-du-lieu.test.ts` 3.4, 2.24 |
| 4.1 | Công thức tiền trả hàng, giảm giá theo số lượng, mệnh giá viết lặp ở máy chủ và hai màn hình; màn hình tính bằng số thực nên có thể lệch 1 đồng | gom về `shared/tinh.ts` (`tienTraDong`, `giamTheoSl`, `diemToiDa`) | `test/cau-truc.test.ts` 4.1 |
| 4.12 | Hai vòng nhập lẫn nhau (Phiếu với Đối tác, Phiếu với Lô); tệp đường dẫn đối tác gọi sang tệp nhân viên | tách `ChiTietPhieu.tsx`, `TrangLo.tsx`; `conUng` về `server/so-cai.ts` | `test/cau-truc.test.ts` 4.8, 4.12 |
| 5.7 | Năm chỗ tự đổi số ra chữ thay vì dùng hàm chung | dùng `vnd`, `soLe` của `web/src/api.ts` | `test/cau-truc.test.ts` 5.7 |
| 4.9 | Chưa có tài liệu đường dẫn máy chủ | `cong-cu/duong-dan.ts` sinh `docs/duong-dan.md` | `test/tai-lieu.test.ts` |
| 7.5 | Với 12.000 mặt hàng: tìm ở trang Hàng hóa mất tới 0,78 giây; phân tích kinh doanh ba năm mất 3 giây | `server/routes/hang-hoa.ts` dùng tập con thay vì dò từng dòng (dưới 0,5 giây); `server/routes/phan-tich.ts` gộp 7 truy vấn thành một (0,6 giây) | `test/du-lieu-lon.test.ts` |
| 4.3 | Báo cáo công nợ và bán hàng theo hàng, theo khách trả hết một lần, tối đa 5.000 và 2.000 dòng; dòng tổng công nợ cộng từ danh sách đã cắt nên sai khi có trên 5.000 khách | chia trang ở máy chủ, tổng do cơ sở dữ liệu cộng | `test/du-lieu-lon.test.ts` chia trang |
