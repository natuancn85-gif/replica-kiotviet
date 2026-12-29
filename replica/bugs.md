# Lỗi đã gặp

### BUG-001: Bấm gợi ý cũ làm thêm nhầm hàng của lần tìm trước
- Mức độ: S1
- Luồng: F01-H2
- Trạng thái: đã sửa, gợi ý chỉ hiện khi đúng chữ đang gõ; bài e2e T002

### BUG-002: Gõ nhanh rồi Enter khớp nhiều hàng thì tự thêm món đầu
- Mức độ: S1
- Luồng: F01-H2
- Trạng thái: đã sửa, chỉ tự thêm khi đúng mã hoặc chỉ một hàng khớp; bài e2e T002

### BUG-003: Thanh trên và bảng báo cáo tràn ngang trên điện thoại
- Mức độ: S3
- Trạng thái: đã sửa; bài e2e T025 ở 390 px

### BUG-004: Thư viện kiểm dữ liệu lọt vào trang web, trình duyệt báo lỗi chặn mã
- Mức độ: S3
- Trạng thái: đã sửa, chuyển phần kiểm về máy chủ

### BUG-005: Báo cáo kết quả kinh doanh hiện "-0"
- Mức độ: S4
- Trạng thái: đã sửa

### BUG-006: Năm loại lỗi cho người dùng trình đọc màn hình (nhãn ô chọn, danh sách gợi ý, dòng mở rộng)
- Mức độ: S3
- Trạng thái: đã sửa, quét lại 0 lỗi

### BUG-007: Ô chọn chi nhánh nhận hàng bị gắn nhầm nhãn "Trả bằng" khi sửa BUG-006
- Mức độ: S3
- Trạng thái: đã sửa; bài e2e T018 bắt được trước khi giao

### BUG-008: Bấm Giao hàng tận nơi khi chưa chọn khách thì màn hình bán trắng xóa
- Mức độ: S1
- Luồng: T066
- Trạng thái: đã sửa; thêm lớp chặn trắng màn hình cho cả app (`web/src/main.tsx`), bài e2e "giao tận nơi cho khách lẻ", và cho máy bấm từng nút trên mọi trang: không còn lỗi

### BUG-009: Đợt soát độc lập bảy nhóm (tiền, hàng, nợ, quỹ, quyền, đăng nhập, mạng) ngày 22/12
- Mức độ: S1
- Trạng thái: đã sửa 6 lỗi nặng, 9 lỗi vừa ở bản 1.0.1 (xem `CHANGELOG.md`); bài thử thường trực `test/soat-bay-nhom.test.ts`, `e2e/soat-bay-nhom.spec.ts`

### BUG-010: Chín lỗi thấp còn lại của đợt soát bảy nhóm
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.0.2 (xem `CHANGELOG.md`); bài thử thường trực `test/soat-lan-hai.test.ts`, `e2e/soat-lan-hai.spec.ts`

### BUG-011: Đợt rà toàn bộ mã ngày 24/12
- Mức độ: S1
- Trạng thái: đã sửa ở bản 1.6.7 (xem `CHANGELOG.md`); bài thử thường trực `test/ra-soat-1-6-7.test.ts`, `test/ra-soat-web.test.ts`, `e2e/mang-cham.spec.ts`, `e2e/quay-mo-lau.spec.ts`, `e2e/dang-lam-do.spec.ts`

### BUG-012: Đồng hồ của máy bán chạy sai thì khuyến mại theo khung giờ, bộ lọc Hôm nay và giờ bán lúc mất mạng sai theo
- Mức độ: S2
- Trạng thái: đã sửa ở bản 1.7.2 (xem `CHANGELOG.md`); bài thử thường trực `test/ra-soat-web.test.ts`, `test/ra-soat-1-6-7.test.ts`, `e2e/quay-mo-lau.spec.ts`; `e2e/man.spec.ts` đi mọi màn bằng máy đặt sai ngày

### BUG-013: Máy chủ sai giờ sau khi mất điện mà không màn nào cho biết, phiếu mang ngày sai
- Mức độ: S2
- Trạng thái: đã sửa ở bản 1.7.2, mọi màn hiện dòng báo màu đỏ; bài thử thường trực `test/ra-soat-web.test.ts`, `e2e/quay-mo-lau.spec.ts`; cách chỉnh giờ ở `docs/so-tay-su-co.md`

### BUG-014: Bấm đúp Thanh toán khi tắt In sau khi bán thì ghi luôn hóa đơn đang chờ của khách khác
- Mức độ: S1
- Trạng thái: đã sửa ở bản 1.7.2; bài thử thường trực `e2e/mang-cham.spec.ts`

### BUG-015: Mạng treo đúng lúc tải hóa đơn vừa bán để in thì khách sau không tính tiền được, tới 2 phút
- Mức độ: S2
- Trạng thái: đã sửa ở bản 1.7.2; bài thử thường trực `e2e/mang-cham.spec.ts`

### BUG-016: Bán bằng điện thoại, chạm hai lần nút của hộp Giao hàng thì ghi luôn hóa đơn
- Mức độ: S1
- Trạng thái: đã sửa ở bản 1.7.2, chỗ vừa chạm nghỉ nhận bấm 0,4 giây; bài thử thường trực `e2e/mang-cham.spec.ts`

### BUG-017: Bấm đúp Bắt đầu sửa thì phiếu sửa chữa thành Sửa xong
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.7.2; bài thử thường trực `e2e/noi-tiep.spec.ts`

### BUG-018: Bán bằng điện thoại, chạm hai lần vào tên hàng gợi ý thì tăng số lượng hoặc xóa món khác trong giỏ
- Mức độ: S2
- Trạng thái: đã sửa ở bản 1.7.2; bài thử thường trực `e2e/mang-cham.spec.ts`

### BUG-019: Bấm đúp nút xóa một món ở giỏ hàng, phiếu nhập, phiếu trả nhanh thì mất luôn món kế
- Mức độ: S2
- Trạng thái: đã sửa ở bản 1.7.2; bài thử thường trực `e2e/mang-cham.spec.ts`

### BUG-020: Bấm số của một mặt hàng trong báo cáo thì tổng ở hộp mở ra lớn hơn số vừa bấm
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.7.3, hộp có cột riêng của món; bài thử thường trực `test/noi-so-lieu.test.ts`, `e2e/xem-con-so.spec.ts`

### BUG-021: Màn An ninh báo lịch sử thao tác bị sửa trong lúc cửa hàng đang ghi phiếu
- Mức độ: S2
- Trạng thái: đã sửa ở bản 1.7.3, đếm dòng và đọc số chốt trong cùng một câu hỏi; bài thử thường trực `test/an-ninh.test.ts`

### BUG-022: Tắt tính năng Khuyến mại mà chương trình đang chạy vẫn giảm giá, menu để tắt thì đã ẩn
- Mức độ: S2
- Trạng thái: đã sửa ở bản 1.7.3; bài thử thường trực `test/truong-km.test.ts`

### BUG-023: Ba dòng ở mục Cần để ý mở ra danh sách không đúng số đã đếm (lô hết hạn, phiếu chuyển chờ nhận, lương chưa trả)
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.7.3; bài thử thường trực `e2e/can-de-y.spec.ts`

### BUG-024: Màn Bảo hành chậm dần theo số hóa đơn
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.7.3, thêm hai chỉ mục (0025); bài thử thường trực `test/bao-cao-nhanh.test.ts`

### BUG-025: Bảng kê thuế của kỳ có hàng nghìn hóa đơn làm màn hình đứng mấy giây
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.7.3, mỗi trang 1.000 dòng

### BUG-026: Tìm theo mã mà không thấy vì màn đang lọc sẵn một quỹ, hoặc đang ẩn phần đã ngừng, không có câu nào nói vì sao
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.7.3, có nút tìm ở cả phần còn lại; bài thử thường trực `e2e/tim-thay.spec.ts`

### BUG-027: Thêm người dùng: bấm nhanh thì không có chi nhánh và nút Lưu mờ không lời giải thích; chi nhánh đầu tiên đã ngừng thì người mới lặng lẽ bị xếp vào đó
- Mức độ: S2
- Trạng thái: đã sửa ở bản 1.7.3, chọn sẵn chi nhánh đang đứng; bài thử thường trực `e2e/dang-nhap.spec.ts`

### BUG-028: Gõ đúng mã hóa đơn của tháng trước mà danh sách Hóa đơn báo không có, vì đang mở sẵn ở Tháng này
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.7.3, đủ mã thì bỏ qua kỳ (0026 thêm chỉ mục theo mã gốc); bài thử thường trực `test/danh-sach-1-6.test.ts`, `test/du-lieu-lon.test.ts`, `e2e/tim-thay.spec.ts`

### BUG-029: Bấm vào nút chính đang mờ thì app im lặng, không biết còn thiếu ô nào
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.7.3, `web/src/nut-mo.ts` nói còn thiếu gì ở mọi hộp, mọi màn; bài thử thường trực `e2e/nut-mo.spec.ts`, và `e2e/xem-nut.spec.ts` bấm từng nút mờ gặp trên đường đi

### BUG-030: Bấm Giao hàng tận nơi khi đơn đặt chưa mở xong thì hộp giao hàng để trống, không lấy bên giao, mã vận đơn, người nhận của đơn
- Mức độ: S2
- Trạng thái: đã sửa ở bản 1.7.4, phiếu mở xong thì hộp giao hàng tự điền lại theo phiếu, hộp khác đang mở của đơn trước thì đóng; bài thử thường trực `e2e/do-cho.spec.ts`

### BUG-031: Số hóa đơn của nhà cung cấp có dạng PN và 6 số thì gõ đủ số đó ở danh sách Nhập hàng không ra phiếu
- Mức độ: S4
- Trạng thái: đã sửa ở bản 1.7.4, gõ đủ thì tìm cả mã phiếu lẫn số của nhà cung cấp, ở Nhập hàng và Mua dịch vụ; bài thử thường trực `test/danh-sach-1-6.test.ts`

### BUG-032: Đối soát lệch hơn 100 chỗ thì hiện 100 chỗ bất kỳ và ghi là lệch đúng 100 chỗ
- Mức độ: S4
- Trạng thái: đã sửa ở bản 1.7.4, đếm đủ và đưa ra 100 chỗ lệch nhiều nhất; bài thử thường trực `test/an-ninh.test.ts`, `e2e/soat-lan-hai.spec.ts`

### BUG-033: Món có hơn 300 lô hay serial đang còn thì hộp chọn lô bày thiếu mà không nói
- Mức độ: S4
- Trạng thái: đã sửa ở bản 1.7.4, hộp ghi rõ đang bày bao nhiêu trên tổng số và chỉ cách tìm; bài thử thường trực `e2e/soat-lan-hai.spec.ts`, `test/danh-sach-1-6.test.ts`

### BUG-034: Phiếu tạm, khách, nhà cung cấp vừa bị người khác xóa thì câu báo không nói chuyện gì xảy ra
- Mức độ: S4
- Trạng thái: đã sửa ở bản 1.7.4; bài thử thường trực `test/soat-lan-hai.test.ts`. Bài `test/viec-chen-nhau.test.ts` cho hai đến bốn người làm việc khác nhau trên một phiếu cùng lúc, ở 23 cảnh, rồi soát lại sổ

### BUG-035: Màn Bảng giá: vừa đổi sang bảng khác mà gõ giá ngay khi giá của bảng đó chưa về thì số vừa gõ mất, không có câu nào
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.7.5, giá về rồi mới có ô để gõ; bài thử thường trực `e2e/mang-cham.spec.ts`, `test/noi-tra-cuu.test.ts`

### BUG-036: Món còn hơn 2.000 lô trong kho thì hộp chọn lô có thể thiếu lô cũ sắp hết hạn
- Mức độ: S4
- Trạng thái: đã sửa ở bản 1.7.5, lô còn trong kho xếp theo hạn dùng trước khi cắt; bài thử thường trực `test/danh-sach-1-6.test.ts`

### BUG-037: Đang lập phiếu mà hết hạn đăng nhập thì mất phiếu đang gõ, không có câu nào nói vì sao bị đưa ra màn đăng nhập
- Mức độ: S3
- Trạng thái: đã sửa ở bản 1.7.5, đăng nhập lại là làm tiếp; bài thử thường trực `e2e/het-phien.spec.ts`
