# Thành phần

Màu lấy từ `tokens.json`, chép sang `web/src/app.css` dạng biến; test `test/giao-dien.test.ts` giữ hai nơi khớp nhau. Không dùng mã màu thô trong thành phần.
Khác app gốc: thanh trên màu thông đậm, nút thanh toán vàng, font Be Vietnam Pro, icon Lucide.

- Nút: chính, phụ, nguy hiểm, trong suốt, thanh toán · cao 36px, quầy 48px · focus viền 2px accent · đang xử lý giữ nhãn, khóa bấm · S02 đến S32
- Ô số (tiền, SL): canh phải, chữ số cùng độ rộng, dấu chấm phân nghìn, dấu phẩy số lẻ · chọn hết khi focus · mọi form
- Ô tìm hàng: gợi ý có tồn và giá, mũi tên lên xuống, Enter chọn, Esc đóng · S02 S10 S12 S13 S14
- Bảng: trống, đang tải, lỗi; dòng tổng đầu bảng; bấm dòng mở chi tiết ngay dưới; 15, 30, 50, 100 dòng · mọi danh sách
- Hộp thoại: thẻ dialog của trình duyệt, Esc đóng, focus vào ô đầu · mọi nơi
- Báo tin: góc dưới, tự tắt sau 4 giây, lỗi thì 8 giây
