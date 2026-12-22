# Thẻ tính năng: bán hàng

### T002 Tìm hàng tại quầy: tên không dấu, mã, quét mã vạch, hiện tồn và giá
Ưu tiên: must · mục RT02 AC04 AC05 AC06 AC07 TB02 RL01
Kích hoạt: S02 gõ ở ô tìm | F3 | máy quét gõ mã rồi Enter | bấm ô hàng ở lưới
Đường đi: Ô tìm -> GET /api/hang-hoa/tim -> don_vi_tinh, hang_hoa, ton_kho
Quy tắc: R20 so khớp không dấu, mọi từ phải có mặt; mã hoặc mã vạch trùng khít xếp đầu; Enter chọn dòng đầu; hàng đã có trong giỏ thì cộng 1
Trạng thái: trống · đang tìm · có kết quả · không thấy · mất mạng
Tác động: giỏ thêm dòng hoặc SL +1, con trỏ về ô tìm
Ví dụ: gõ 'phan ure' ra 'Phân Urê 46%'; quét 8938000000011 hai lần -> 1 dòng SL 2
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-004, KV-005 · INFERRED(h) cộng dồn SL

### T003 Giỏ hàng: số lượng, đơn vị, giá, giảm giá dòng, ghi chú dòng
Ưu tiên: must · mục AC08 AC09 AC10 AC11 AC12 AC13 RL02 RL03
Kích hoạt: S02 bấm trên dòng | phím mũi tên lên xuống đổi SL
Đường đi: Giỏ (trình duyệt) -> tinhHoaDon trong shared/tinh.ts, máy chủ tính lại
Quy tắc: R01 thành tiền = làm tròn(SL × đơn giá) − giảm dòng, nửa đồng làm tròn lên; R11 trừ tồn = SL × quy đổi; giảm dòng không vượt thành tiền
Trạng thái: trống · có dòng · SL 0 bị chặn · giảm vượt thành tiền bị chặn · không có quyền giảm giá
Tác động: chỉ đổi giỏ nháp, chưa chạm cơ sở dữ liệu
Ví dụ: 1,5 × 12.333 = 18.499,5 -> 18.500; giảm 10% -> 1.850 -> còn 16.650; bán 2 thùng quy đổi 24 -> tồn −48
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-007 đến KV-010 · INFERRED(h) làm tròn (chủ dự án đã chốt QĐ cũ)

### T004 Nhiều hóa đơn cùng lúc, giữ khi tải lại trang
Ưu tiên: must · mục AC14 IO01
Kích hoạt: S02 nút + | F1
Đường đi: Trạng thái tab -> localStorage của trình duyệt
Quy tắc: mỗi tab một khóa lập riêng (R16); đóng tab đang có hàng phải hỏi lại
Trạng thái: một tab · nhiều tab · khôi phục sau tải lại
Tác động: localStorage đổi, máy chủ không đổi
Ví dụ: mở 3 tab, tải lại trang -> còn đủ 3 tab và 3 giỏ
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục P7

### T005 Tìm và thêm nhanh khách tại quầy
Ưu tiên: must · mục AC15 AC16 TB03
Kích hoạt: S02 ô khách | F4
Đường đi: Ô khách -> GET /api/doi-tac, POST /api/doi-tac -> doi_tac
Quy tắc: R20 tìm không dấu theo tên, mã, SĐT; SĐT không trùng trong một chi nhánh; bỏ trống = khách lẻ
Trạng thái: khách lẻ · đang tìm · đã chọn (hiện nợ) · SĐT trùng
Tác động: doi_tac thêm dòng khi tạo mới
Ví dụ: gõ 0912 ra khách có SĐT 0912000001; tạo trùng SĐT -> báo lỗi 409
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục P4 · ASSUMED(D3) khách riêng từng chi nhánh theo QĐ-09

### T006 Giảm giá cả hóa đơn và thu khác
Ưu tiên: must · mục AC17 AC18 RL04 RL05
Kích hoạt: S02 bấm số giảm giá | F6
Đường đi: Giỏ -> tinhHoaDon -> POST /api/ban-hang
Quy tắc: R02 tổng = Σ thành tiền − giảm hóa đơn + thu khác; R03 giảm hóa đơn chia xuống dòng theo tỉ lệ, phần dư dồn dòng cuối có giá trị > 0; giảm giá cần quyền ban.giam_gia
Trạng thái: không giảm · giảm đ · giảm % · vượt tổng bị chặn · không có quyền
Tác động: chung_tu.giam_gia, chung_tu_dong.giam_phan_bo
Ví dụ: dòng 100.000, 50.000, 50.000 giảm 10.001 -> 5.001, 2.500, 2.500 (tổng đúng 10.001)
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-014, P8

### T007 Thanh toán: nhiều phương thức, tiền thừa, ghi nợ
Ưu tiên: must · mục AC19 AC20 AC21 AC22 RL06 RL07 RL08 RL09 TB04 TB05
Kích hoạt: S02 nút Thanh toán | F9
Đường đi: Giỏ -> POST /api/ban-hang -> chung_tu, chung_tu_dong, ton_kho, the_kho, phieu_quy, so_no (một giao dịch)
Quy tắc: R04 thừa = khách đưa − tổng, chỉ tiền mặt được đưa dư, sổ quỹ ghi số thực thu; R05 khách lẻ phải trả đủ; R06 tồn sau bán ≥ 0 trừ khi bật cho_ban_am; R16 cùng khóa lập gửi lại -> trả hóa đơn cũ
Trạng thái: trống · đang xử lý · thành công -> in · hết hàng · khách lẻ thiếu tiền · mất mạng giữ nháp · không có quyền
Tác động: ton_kho −SL · the_kho 1 dòng mỗi hàng · phieu_quy mỗi phương thức 1 dòng · so_no +còn nợ · nhat_ky
Ví dụ: 3×12.500 + 1×7.300 = 44.800, giảm 5% = 2.240 -> 42.560; khách đưa 50.000 -> thừa 7.440, quỹ +42.560
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-013, P5 · R05, R06 theo QĐ-13, QĐ-03 chủ dự án đã chốt

### T008 Phím tắt màn bán hàng
Ưu tiên: must · mục AC23 AC24
Kích hoạt: S02 các phím F
Đường đi: Bắt phím ở trang bán hàng
Quy tắc: F1 hóa đơn mới; F2 bật tắt in tự động; F3 tìm hàng; F4 khách; F6 giảm giá; F8 khách đưa; F9 thanh toán; F11 toàn màn hình
Trạng thái: hoạt động · bị bỏ qua khi hộp thoại mở
Tác động: không chạm cơ sở dữ liệu
Ví dụ: bán 1 hàng tiền mặt đủ: F3, gõ, Enter, F9 = 4 thao tác
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-011, P6

### T009 In hóa đơn K80 và A5, in tạm tính, in lại
Ưu tiên: must · mục IO02 AC25 AC26
Kích hoạt: S02 sau thanh toán khi bật in tự động | nút In tạm tính | S03 nút In lại
Đường đi: chung_tu -> trang /in/:id -> hộp in của trình duyệt
Quy tắc: in đúng số đã lưu, không tính lại; tạm tính ghi rõ chưa thanh toán; khổ giấy lấy từ thiết lập
Trạng thái: K80 · A5 · tạm tính · hóa đơn đã hủy có chữ ĐÃ HỦY
Tác động: không đổi dữ liệu
Ví dụ: hóa đơn 42.560, đưa 50.000 -> in đủ 3 số 42.560, 50.000, 7.440
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-015, KV-072

### T010 Trả hàng theo hóa đơn, trả nhanh, phí trả
Ưu tiên: must · mục RT03 AC27 AC28 AC29 RL10 RL11 TB06
Kích hoạt: S03 nút Trả hàng | S04 nút Trả nhanh
Đường đi: Form trả -> POST /api/tra-hang -> chung_tu (TH), ton_kho, the_kho, phieu_quy, so_no
Quy tắc: R09 SL trả ≤ đã mua − đã trả, đơn giá hoàn = giá sau mọi giảm giá, tiền hoàn = Σ − phí trả; R10 khách còn nợ thì trừ nợ trước, phần còn lại mới chi tiền; hàng vào lại theo giá vốn lúc bán; trả nhanh cần quyền tra_hang.nhanh
Trạng thái: chọn hóa đơn · trả một phần · trả hết · quá số đã mua · hóa đơn đã hủy
Tác động: tồn +SL · quỹ −tiền hoàn · nợ khách −phần trừ nợ · so_da_tra ở dòng gốc
Ví dụ: mua 3 giá sau giảm 11.875, trả 1, phí 875 -> 11.000; khách nợ 6.000 -> trừ nợ 6.000, chi tiền 5.000
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-016, KV-060 · R10 theo quyết định cũ của chủ dự án

### T035 Đặt hàng và đặt cọc
Ưu tiên: should · mục RT25 AC73 AC74 TB26 RL24
Kích hoạt: S02 nút Đặt hàng | S25 nút Tạo hóa đơn
Đường đi: POST /api/dat-hang -> chung_tu (DH), phieu_quy; tạo hóa đơn = POST /api/ban-hang kèm don_dat_id
Quy tắc: đơn đặt không trừ tồn; khách lẻ không đặt cọc; cọc tự trừ vào hóa đơn đầu tiên; giao không vượt số đặt; hủy đơn thì hoàn cọc
Trạng thái: phiếu tạm · giao một phần · hoàn thành · đã hủy
Tác động: quỹ +cọc · khi giao: hóa đơn ghi đã trả bằng cọc
Ví dụ: đơn 100.000 cọc 30.000 -> hóa đơn còn phải thu 70.000
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-018, KV-063 · cọc theo QĐ-06

### T036 Ca làm việc: mở ca, kết ca
Ưu tiên: should · mục AC75 RT26 TB27
Kích hoạt: S02 nút Ca
Đường đi: POST /api/ca, POST /api/ca/:id/ket -> ca_lam
Quy tắc: tiền phải có = đầu ca + thu tiền mặt − chi tiền mặt trong ca; lệch ≠ 0 bắt buộc lý do; mặc định không bắt mở ca
Trạng thái: tắt · chưa mở · đang mở · đã kết
Tác động: ca_lam
Ví dụ: đầu ca 500.000 + thu 42.560 = 542.560, đếm 540.000 -> lệch −2.560
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-017, P12

### T039 Bán khi mất mạng rồi gửi sau
Ưu tiên: should · mục JB01 AC76
Kích hoạt: S02 khi mất kết nối
Đường đi: hóa đơn -> hàng đợi trong trình duyệt -> POST /api/ban-hang kèm cờ offline khi có mạng
Quy tắc: hóa đơn đã bán offline luôn được nhận, tồn âm thì cảnh báo; R16 gửi lại không nhân đôi
Trạng thái: có mạng · mất mạng · đang gửi · còn chờ
Tác động: như bán hàng, thêm cờ offline
Ví dụ: bán 2 hóa đơn lúc mất mạng, có mạng gửi 2 lần -> vẫn đúng 2 hóa đơn
Bằng chứng: INFERRED(m) tài liệu công khai · theo QĐ-03 chủ dự án đã chốt

### T040 Khuyến mại và voucher
Ưu tiên: should · mục RT30 RT31 RL26
Kích hoạt: S28 | tự áp ở S02
Đường đi: shared/tinh.ts -> chung_tu_dong
Quy tắc: một dòng nhận tối đa một khuyến mại, lấy mức lợi nhất cho khách; voucher dùng một lần
Trạng thái: không có · đang chạy · hết hạn · đã dùng
Tác động: chung_tu, voucher
Ví dụ: hóa đơn từ 200.000 giảm 5%: 200.000 -> 10.000; 199.999 -> 0
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-014 · ASSUMED(D8) không cộng dồn

### T065 Đổi hàng một bước
Ưu tiên: should · mục AC80 RL40
Kích hoạt: S03 nút Đổi hàng | S02 menu Đổi hàng
Đường đi: POST /api/doi-hang -> phiếu trả và hóa đơn mới trong một giao dịch
Quy tắc: một phương thức tiền cho cả hai phiếu; gửi lại không ghi hai lần
Trạng thái: khách trả thêm · trả lại khách · bằng nhau
Tác động: kho, quỹ, nợ, điểm
Ví dụ: trả áo 100.000, lấy áo 150.000 -> khách trả thêm 50.000
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-tra-hang/tra-hang/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T067 Bảo hành, bảo trì, phiếu sửa chữa
Ưu tiên: should · mục RT51 RT52 TB36
Kích hoạt: S49 nút Nhận sửa
Đường đi: /api/bao-hanh, /api/sua-chua -> sua_chua, phieu_quy
Quy tắc: hạn bảo hành tính từ ngày bán theo số tháng ghi trên hóa đơn; trả máy có phí thì tự lập phiếu thu
Trạng thái: mới nhận · đang sửa · sửa xong · đã trả · hủy
Tác động: phieu_quy
Ví dụ: bán 22/12/2026, bảo hành 12 tháng -> hết 22/12/2027
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-hang-hoa/bao-hanh-bao-tri/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T070 Trả bằng điểm
Ưu tiên: should · mục AC82 RL44
Kích hoạt: S02 ô Trả bằng điểm
Đường đi: POST /api/ban-hang -> so_diem
Quy tắc: không dùng quá số điểm khách có, không quá tiền còn lại; hủy hóa đơn thì trả lại điểm
Trạng thái: chưa bật · khách không có điểm · đang dùng
Tác động: so_diem, giảm giá hóa đơn
Ví dụ: 10 điểm × 1.000 = 10.000
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-tich-diem/tich-diem/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T071 Mã QR chuyển khoản đúng số tiền
Ưu tiên: should · mục AC83 IO11
Kích hoạt: S02 nút Hiện mã QR
Đường đi: shared/viet-qr.ts, không gọi dịch vụ ngoài
Quy tắc: số tiền bằng phần khách chuyển khoản; bản in dùng phần khách còn thiếu
Trạng thái: chưa khai tài khoản · đang hiện
Tác động: không ghi sổ
Ví dụ: khách còn thiếu 357.000 -> mã QR mang số 357.000
Bằng chứng: INFERRED(m) · chuẩn EMVCo và VietQR công khai · giải mã lại ảnh QR đã khớp
