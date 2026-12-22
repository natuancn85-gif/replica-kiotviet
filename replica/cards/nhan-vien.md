# Nhân viên

### T057 Hồ sơ nhân viên tách khỏi tài khoản đăng nhập
Ưu tiên: should · mục RT42 TB32 IO09
Kích hoạt: S42 nút Thêm nhân viên
Đường đi: /api/nhan-vien -> nhan_vien
Quy tắc: một người làm được nhiều chi nhánh, chỉ một chi nhánh trả lương; không bắt buộc có tài khoản
Trạng thái: đang làm · đã nghỉ
Tác động: lịch làm, bảng công, bảng lương
Ví dụ: 1 bảo vệ, 0 tài khoản đăng nhập -> vẫn có hồ sơ và lương
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-nhan-vien/quan-ly-nhan-vien/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T058 Ca làm việc và lịch làm theo tuần
Ưu tiên: should · mục RT43 RT44 TB33
Kích hoạt: S43 nút Xếp lịch
Đường đi: /api/ca-truc, /api/lich-lam -> ca_truc, lich_lam
Quy tắc: ca qua đêm tính sang hôm sau; lặp theo tuần tới ngày chọn
Trạng thái: trống · đã xếp · đã chấm
Tác động: bảng công
Ví dụ: ca 22:00 đến 06:00 -> 8 giờ
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-nhan-vien/khoi-tao-du-lieu-quan-ly-nhan-vien/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T059 Chấm công theo ca: đi muộn, về sớm, làm thêm, nghỉ phép, ngày lễ
Ưu tiên: should · mục AC78 RL34
Kích hoạt: S43 bấm vào một buổi
Đường đi: PUT /api/nhan-vien/cham-cong -> cham_cong
Quy tắc: chỉ tính khi vượt số phút đã đặt; ngày tương lai không chấm được
Trạng thái: chưa chấm · đúng giờ · muộn · nghỉ có lương · nghỉ không lương
Tác động: bảng công, bảng lương
Ví dụ: ca 08:00, vào 08:20, ngưỡng 5 phút -> muộn 20 phút
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-nhan-vien/quan-ly-cham-cong/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T060 Bảng hoa hồng theo hàng, theo nhóm
Ưu tiên: should · mục RT45 RL35
Kích hoạt: S44 nút Thêm bảng hoa hồng
Đường đi: /api/hoa-hong -> bang_hoa_hong
Quy tắc: mức của hàng thắng mức nhóm, mức nhóm thắng mức chung; trả hàng thì trừ lại
Trạng thái: trống · có bảng
Tác động: bảng lương
Ví dụ: hàng A 5%, bán 200.000 -> 10.000
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-nhan-vien/quan-ly-hoa-hong/ · bố cục và con số cụ thể ASSUMED, tự thiết kế

### T061 Lương theo công, giờ, ca, tháng; phụ cấp, giảm trừ, thưởng; phiếu lương
Ưu tiên: should · mục RL36 IO10
Kích hoạt: S45 nút Chốt lương
Đường đi: /api/nhan-vien/:id/chot-luong -> bang_luong
Quy tắc: thực nhận = lương + làm thêm + hoa hồng + phụ cấp + thưởng − giảm trừ − đã ứng; ứng dư sang tháng sau
Trạng thái: tạm tính · đã chốt · trả một phần · đã trả
Tác động: phiếu chi khi trả
Ví dụ: 26 công × 250.000 = 6.500.000
Bằng chứng: OBSERVED trang hướng dẫn công khai https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-nhan-vien/quan-ly-tinh-luong/ · bố cục và con số cụ thể ASSUMED, tự thiết kế
