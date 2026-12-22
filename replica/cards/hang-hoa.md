# Thẻ tính năng: hàng hóa

### T012 Danh sách hàng hóa: cột, bộ lọc, tổng tồn
Ưu tiên: must · mục RT05 AC35 TB07 AC36
Kích hoạt: S05 mở menu Hàng hóa
Đường đi: GET /api/hang-hoa -> hang_hoa, don_vi_tinh, ton_kho
Quy tắc: mới tạo lên đầu; dòng tổng tính trên toàn bộ kết quả lọc; giá vốn chỉ trả khi có quyền gia_von.xem; hàng đã có giao dịch không xóa hẳn, chỉ ngừng
Trạng thái: trống · có dữ liệu · không khớp bộ lọc · thiếu quyền giá vốn
Tác động: ngừng: hang_hoa.hoat_dong = false
Ví dụ: lọc Dưới định mức: tồn 3, định mức 5 -> hiện; tồn 5 -> không hiện
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-019 đến KV-022

### T013 Thêm và sửa hàng: đơn vị quy đổi, mã vạch, tồn đầu, nhóm
Ưu tiên: must · mục RT06 AC37 AC38 AC39 AC40 TB08 TB09 TB10 RL14
Kích hoạt: S05 nút Thêm hàng | nút Sửa | nút Sao chép
Đường đi: Form -> POST | PUT /api/hang-hoa -> hang_hoa, don_vi_tinh, the_kho nếu có tồn đầu
Quy tắc: mã để trống thì sinh SP000001; mã và mã vạch không trùng; quy đổi > 1 cho đơn vị phụ; tồn đầu ghi thẻ kho loại dau_ky, không ghi đè số tồn; đã có giao dịch thì không đổi quy đổi
Trạng thái: trống · đang lưu · mã trùng · mã vạch trùng · tên trống
Tác động: hang_hoa, don_vi_tinh · ton_kho và the_kho khi có tồn đầu · nhat_ky
Ví dụ: tồn đầu 10 giá vốn 9.000 -> thẻ kho +10, giá trị 90.000
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-023 đến KV-025

### T014 Thẻ kho và tồn theo chi nhánh
Ưu tiên: must · mục AC41 AC42 AC43
Kích hoạt: S05 mở chi tiết hàng, tab Thẻ kho | Tồn kho
Đường đi: GET /api/hang-hoa/:id/the-kho -> the_kho, ton_kho
Quy tắc: tồn cuối mỗi dòng = tồn cuối dòng trước + SL; tổng thẻ kho = tồn hiện tại
Trạng thái: trống · có dữ liệu
Tác động: chỉ đọc
Ví dụ: +10, −3, −2 -> tồn cuối 10, 7, 5; ton_kho = 5
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-030, KV-031

### T017 Kiểm kho và cân bằng
Ưu tiên: must · mục RT10 AC48 AC49 TB14 RL17
Kích hoạt: S12 nút Kiểm kho
Đường đi: Form -> POST /api/kiem-kho -> chung_tu (KK), ton_kho, the_kho
Quy tắc: R12 lệch = thực tế − tồn lúc đếm, cộng lệch vào tồn hiện tại; hàng không có trong phiếu giữ nguyên; giá vốn không đổi
Trạng thái: trống · phiếu tạm · khớp · lệch · đã cân bằng
Tác động: tồn ± lệch · the_kho 1 dòng cho dòng lệch
Ví dụ: tồn lúc đếm 10, đếm 8, trong lúc đó bán 1 (còn 9) -> cân bằng −2 -> còn 7
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-058 · R12 theo QĐ-05

### T018 Chuyển hàng giữa chi nhánh
Ưu tiên: must · mục RT11 AC50 AC51 TB15 RL18
Kích hoạt: S13 nút Chuyển hàng | nút Nhận hàng
Đường đi: POST /api/chuyen-hang, POST /api/chuyen-hang/:id/nhan -> chung_tu (CH), ton_kho hai nơi, the_kho
Quy tắc: R13 gửi: trừ kho gửi theo giá vốn; nhận: cộng kho nhận đúng SL và giá trị đã gửi; nhận đúng số trên phiếu; hủy khi đang chuyển thì trả lại kho gửi
Trạng thái: phiếu tạm · đang chuyển · đã nhận · đã hủy · tồn không đủ · không có quyền ở chi nhánh nhận
Tác động: the_kho 2 dòng (đi, đến)
Ví dụ: gửi 4 giá vốn 10.000 -> kho gửi −40.000; kho nhận có 4 giá 12.000 -> giá vốn mới 11.000
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-062 · R13 theo QĐ-04

### T019 Xuất hủy và xuất dùng nội bộ
Ưu tiên: must · mục RT12 AC52 TB16
Kích hoạt: S14 nút Xuất hủy
Đường đi: Form -> POST /api/xuat-huy -> chung_tu (XH), ton_kho, the_kho
Quy tắc: R06 tồn phải đủ; giá trị hủy = SL × giá vốn; bắt buộc lý do; cần quyền kho.xuat_huy
Trạng thái: trống · phiếu tạm · hoàn thành · thiếu lý do · tồn không đủ
Tác động: tồn −SL · báo cáo tài chính ghi chi phí
Ví dụ: hủy 2 giá vốn 10.000 -> giá trị 20.000
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-059

### T032 Bảng giá riêng, chọn bảng giá khi bán
Ưu tiên: should · mục RT23 AC72 TB25 RL23
Kích hoạt: S07 | S02 ô Bảng giá
Đường đi: GET | PUT /api/bang-gia -> bang_gia, bang_gia_dong
Quy tắc: R21 có giá trong bảng thì lấy, không có thì lấy giá bán chung; đổi bảng giá thì giá các dòng chưa sửa tay đổi theo
Trạng thái: chỉ bảng chung · nhiều bảng
Tác động: bang_gia_dong · chung_tu.bang_gia_id
Ví dụ: giá chung 12.500, bảng Sỉ 11.000 -> chọn Sỉ còn 11.000; hàng không có trong Sỉ giữ 7.300
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-055

### T033 Nhập và xuất hàng hóa bằng file Excel
Ưu tiên: should · mục IO05 IO06
Kích hoạt: S05 nút Nhập file | Xuất file
Đường đi: file -> POST /api/hang-hoa/nhap-file -> hang_hoa, don_vi_tinh, the_kho
Quy tắc: xem trước, báo lỗi từng dòng, có dòng lỗi thì không ghi gì; trùng mã thì cập nhật tên và giá, không đụng tồn
Trạng thái: chưa chọn file · xem trước · có lỗi · đã nhập
Tác động: hang_hoa · the_kho loại dau_ky cho hàng mới
Ví dụ: file 3 dòng, dòng 2 giá 'abc' -> báo lỗi dòng 2, ghi 0 hàng
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-054 · ASSUMED(D7) không cho file ghi đè tồn

### T034 In tem mã vạch
Ưu tiên: should · mục RT24 IO07
Kích hoạt: S24 | S05 nút In tem
Đường đi: danh sách hàng và SL -> trang in, mã vạch vẽ bằng SVG
Quy tắc: mã vạch Code 128 từ mã vạch hoặc mã hàng; số tem = SL nhập
Trạng thái: trống · xem trước · in
Tác động: không đổi dữ liệu
Ví dụ: 3 hàng × 4 tem khổ 3 nhãn -> 12 tem, 4 hàng giấy
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-056

