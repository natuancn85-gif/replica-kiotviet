# Kế hoạch và kết quả kiểm thử

Chạy: `npm test` (máy chủ), `npm run e2e` (trình duyệt). Mọi bài trình duyệt hỏng nếu có lỗi console hoặc máy chủ trả 5xx.

| mã | trường hợp | bài kiểm |
| --- | --- | --- |
| F01-H1 | bán, khách đưa dư, in, tồn giảm | e2e T002 T003 T007 T009 |
| F01-H2 | quét mã liên tiếp thật nhanh | e2e T002 |
| F01-E1 | bấm thanh toán 8 lần cùng lúc | dong-thoi: một hóa đơn |
| F01-E2 | 30 máy tranh 10 món cuối | dong-thoi: đúng 10 hóa đơn |
| F01-E3 | tải lại trang giữa chừng | e2e T004 |
| F01-E4 | mất mạng, tải lại trang, bán, có mạng gửi | e2e T039 |
| F01-E5 | số lượng lẻ, làm tròn, phân bổ giảm giá | tinh G-R01 G-R02 G-R03 |
| F01-N1 | khách lẻ nợ, bán quá tồn, giảm giá không có quyền | api G-R05 G-R06, quyền |
| F02-H1 | nhập tạm, hoàn thành, nợ nhà cung cấp, giá vốn | api G-R07 G-R17, e2e T015 |
| F02-N1 | hủy phiếu nhập khi hàng đã bán | api |
| F03-H1 | trả một phần, trả nhiều lần, khớp từng đồng | api G-R09 G-R10, e2e T010 |
| F04-H1 | chuyển đi, nhận, hủy khi đang chuyển | api G-R13, e2e T018 |
| F05-E1 | bán trong lúc đang đếm kho | api G-R12 |
| F06-H1 | thu nợ, chiết khấu, hủy phiếu thu | api G-R14, e2e T021 |
| F07-H1 | báo cáo cuối ngày, kết ca lệch | api T026, ca; e2e T026 |
| N-1 | không phiên, sai chi nhánh, trang lạ gọi vào | api |
| N-2 | sai mật khẩu 5 lần | api |
| Số liệu | sau mỗi bài: tồn = thẻ kho, nợ = sổ nợ, quỹ = phiếu, cọc và điểm khớp sổ | `test/giup.ts`, kiểm sau từng bài |
| T046, T051 đến T072 | combo, lô, serial, đổi hàng, giao hàng, bảo hành, điểm, QR, lương | `test/day-du.test.ts`, `e2e/day-du.spec.ts` |
| Liên kết | đứng ở đầu nào cũng mở được đầu kia, số ở hai nơi bằng nhau, xóa không để lại chỗ trỏ vào khoảng trống, phiếu mới giữ đủ thứ của phiếu nó thay | `test/lien-ket.test.ts`, `test/noi-*.test.ts`, `e2e/noi*.spec.ts` |
| Số trong báo cáo | bấm vào số nào thì danh sách mở ra cộng lại đúng số đó, ở mọi báo cáo và trang Phân tích | `test/noi-so-lieu.test.ts`, `e2e/xem-con-so.spec.ts` |
| Con số ngoài báo cáo | phiếu tiền mặt nằm trong ca nào, doanh thu trên phiếu lương, khách đồng ý nhận tin Zalo, hóa đơn thuế còn phải điều chỉnh: số nhắc bằng đúng danh sách mở ra; thuế trên phiếu nhập bằng đúng bảng kê mua vào; tiền sửa chữa, mua dịch vụ còn ngoài bảng kê bằng đúng hai khoản ở kết quả kinh doanh | `test/noi-nguon.test.ts`, `e2e/noi-nguon.spec.ts` |
| Màn hình | 54 trang ở 390 và 1440 px không tràn ngang, không lỗi | e2e T025 |
| Dễ dùng | quét axe-core WCAG A và AA trên 53 trạng thái màn hình | 0 lỗi, chạy tay 22/12 |

Kết quả 22/12/2026: 87/87 bài máy chủ trên PostgreSQL 16, 28/28 bài trình duyệt trên Chromium. Nâng dữ liệu bản cũ (20 tính năng đầu) lên bản mới: mở được, số khớp.

## Cần làm bằng tay (chưa làm)

- In ra máy in hóa đơn 80 mm và máy in tem thật.
- Máy quét mã vạch thật, quét thử tem vừa in.
- Safari trên Mac và iPhone.
- So số liệu cùng một chuỗi việc với app gốc.
