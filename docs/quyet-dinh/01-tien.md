# QĐ 01. Tiền là số nguyên đồng, mọi công thức ở một nơi

- **Ngày:** 22/12/2026. **Trạng thái:** đang dùng.
- **Bối cảnh:** số thực của máy tính cộng 0,1 với 0,2 ra 0,30000000000000004. Cộng hàng nghìn hóa đơn thì sổ lệch.
- **Quyết định:** tiền lưu `bigint` (đồng), số lượng `numeric(14,3)`, giá vốn `numeric(20,4)`. Khi tính dùng `BigInt`. Chỉ làm tròn ở hàm `chiaTron` (từ 0,5 trở lên thì tròn ra xa số 0). Mọi công thức nằm trong `shared/tinh.ts`, `shared/khuyen-mai.ts`, `shared/cong.ts`, giao diện và máy chủ dùng chung.
- **Đã cân nhắc:** thư viện thập phân ở giao diện (thêm mã tải về, vẫn phải tự giữ luật làm tròn); tính ở máy chủ rồi trả về từng phím bấm (quầy chậm, mất mạng không bán được).
- **Hệ quả:** thêm công thức mới phải viết vào ba tệp trên. `test/cau-truc.test.ts` chặn phép nhân chia tiền ở nơi khác, `npm run dot-bien` kiểm bài thử có bắt được lỗi không.

## Khuyến mại tặng hàng và voucher bán ra

- **Hàng tặng** là một dòng hàng thật có giá bán và giảm giá bằng đúng thành tiền, nên tiền là 0 mà kho vẫn trừ và giá vốn vẫn tính. Dòng này không nhận phần giảm của hóa đơn, không tích điểm, không tính hoa hồng tiền cố định theo món. Máy chủ tự tính lại khách có được tặng món đó không.
- **Tiền bán voucher** ghi một phiếu thu loại `ban_voucher`, tính vào thu nhập khác ngay ngày bán. Khi khách dùng voucher, doanh thu của hóa đơn đã giảm đúng phần voucher. Vì vậy tiền bán voucher vào lợi nhuận đúng một lần. Đã cân nhắc treo khoản này như nợ khách tới khi dùng: đúng hơn về lý thuyết, nhưng phải thêm một sổ nợ mà mã hết hạn không bao giờ khép.
- **Hủy mã đã bán** thì hủy phiếu thu của cả lần bán đó và mọi mã bán cùng lần. Phiếu này chỉ hủy được ở màn Voucher, để tiền và mã không lệch nhau. Đối soát có mục riêng so tiền từng phiếu với giá bán của các mã.
