# Thẻ tính năng: báo cáo

### T025 Tổng quan trong ngày
Ưu tiên: must · mục RT16 TB22 AC64 TB23
Kích hoạt: S20 mở trang quản lý
Đường đi: GET /api/bao-cao/tong-quan -> v_ban_hang, nhat_ky
Quy tắc: R18 doanh thu thuần = bán − trả − đảo do hủy, tính theo ngày giờ Việt Nam
Trạng thái: chưa có bán · có dữ liệu
Tác động: chỉ đọc
Ví dụ: hôm nay bán 142.560, trả 11.875 -> thuần 130.685
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-042

### T026 Báo cáo cuối ngày
Ưu tiên: must · mục RT17 AC65
Kích hoạt: S21 | S02 menu Báo cáo cuối ngày
Đường đi: GET /api/bao-cao/cuoi-ngay -> v_ban_hang, phieu_quy
Quy tắc: R18, R15; tách theo phương thức thanh toán; người không có quyền bao_cao.xem chỉ thấy phần của mình
Trạng thái: không giao dịch · có giao dịch · chỉ của mình
Tác động: chỉ đọc, in được
Ví dụ: tiền mặt 42.560 + chuyển khoản 100.000 = thực thu 142.560
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-064

### T027 Báo cáo bán hàng và lợi nhuận
Ưu tiên: must · mục RT18 AC66 RL21
Kích hoạt: S22 chọn kỳ và cách xem
Đường đi: GET /api/bao-cao/ban-hang -> v_ban_hang
Quy tắc: R18 lợi nhuận = doanh thu thuần − giá vốn hàng bán + giá vốn hàng trả; cần quyền gia_von.xem
Trạng thái: trống · có dữ liệu · thiếu quyền giá vốn
Tác động: chỉ đọc
Ví dụ: thuần 42.560, giá vốn 30.000 -> lãi 12.560, tỉ suất 29,5%
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-065, KV-066

### T028 Báo cáo kho: xuất nhập tồn, giá trị kho
Ưu tiên: must · mục RT19 RL22
Kích hoạt: S23 chọn kỳ
Đường đi: GET /api/bao-cao/kho -> the_kho, ton_kho
Quy tắc: tồn cuối = tồn đầu + nhập − xuất, đúng cho SL và giá trị; giá trị cuối kỳ hiện tại = ton_kho.gia_tri
Trạng thái: trống · có dữ liệu
Tác động: chỉ đọc
Ví dụ: đầu 10, nhập 5, xuất 4 -> cuối 11
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-066

### T037 Báo cáo đối tác, nhân viên, kết quả kinh doanh
Ưu tiên: should · mục RT27 RT28 RL25
Kích hoạt: S27 chọn loại và kỳ
Đường đi: GET /api/bao-cao/cong-no, /tai-chinh -> so_no, v_ban_hang, phieu_quy
Quy tắc: nợ cuối = nợ đầu + phát sinh − đã trả; lợi nhuận = lãi gộp − xuất hủy − chi phí hạch toán + thu hạch toán
Trạng thái: trống · có dữ liệu
Tác động: chỉ đọc
Ví dụ: lãi gộp 12.560 − hủy 2.000 − chi 5.000 = 5.560
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-067, KV-068

