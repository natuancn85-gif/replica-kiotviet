# Thẻ tính năng: đối tác

### T020 Khách hàng: danh sách, lọc, thêm sửa
Ưu tiên: must · mục RT13 AC53 AC54 TB17
Kích hoạt: S15 mở menu Khách hàng
Đường đi: GET | POST | PUT /api/doi-tac -> doi_tac
Quy tắc: mã trống sinh KH000001; SĐT không trùng trong chi nhánh; mới tạo lên đầu; khách còn nợ hoặc có chứng từ thì không xóa
Trạng thái: trống · có dữ liệu · SĐT trùng
Tác động: doi_tac · nhat_ky
Ví dụ: lọc nợ từ 1.000.000: khách nợ 999.999 không hiện, 1.000.000 có hiện
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-035, KV-044

### T021 Công nợ khách: lịch sử, thu nợ, điều chỉnh
Ưu tiên: must · mục AC55 AC56 AC57 AC58 TB18 RL19
Kích hoạt: S16 nút Thu nợ | Điều chỉnh | Chiết khấu
Đường đi: POST /api/doi-tac/:id/thanh-toan | dieu-chinh -> phieu_quy, so_no, doi_tac.no
Quy tắc: R14 dư cuối = dư trước + phát sinh, doi_tac.no = dư cuối dòng mới nhất; thu quá nợ thì hỏi lại rồi ghi thành khách trả trước; chiết khấu giảm nợ mà không qua quỹ
Trạng thái: không nợ · còn nợ · trả trước (nợ âm)
Tác động: so_no thêm dòng · phieu_quy khi thu tiền
Ví dụ: nợ 500.000, thu 200.000, chiết khấu 10.000 -> 290.000; quỹ chỉ +200.000
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-045, KV-048

### T022 Nhà cung cấp: danh sách, công nợ, trả nợ
Ưu tiên: must · mục RT14 AC59 TB19
Kích hoạt: S17 mở menu Nhà cung cấp | nút Trả nợ
Đường đi: GET | POST /api/doi-tac, POST thanh-toan -> doi_tac, so_no, phieu_quy
Quy tắc: R14 như khách nhưng tiền đi ra; mã trống sinh NCC000001
Trạng thái: trống · còn nợ · không nợ
Tác động: quỹ −số trả · nợ NCC −số trả
Ví dụ: nợ 20.000, trả 15.000 -> còn 5.000, quỹ −15.000
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-051, KV-052

### T041 Tích điểm khách hàng
Ưu tiên: should · mục ST04 RL27
Kích hoạt: tự chạy khi bán, trả
Đường đi: POST /api/ban-hang -> so_diem
Quy tắc: điểm = phần nguyên(tổng / mức); trả hàng trừ điểm; khách lẻ không có điểm
Trạng thái: tắt · bật
Tác động: so_diem
Ví dụ: mức 10.000 đ một điểm: 42.560 -> 4 điểm; trả còn 9.999 -> 0 điểm
Bằng chứng: INFERRED(m) tài liệu công khai và quyết định cũ

### T068 Nhóm khách: giảm giá, bảng giá, tự lên nhóm
Ưu tiên: should · mục RT53 RL42
Kích hoạt: S50 nút Thêm nhóm | tự áp ở S02
Đường đi: /api/nhom-khach -> nhom_khach
Quy tắc: thu ngân áp được đúng mức nhóm, giảm hơn thì cần quyền; mua đủ mức thì tự vào nhóm
Trạng thái: trống · có nhóm
Tác động: giảm giá hóa đơn
Ví dụ: nhóm giảm 10%, hóa đơn 420.000 -> 378.000
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-khach-hang/nhom-khach-hang/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T069 Coupon dùng nhiều lần, giảm theo phần trăm
Ưu tiên: could · mục AC81 RL43
Kích hoạt: S28 kiểu mã Coupon
Đường đi: /api/voucher -> voucher
Quy tắc: không quá mức tối đa, không quá số lượt; hủy hóa đơn thì trả lại lượt
Trạng thái: còn lượt · hết lượt · hết hạn
Tác động: giảm giá hóa đơn
Ví dụ: 10% của 200.000, tối đa 15.000 -> giảm 15.000
Bằng chứng: INFERRED(m) trang hướng dẫn coupon của app gốc lúc xem bị lỗi máy chủ, không đọc được · cách tính tự thiết kế
