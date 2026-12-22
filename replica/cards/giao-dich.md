# Thẻ tính năng: giao dịch

### T011 Danh sách hóa đơn: lọc, chi tiết, hủy, sửa, sao chép
Ưu tiên: must · mục RT04 AC30 AC31 AC32 AC33 AC34 IO03 RL12 RL13
Kích hoạt: S03 bấm dòng | nút Hủy | Chỉnh sửa | Sao chép
Đường đi: GET /api/chung-tu, POST /api/chung-tu/:id/huy; sửa = POST /api/ban-hang kèm thay_cho
Quy tắc: R08 hủy ghi đảo tồn, quỹ, nợ tại thời điểm hủy, ngày gốc giữ nguyên; có phiếu trả thì chặn hủy; R23 sửa = hủy bản cũ + tạo bản mới mã thêm .01 trong một giao dịch; hủy cần quyền chung_tu.huy
Trạng thái: trống · có dữ liệu · đã hủy · đã có trả hàng · không có quyền
Tác động: the_kho, phieu_quy, so_no thêm dòng đảo · nhat_ky
Ví dụ: hủy HD000005 bán hôm qua 100.000 -> doanh thu hôm qua giữ 100.000, hôm nay −100.000; sửa -> HD000005.01
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-026 đến KV-028, KV-043 · R08 theo QĐ-11

### T015 Nhập hàng: phiếu tạm, chi phí, giảm giá, trả tiền NCC
Ưu tiên: must · mục RT07 RT08 AC44 AC45 AC46 TB11 TB12 RL15 RL16
Kích hoạt: S09 nút Nhập hàng
Đường đi: Form -> POST /api/nhap-hang -> chung_tu (PN), ton_kho, the_kho, phieu_quy, so_no
Quy tắc: R07 giá vốn mới = (giá trị tồn + giá trị nhập) / (tồn + SL nhập), giữ 4 số lẻ, tồn ≤ 0 thì lấy giá nhập; R17 giá trị nhập = thành tiền − giảm phân bổ + chi phí phân bổ; phiếu tạm không đụng tồn
Trạng thái: trống · phiếu tạm · hoàn thành · đã hủy · hủy bị chặn vì hàng đã bán
Tác động: tồn +SL · giá vốn đổi · quỹ −đã trả · nợ NCC +còn thiếu
Ví dụ: tồn 10 giá 9.000, nhập 5 giá 12.000 -> (90.000 + 60.000)/15 = 10.000; trả 40.000 -> nợ NCC 20.000
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-032 đến KV-034 · R07 theo QĐ-01

### T016 Trả hàng nhập cho nhà cung cấp
Ưu tiên: must · mục RT09 AC47 TB13
Kích hoạt: S09 nút Trả hàng nhập trên phiếu
Đường đi: Form -> POST /api/tra-nhap -> chung_tu (TN), ton_kho, the_kho, phieu_quy, so_no
Quy tắc: SL trả ≤ đã nhập − đã trả; R06 tồn phải đủ; tiền trả tính theo giá nhập sau giảm; trừ nợ NCC trước, dư mới thu tiền; xuất kho theo giá vốn hiện tại
Trạng thái: trả một phần · trả hết · quá số đã nhập · tồn không đủ
Tác động: tồn −SL · nợ NCC −phần trừ nợ · quỹ +tiền nhận lại
Ví dụ: nhập 5 giá 12.000 nợ 20.000, trả 2 = 24.000 -> nợ về 0, thu 4.000
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-061

### T044 Đặt hàng nhập gửi nhà cung cấp
Ưu tiên: should · mục RT35 TB30
Kích hoạt: S34
Đường đi: POST /api/dat-nhap -> chung_tu (DN)
Quy tắc: không đụng tồn, nợ; tạo phiếu nhập từ phiếu đặt lấy số còn thiếu
Trạng thái: phiếu tạm · đã xác nhận · nhập một phần · hoàn thành
Tác động: chung_tu
Ví dụ: đặt 10, đã nhập 6 -> phiếu nhập mới gợi ý 4
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-038, KV-052

### T066 Giao hàng, thu hộ, đối tác giao hàng
Ưu tiên: should · mục RT49 RT50 TB35 RL41
Kích hoạt: S02 nút Giao hàng tận nơi | S48
Đường đi: /api/giao-hang -> giao_hang, so_no
Quy tắc: giao xong thì nợ khách chuyển sang bên giao, phí ghi là khoản phải trả
Trạng thái: chờ giao · đang giao · đã giao · đang hoàn · đã hoàn
Tác động: so_no hai bên, phiếu thu khi quyết toán
Ví dụ: thu hộ 200.000, phí 30.000 -> bên giao nợ cửa hàng 170.000
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-giao-van/quan-ly-doi-tac-giao-hang/ · bố cục và con số cụ thể ASSUMED, tự thiết kế
