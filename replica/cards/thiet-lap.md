# Thẻ tính năng: thiết lập

### T001 Đăng nhập, phiên làm việc, hai lối vào Quản lý và Bán hàng
Ưu tiên: must · mục RT01 AC01 AC02 AC03 TB01 RO01
Kích hoạt: S01 bấm Quản lý | Bán hàng | Enter ở ô mật khẩu
Đường đi: Form -> POST /api/dang-nhap -> nguoi_dung, phien
Quy tắc: R22 quyền kiểm ở máy chủ, không chỉ ẩn nút; phiên hết hạn sau 12 giờ hoặc 30 ngày nếu duy trì; sai 5 lần khóa 5 phút
Trạng thái: trống · đang xử lý · thành công -> trang chọn · sai mật khẩu · tài khoản ngừng · khóa tạm · hết phiên
Tác động: phien thêm 1 dòng · nhat_ky ghi đăng nhập
Ví dụ: sai lần thứ 5 lúc 08:00 -> thử lại được từ 08:05; không có phiên gọi API -> mã 401
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-074 · ASSUMED(D5) thời hạn phiên và khóa tạm

### T029 Chi nhánh: danh sách, chọn chi nhánh đang làm
Ưu tiên: must · mục AC67 RT20 TB24 RO02
Kích hoạt: Ô chi nhánh ở đầu trang | S31
Đường đi: tiêu đề x-chi-nhanh mỗi yêu cầu -> nguoi_dung_chi_nhanh
Quy tắc: R22 máy chủ từ chối chi nhánh không được gán
Trạng thái: một chi nhánh · nhiều chi nhánh · không có quyền
Tác động: chi_nhanh · nhat_ky
Ví dụ: người dùng gán chi nhánh 1 gọi chi nhánh 2 -> mã 403
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục P13, KV-062

### T030 Bảng danh sách chung: phân trang, sắp xếp, xuất file
Ưu tiên: must · mục AC68 AC69 AC70 IO04
Kích hoạt: mọi trang danh sách
Đường đi: thành phần Bang -> API danh sách có trang, co
Quy tắc: 15, 30, 50, 100 dòng; hiện 'a – b trong N'; đổi trang giữ bộ lọc; dòng tổng trên toàn kết quả
Trạng thái: trống · đang tải · có dữ liệu · lỗi tải
Tác động: file CSV UTF-8 có BOM
Ví dụ: 31 dòng, 15 mỗi trang -> trang 3 hiện '31 – 31 trong 31'
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-021, KV-040

### T031 Người dùng, vai trò, phân quyền
Ưu tiên: should · mục RT21 RT22 AC71 RO03
Kích hoạt: S30
Đường đi: GET | POST | PUT /api/nguoi-dung, /api/vai-tro -> nguoi_dung, vai_tro
Quy tắc: R22; vai trò Chủ cửa hàng luôn đủ quyền, không sửa được; không tự khóa chính mình; mật khẩu từ 8 ký tự
Trạng thái: trống · đang lưu · tên trùng · mật khẩu ngắn
Tác động: nguoi_dung, vai_tro · nhat_ky · phiên cũ bị đóng khi đổi mật khẩu
Ví dụ: thu ngân không có gia_von.xem -> API hàng hóa không trả trường gia_von; mật khẩu 7 ký tự -> mã 400
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-071 · ASSUMED(D6) bốn vai trò mẫu

### T038 Thiết lập cửa hàng
Ưu tiên: should · mục RT29 ST01 ST02 ST03
Kích hoạt: S29
Đường đi: GET | PUT /api/thiet-lap -> thiet_lap
Quy tắc: chỉ quyền thiet_lap.sua; đổi có hiệu lực ngay ở giao dịch sau
Trạng thái: mặc định · đã sửa · không có quyền
Tác động: thiet_lap · nhat_ky
Ví dụ: tắt cho_ban_am: tồn 1 bán 2 -> chặn; bật -> bán được, tồn −1
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-070

### T042 Lịch sử thao tác
Ưu tiên: should · mục RT32 TB28
Kích hoạt: S32
Đường đi: mọi lệnh ghi -> nhat_ky
Quy tắc: viết thành câu; không sửa, không xóa được
Trạng thái: trống · có dữ liệu
Tác động: nhat_ky
Ví dụ: hủy HD000005 -> 'Hủy hóa đơn HD000005, 100.000 đ'
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-073

### T043 Nhân viên: chấm công, bảng lương, hoa hồng
Ưu tiên: should · mục RT33 RT34 TB29
Kích hoạt: S33
Đường đi: POST /api/luong -> phieu_luong, phieu_quy
Quy tắc: lương = công × mức + hoa hồng − tạm ứng; trả lương = phiếu chi
Trạng thái: trống · nháp · đã chốt · đã trả
Tác động: phieu_luong · quỹ khi trả
Ví dụ: 26 công × 250.000 + hoa hồng 300.000 − ứng 1.000.000 = 5.800.000
Bằng chứng: INFERRED(m) menu Nhân viên, mục KV-039

### T045 Mẫu in tùy chỉnh theo loại chứng từ
Ưu tiên: should · mục RT36 IO08
Kích hoạt: S35
Đường đi: PUT /api/mau-in -> mau_in
Quy tắc: mẫu gồm khổ giấy, cỡ chữ, tiêu đề, chữ đầu và cuối phiếu, các mục bật tắt; chữ in ra đúng như gõ, không nhận mã HTML (D11); mỗi loại có một mẫu mặc định
Trạng thái: mặc định · đã sửa
Tác động: mau_in
Ví dụ: 2 mẫu cho hóa đơn, chọn mẫu 2 khi in -> in mẫu 2
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-072

### T051 Vai trò tự đặt, phân quyền từng việc
Ưu tiên: should · mục RT38 RL30
Kích hoạt: S39 nút Thêm vai trò
Đường đi: /api/vai-tro -> vai_tro
Quy tắc: vai trò đang có người giữ thì không xóa; chủ cửa hàng luôn đủ quyền; không ai cấp được quyền mình không có
Trạng thái: danh sách · đang sửa · đã lưu
Tác động: vai_tro, nhật ký
Ví dụ: sao vai trò thu ngân 7 quyền, thêm 1 quyền hủy -> 8 quyền, người giữ vai trò này hủy được phiếu
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-thiet-lap/quan-ly-nguoi-dung/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T052 Người dùng có vai trò khác nhau ở từng chi nhánh, giờ được vào
Ưu tiên: should · mục RT39 TB31
Kích hoạt: S39 nút Thêm người dùng
Đường đi: /api/nguoi-dung -> nguoi_dung, nguoi_dung_chi_nhanh
Quy tắc: vai trò ở chi nhánh thắng vai trò chung; ngoài giờ được vào thì chặn; người đã có phiếu thì ngừng, không xóa
Trạng thái: đang dùng · đã ngừng
Tác động: phiên đăng nhập bị thu hồi khi ngừng
Ví dụ: 1 người giữ 2 vai trò: thu ngân ở chi nhánh 1, thủ kho ở chi nhánh 2 -> ở chi nhánh 2 không bán được
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-thiet-lap/quan-ly-chi-nhanh/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T053 Khóa sổ theo chi nhánh
Ưu tiên: should · mục RT40 RL31
Kích hoạt: S40 nút Khóa
Đường đi: PUT /api/chi-nhanh/:id/khoa-so -> chi_nhanh
Quy tắc: chỉ chủ cửa hàng khóa và mở; chỉ khóa các ngày trước hôm nay
Trạng thái: chưa khóa · đang khóa
Tác động: chặn hủy chứng từ, phiếu quỹ, chấm công trong kỳ đã khóa
Ví dụ: khóa đến 21/12 -> hủy hóa đơn ngày 20/12 bị chặn
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-thiet-lap/thiet-lap-cua-hang/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T054 Cách bán: hạn trả hàng, xác nhận trước khi bán, hạn mức nợ
Ưu tiên: should · mục ST05 RL32
Kích hoạt: S41 nút Lưu thiết lập
Đường đi: PUT /api/thiet-lap -> thiet_lap
Quy tắc: quá hạn trả thì cần người có quyền hủy chứng từ; nợ cũ + nợ mới không vượt hạn mức
Trạng thái: đang sửa · đã lưu
Tác động: chặn bán nợ, chặn trả hàng
Ví dụ: hạn mức 100.000, đang nợ 80.000, mua nợ thêm 30.000 -> bị chặn
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-khach-hang/nhom-khach-hang/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T055 Bật, tắt từng tính năng để màn hình gọn
Ưu tiên: could · mục RT41
Kích hoạt: S41 ô đánh dấu
Đường đi: PUT /api/thiet-lap -> thiet_lap
Quy tắc: tắt chỉ ẩn menu, số liệu cũ còn nguyên
Trạng thái: bật · tắt
Tác động: menu
Ví dụ: tắt Giao hàng -> menu Đơn hàng không còn mục Giao hàng
Bằng chứng: INFERRED(m) phần thiết lập cửa hàng của app gốc có bật tắt tính năng
