# Vòng 1, chấm bản chưa sửa

- Nhánh `viet-lai-tu-dau-opus56`, mã `a0c6ab4`. Ngày 22/12/2026.
- Đã chạy: kiểm kiểu sạch, 87/87 bài thử máy chủ, 28/28 bài thử trình duyệt chạy theo nhóm. Nhánh chưa có CI.
- Cách hiểu chặt đã chọn: tiêu chí chờ chủ cửa hàng tính 0 trên 2; scrypt không phải bcrypt hay argon2 nên 1.1 được 0.

| Phần | Tên | Trọng số | Điểm đạt / tối đa | Tỉ lệ | Điểm phần |
|---|---|---|---|---|---|
| 1 | Bảo mật và đăng nhập | 20 | 16 / 78 | 20.5% | 4.10 |
| 2 | Nghiệp vụ bán hàng, tiền, kho | 35 | 25 / 50 | 50.0% | 17.50 |
| 3 | Dữ liệu và độ tin cậy | 15 | 10 / 38 | 26.3% | 3.95 |
| 4 | Kiến trúc và chất lượng mã | 8 | 8 / 34 | 23.5% | 1.88 |
| 5 | Giao diện và thao tác | 8 | 11 / 26 | 42.3% | 3.38 |
| 6 | Vận hành | 4 | 2 / 24 | 8.3% | 0.33 |
| 7 | Kiểm thử | 10 | 6 / 26 | 23.1% | 2.31 |
| | **Tổng** | 100 | | | **33.46** |

- Tiêu chí liệt chưa đủ 2 điểm: 1.1, 1.7, 1.8, 1.11, 1.12, 1.14, 2.1, 2.2, 3.1, 3.2
- Phần 2 chưa tối đa vì: 2.1, 2.2, 2.4, 2.11, 2.12, 2.14, 2.15, 2.16, 2.17, 2.18, 2.19, 2.20, 2.21, 2.22, 2.23, 2.24, 2.25
- Tiêu chí 0 điểm: 1.1, 1.2, 1.5, 1.6, 1.15, 1.18, 1.19, 1.21, 1.22, 1.24, 1.25, 1.26, 1.28, 1.29, 1.30, 1.32, 1.33, 1.34, 1.35, 1.36, 1.37, 1.38, 1.39, 2.11, 2.15, 2.16, 2.17, 2.18, 2.20, 2.21, 2.23, 3.9, 3.10, 3.11, 3.12, 3.13, 3.14, 3.15, 3.16, 3.17, 3.18, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 4.13, 4.14, 4.16, 4.17, 5.10, 5.11, 5.12, 5.13, 6.2, 6.3, 6.5, 6.6, 6.7, 6.9, 6.10, 6.11, 6.12, 7.5, 7.7, 7.8, 7.9, 7.10, 7.11, 7.12, 7.13
- Phần dưới 85%: 1, 2, 3, 4, 5, 6, 7
- Chờ chủ cửa hàng: 3.2, 3.19, 6.8, 7.6

## Từng tiêu chí

| Mã | Điểm | Bằng chứng |
|---|---|---|
| 1.1 (LIỆT) | 0 | server/mat-khau.ts dùng scrypt; tiêu chí chỉ nhận bcrypt, argon2 |
| 1.2 | 0 | Không có PIN, không ghi nhớ thiết bị |
| 1.3 | 1 | Khóa 5 phút sau 5 lần sai theo tài khoản; chưa giới hạn theo địa chỉ mạng |
| 1.4 | 1 | Cookie HttpOnly, SameSite; đổi mật khẩu hủy phiên; chưa có mã ngắn hạn, chưa đăng xuất từ xa |
| 1.5 | 0 | Không có xác thực 2 bước |
| 1.6 | 0 | Không có quên mật khẩu |
| 1.7 (LIỆT) | 1 | Mọi route gọi can() và có bài thử một phần; chưa quét mọi đường dẫn |
| 1.8 (LIỆT) | 1 | Bài thử vài đường dẫn; chưa quét hết |
| 1.9 | 1 | Có chủ, quản lý, thu ngân, kho; thiếu kế toán |
| 1.10 | 1 | Ngừng tài khoản thì phiên hết hiệu lực, chưa có bài thử riêng |
| 1.11 (LIỆT) | 1 | Mọi câu SQL dùng tham số, chưa có bài thử quét mã |
| 1.12 (LIỆT) | 1 | Máy chủ tính lại tổng, có bài thử bán hàng; chưa thử mọi loại chứng từ |
| 1.13 | 1 | Có đầu mục x-ung-dung chống CSRF; ảnh chỉ kiểm phần đầu data URL |
| 1.14 (LIỆT) | 1 | Đọc lại lịch sử git không thấy bí mật, chưa quét tự động |
| 1.15 | 0 | Chưa có HTTPS, chưa có gói triển khai |
| 1.16 | 1 | npm audit 0, chưa chạy tự động |
| 1.17 | 1 | Có nhật ký thao tác; người có quyền cơ sở dữ liệu sửa được |
| 1.18 | 0 | Thu ngân thấy đủ số điện thoại, xuất file không cần quyền |
| 1.19 | 0 | Không giới hạn tần suất |
| 1.20 | 1 | Phiên ở cookie HttpOnly, chưa có bài thử |
| 1.21 | 0 | Mật khẩu từ 8 ký tự, không chặn mật khẩu phổ biến |
| 1.22 | 0 | Không có CI |
| 1.23 | 1 | Giới hạn cỡ, kiểm loại theo tên khai báo |
| 1.24 | 0 | Không có báo động |
| 1.25 | 0 | Không có tài liệu, không xóa được dữ liệu khách |
| 1.26 | 0 | Không có mô hình rủi ro |
| 1.27 | 1 | Có secureHeaders, thiếu HSTS và bài thử |
| 1.28 | 0 | Không có SBOM, không kiểm giấy phép |
| 1.29 | 0 | Cấu hình sai vẫn chạy |
| 1.30 | 0 | Nhật ký không nối băm |
| 1.31 | 1 | CSP cho phép kiểu chèn thẳng |
| 1.32 | 0 | Không băm lại |
| 1.33 | 0 | Chưa có ảnh đóng gói |
| 1.34 | 0 | Không có ma trận |
| 1.35 | 0 | Không có bài quét |
| 1.36 | 0 | Không có mã làm mới |
| 1.37 | 0 | Không có PIN, mã 2 bước |
| 1.38 | 0 | Đường dẫn công khai không giới hạn |
| 1.39 | 0 | Không quét nhật ký |
| 2.1 (LIỆT) | 1 | Tiền là bigint; lợi nhuận gộp, hoa hồng, lương còn nhân chia số thực |
| 2.2 (LIỆT) | 1 | Tổng khớp giữa màn hình và bản in; chưa có thuế, chưa có bài so mọi nơi |
| 2.3 (LIỆT) | 2 | test/dong-thoi.test.ts: 2 người mua món cuối, 1 người được; có công tắc cho bán âm |
| 2.4 | 1 | Hóa đơn chốt không sửa được qua app; hủy không cần lý do; cơ sở dữ liệu chưa chặn |
| 2.5 | 2 | test/api.test.ts T010, T025, T026 |
| 2.6 | 2 | test/api.test.ts T020 T021, kiemSo cộng lại sổ nợ |
| 2.7 | 2 | test/api.test.ts G-R07, G-R17 |
| 2.8 | 2 | test/api.test.ts T017 T018 T019 |
| 2.9 | 2 | test/mo-rong.test.ts ca làm việc |
| 2.10 | 2 | test/api.test.ts G-R12, trả nhiều cách, ghi nợ |
| 2.11 | 0 | Không có thuế, không có số hóa đơn điện tử |
| 2.12 | 1 | So doanh thu, nợ với chứng từ trong vài ca thử |
| 2.13 | 2 | test/mo-rong.test.ts T038 T040, test/day-du.test.ts T068 |
| 2.14 | 1 | Chặn ở app, có bài thử hủy và bán; chưa thử mọi lệnh ghi |
| 2.15 | 0 | Không có bảng kê thuế |
| 2.16 | 0 | Không có danh sách điều chỉnh |
| 2.17 | 0 | Không tự đối soát |
| 2.18 | 0 | Không có bài thử thuộc tính |
| 2.19 | 1 | Bán, nhập, thu nợ có khóa chống trùng; trả nợ chỉ bằng giảm giá gửi lại thì trừ hai lần |
| 2.20 | 0 | Không có đối chiếu |
| 2.21 | 0 | Không có |
| 2.22 | 1 | Chỉ thử bán quầy |
| 2.23 | 0 | Không có |
| 2.24 | 1 | Thử hủy vài loại |
| 2.25 | 1 | Có một ca thử nửa đêm |
| 3.1 (LIỆT) | 1 | Bán trong một giao dịch; nhật ký và vài việc ghi ngoài giao dịch |
| 3.2 (LIỆT) | chờ chủ | Chưa có lệnh sao lưu, chưa có máy chủ thật |
| 3.3 | 2 | test/dong-thoi.test.ts và e2e T039: gửi lại không sinh hóa đơn thứ hai |
| 3.4 | 1 | Có khóa ngoại, check; còn hai cột thiếu khóa ngoại |
| 3.5 | 1 | Số nối tiếp trong giao dịch, chưa thử khi tranh nhau và khi lỗi giữa chừng |
| 3.6 | 1 | Cắt ngày giờ Việt Nam, một ca thử |
| 3.7 | 2 | e2e T039: mất mạng vẫn bán, có mạng tự gửi |
| 3.8 | 2 | server/migrations đánh số, chạy trong mọi bài thử |
| 3.9 | 0 | Chưa đặt mục tiêu |
| 3.10 | 0 | Không có |
| 3.11 | 0 | Không có |
| 3.12 | 0 | Không dọn |
| 3.13 | 0 | Không có |
| 3.14 | 0 | Hai cột thiếu, không có bài dò |
| 3.15 | 0 | Không có |
| 3.16 | 0 | Không có |
| 3.17 | 0 | Không có |
| 3.18 | 0 | Cơ sở dữ liệu chưa chặn |
| 3.19 | chờ chủ | Chưa có máy chủ thật |
| 4.1 | 2 | shared/tinh.ts, server/so-cai.ts, server/chung-tu.ts; có bài thử riêng |
| 4.2 | 1 | Người dùng thấy câu dễ hiểu; nhật ký chưa có mã tra |
| 4.3 | 1 | Có phân trang, chỉ mục; chưa đo với dữ liệu lớn |
| 4.4 | 1 | TypeScript chặt, chưa có kiểm cú pháp |
| 4.5 | 1 | Đọc biến môi trường, chưa tách thử và thật |
| 4.6 | 1 | Có package-lock, chưa cập nhật định kỳ |
| 4.7 | 0 | Không đo độ phủ |
| 4.8 | 0 | Không có |
| 4.9 | 0 | Không có |
| 4.10 | 0 | console.log |
| 4.11 | 0 | BanHang.tsx 1.646, NhanVien.tsx 1.552 dòng |
| 4.12 | 0 | Không kiểm |
| 4.13 | 0 | 295 lỗi, 550 cảnh báo, 60 chỗ any khi bật Biome |
| 4.14 | 0 | Không có ngưỡng |
| 4.15 | 1 | replica/state.md có D1 đến D21, chưa đủ 5 chủ đề |
| 4.16 | 0 | Không kiểm |
| 4.17 | 0 | Chưa có lệnh máy chủ |
| 5.1 | 1 | Bán được bằng bàn phím, chưa đo |
| 5.2 | 2 | e2e hủy, xóa, kết ca đều qua hộp xác nhận |
| 5.3 | 1 | Câu lỗi rõ, vài câu chỉ nêu tên ô bằng mã |
| 5.4 | 1 | Đã xem tay ở 390 px |
| 5.5 | 2 | e2e giữ hóa đơn khi tải lại trang |
| 5.6 | 1 | Có 4 khổ, thử A4 |
| 5.7 | 1 | Dùng vi-VN mọi nơi, chưa quét |
| 5.8 | 1 | axe chạy tay 0 lỗi, chưa trong CI |
| 5.9 | 1 | 179 KB, chưa có ngưỡng |
| 5.10 | 0 | Không có trong CI |
| 5.11 | 0 | Không có |
| 5.12 | 0 | Không có |
| 5.13 | 0 | Không đo |
| 6.1 | 1 | Có dữ liệu mẫu, chưa tách rõ |
| 6.2 | 0 | Không có quy trình |
| 6.3 | 0 | Không có |
| 6.4 | 1 | README, hướng dẫn chạy thử |
| 6.5 | 0 | Không đo |
| 6.6 | 0 | Không hiện |
| 6.7 | 0 | Chưa có gói |
| 6.8 | chờ chủ | Chưa có sổ tay, chưa diễn tập |
| 6.9 | 0 | Tắt ngang |
| 6.10 | 0 | Không có |
| 6.11 | 0 | Không có |
| 6.12 | 0 | Không có |
| 7.1 | 2 | 87 bài thử máy chủ xanh |
| 7.2 | 2 | 28 kịch bản trình duyệt xanh |
| 7.3 | 1 | Thử vài việc cấm của thu ngân, kho |
| 7.4 | 1 | Thử tranh món cuối, chưa thử thu trùng |
| 7.5 | 0 | Không có |
| 7.6 | chờ chủ | Chưa chạy song song |
| 7.7 | 0 | Nhánh chưa có CI |
| 7.8 | 0 | Nhánh chưa có CI |
| 7.9 | 0 | Không đo |
| 7.10 | 0 | Vài đường dẫn trả 500 khi mã trang sai kiểu hoặc có ký tự rỗng |
| 7.11 | 0 | Không có |
| 7.12 | 0 | Không có |
| 7.13 | 0 | Bài trình duyệt chạy nối tiếp cả bộ thì 3 bài đỏ vì dùng chung dữ liệu |

## Điểm chưa đạt

| Mã | Mức độ | Hậu quả nếu để nguyên | Cách sửa |
|---|---|---|---|
| 1.1 | Nghiêm trọng | Không đúng chuẩn đã chốt, dính liệt | Đổi sang argon2id, băm lại khi đăng nhập đúng |
| 1.2 | Cao | Đăng nhập ở quầy chậm, nhân viên dùng chung tài khoản | Thêm thiết bị ghi nhớ và PIN |
| 1.3 | Cao | Dò một mật khẩu trên nhiều tài khoản không bị chặn | Đếm thêm theo địa chỉ mạng |
| 1.4 | Cao | Mất cookie là mất phiên tới 30 ngày | Mã vào 15 phút kèm mã làm mới, danh sách máy |
| 1.5 | Cao | Lộ mật khẩu chủ là mất hết | Mã 6 số theo thời gian, mã dự phòng |
| 1.6 | Trung bình | Quên là phải can thiệp vào máy chủ | Mã đặt lại một lần do chủ cấp |
| 1.7 | Nghiêm trọng | Đường dẫn quên kiểm quyền không ai biết | Ma trận đường dẫn × vai trò |
| 1.8 | Nghiêm trọng | Có thể đọc dữ liệu chi nhánh khác | Quét mọi đường dẫn có mã số |
| 1.9 | Trung bình | Kế toán phải dùng tài khoản quyền rộng hơn | Thêm vai trò kế toán |
| 1.10 | Cao | Người nghỉ việc còn vào được nếu sau này sửa hỏng | Thêm bài thử |
| 1.11 | Nghiêm trọng | Chỗ ghép chuỗi mới không bị phát hiện | Bài thử quét mã và gửi chuỗi tấn công |
| 1.12 | Nghiêm trọng | Sửa số gửi lên để mua rẻ | Bài thử gửi số giả cho từng loại |
| 1.13 | Cao | Tải tệp giả ảnh | Kiểm nội dung tệp |
| 1.14 | Nghiêm trọng | Bí mật lọt vào kho công khai | gitleaks mỗi lần đẩy |
| 1.15 | Nghiêm trọng | Mật khẩu đi qua mạng dạng rõ | Caddy cấp HTTPS, cơ sở dữ liệu chỉ ở mạng trong |
| 1.16 | Cao | Lỗ hổng mới không ai hay | npm audit trong CI |
| 1.17 | Cao | Xóa dấu vết | Chặn sửa, xóa ở cơ sở dữ liệu |
| 1.18 | Cao | Nhân viên chép danh sách khách | Che số, quyền xuất riêng, ghi nhật ký |
| 1.19 | Cao | Một máy hỏng làm nghẽn cả tiệm | Giới hạn mọi đường dẫn, trả 429 |
| 1.20 | Trung bình | Sau này lỡ lưu vào localStorage | Bài thử trình duyệt |
| 1.21 | Cao | Dễ đoán | Từ 10 ký tự, danh sách chặn |
| 1.22 | Cao | Lỗi an ninh không bị phát hiện | CodeQL, gitleaks |
| 1.23 | Cao | Tải tệp giả ảnh | Kiểm chữ ký đầu tệp |
| 1.24 | Cao | Chủ không biết có người dò mật khẩu | Bảng sự kiện, báo trong app |
| 1.25 | Trung bình | Trái Nghị định 13/2023 | Tài liệu và nút xóa dữ liệu cá nhân |
| 1.26 | Thấp | Sót đường tấn công | Viết tài liệu |
| 1.27 | Trung bình | Bị nhúng, bị hạ xuống http | Đủ đầu mục, bài thử |
| 1.28 | Thấp | Dính giấy phép buộc mở mã | SBOM và kiểm giấy phép trong CI |
| 1.29 | Cao | Chạy thật với mật khẩu mặc định | Kiểm lúc khởi động |
| 1.30 | Trung bình | Sửa lén không ai biết | Chuỗi băm và lệnh kiểm |
| 1.31 | Trung bình | Chèn kiểu để lừa người dùng | Bỏ unsafe-inline |
| 1.32 | Thấp | Mật khẩu cũ mãi ở mức yếu | Băm lại khi đăng nhập |
| 1.33 | Trung bình | Lỗ hổng hệ điều hành | Trivy trong CI |
| 1.34 | Cao | Đường dẫn mới quên kiểm quyền | Ma trận tự liệt kê |
| 1.35 | Cao | Lộ dữ liệu giữa chi nhánh | Bài quét tự liệt kê |
| 1.36 | Cao | Mã bị trộm dùng được mãi | Xoay vòng, dùng lại thì hủy phiên |
| 1.37 | Cao | Dò được mã | Đếm sai, chặn dùng lại |
| 1.38 | Trung bình | Bị làm nghẽn | Giới hạn riêng |
| 1.39 | Trung bình | Lộ mật khẩu qua nhật ký | Quét sau khi chạy bộ thử |
| 2.1 | Nghiêm trọng | Lệch 1 đồng ở báo cáo, bảng lương | Tính bằng BigInt |
| 2.2 | Nghiêm trọng | Số trên giấy khác báo cáo | Thuế theo dòng, bài thử khớp từng đồng |
| 2.4 | Cao | Hủy hóa đơn để rút tiền mà không để lại lý do | Bắt ghi lý do, cơ sở dữ liệu chặn sửa |
| 2.11 | Cao | Không khai thuế được từ phần mềm | Thuế theo dòng, ghi số hóa đơn; nối nhà cung cấp cần hợp đồng |
| 2.12 | Cao | Báo cáo lệch không biết | Đối soát tự động |
| 2.14 | Cao | Ghi lùi ngày vào kỳ đã nộp thuế | Chặn ở cơ sở dữ liệu, thử mọi lệnh |
| 2.15 | Cao | Kế toán làm tay | Bảng kê theo thuế suất |
| 2.16 | Cao | Quên lập hóa đơn điều chỉnh | Danh sách kèm số hóa đơn gốc |
| 2.17 | Cao | Lệch lâu ngày mới biết | Chạy hằng ngày, báo chủ |
| 2.18 | Cao | Lệch 1 đồng ở số hiếm gặp | fast-check 2.000 bộ số |
| 2.19 | Nghiêm trọng | Khách bị trừ nợ hai lần | Khóa chống trùng cho mọi lệnh ghi |
| 2.20 | Cao | Không chốt được tháng | Trang đối soát, xuất file |
| 2.21 | Cao | Lỗi chỉ hiện khi nhiều việc nối nhau | 300 bước ngẫu nhiên |
| 2.22 | Cao | Bán quá tồn qua đường khác | 8 người cùng gửi mọi lệnh |
| 2.23 | Cao | Mỗi nơi một số | Bài thử so 7 nơi |
| 2.24 | Cao | Hủy còn sót tồn hoặc nợ | Thử mọi loại |
| 2.25 | Cao | Doanh thu rơi sai ngày | Thử 23:59:59 và 00:00:00 ở mọi báo cáo |
| 3.1 | Nghiêm trọng | Có hóa đơn mà mất dấu người lập | Đưa hết vào một giao dịch |
| 3.2 | Nghiêm trọng | Hỏng ổ cứng là mất sổ | Lệnh sao lưu; nhật ký phải từ máy thật |
| 3.4 | Cao | Dòng mồ côi | Thêm khóa ngoại |
| 3.5 | Trung bình | Nhảy số, trùng số | Bài thử |
| 3.6 | Trung bình | Lệch ngày | Thử mọi báo cáo |
| 3.9 | Trung bình | Không biết mất bao nhiêu khi hỏng | Đặt và đo |
| 3.10 | Cao | Lộ dữ liệu khi mất bản sao | Mã hóa trước khi gửi đi |
| 3.11 | Cao | Nâng cấp hỏng dữ liệu cũ | Thử nâng cấp có dữ liệu |
| 3.12 | Thấp | Phình dữ liệu | Dọn hằng ngày |
| 3.13 | Cao | Mất cả ngày bán | Lưu nhật ký ghi liên tục |
| 3.14 | Trung bình | Dòng mồ côi | Bài dò và khóa ngoại |
| 3.15 | Cao | Migration xóa dữ liệu | Bài chặn câu nguy hiểm |
| 3.16 | Cao | Nửa chứng từ | Gây lỗi từng bước |
| 3.17 | Nghiêm trọng | Bản sao hỏng mà không biết | Chạy thật trong CI |
| 3.18 | Cao | Lỗi mã làm sai sổ | Trigger |
| 3.19 | Cao | Sót bản sao | Lịch sẵn, chờ nhật ký 7 ngày |
| 4.2 | Trung bình | Khó tìm nguyên nhân | Mã lỗi |
| 4.3 | Trung bình | Chậm khi nhiều hàng | Đo 10.000 hàng |
| 4.4 | Trung bình | Lỗi vặt lọt | Biome |
| 4.5 | Trung bình | Nhầm dữ liệu | cau-hinh.ts |
| 4.6 | Thấp | Thư viện cũ | Dependabot |
| 4.7 | Trung bình | Mã không được thử | Ngưỡng trong CI |
| 4.8 | Thấp | Rối dần | Bài thử ranh giới |
| 4.9 | Thấp | Tài liệu sai | Sinh từ mã |
| 4.10 | Trung bình | Khó tra lỗi | Nhật ký JSON có mã |
| 4.11 | Thấp | Khó sửa | Tách tệp |
| 4.12 | Thấp | Vòng phụ thuộc | Bài thử |
| 4.13 | Thấp | Lỗi kiểu lọt | Dọn hết |
| 4.14 | Thấp | Hàm quá rối | Đặt ngưỡng |
| 4.15 | Thấp | Quên lý do | Tệp quyết định riêng |
| 4.16 | Thấp | Tắt lén | Bài thử |
| 4.17 | Thấp | Lệnh hỏng lúc cần | shellcheck |
| 5.1 | Trung bình | Xếp hàng dài | Đo trong CI |
| 5.3 | Thấp | Người dùng không hiểu | Tên ô tiếng Việt |
| 5.4 | Trung bình | Vỡ màn hình nhỏ | Thử tự động |
| 5.6 | Trung bình | In sai khổ | Thử đủ 4 khổ |
| 5.7 | Thấp | Lẫn tiếng Anh | Bài quét |
| 5.8 | Trung bình | Lỗi quay lại | Đưa vào e2e |
| 5.9 | Thấp | Phình dần | Ngưỡng |
| 5.10 | Trung bình | Màn mới bị sót | Tự liệt kê màn |
| 5.11 | Trung bình | Vỡ trên điện thoại | Thử 390 × 844 |
| 5.12 | Thấp | Cuộn ngang | Thử 320 × 568 |
| 5.13 | Trung bình | Bán chậm | Đo giờ |
| 6.1 | Trung bình | Ghi nhầm sổ thật | Môi trường thử, dải báo |
| 6.2 | Cao | Bản hỏng làm tiệm nghỉ | Lệnh cập nhật có lùi |
| 6.3 | Trung bình | Hỏng mà không biết | Cảnh báo |
| 6.4 | Thấp | Nhân viên lúng túng | Hướng dẫn và sổ tay |
| 6.5 | Thấp | Không biết chậm ở đâu | Đo từng đường dẫn |
| 6.6 | Thấp | Không biết đang chạy bản nào | Hiện phiên bản |
| 6.7 | Trung bình | Chạy quyền cao nhất | Docker |
| 6.8 | Trung bình | Lúng túng khi hỏng | Sổ tay; diễn tập phải làm thật |
| 6.9 | Cao | Đứt hóa đơn đang ghi | Tắt êm |
| 6.10 | Thấp | Khó giám sát | Hai đường dẫn |
| 6.11 | Thấp | Chậm mà không ai báo | Ngưỡng |
| 6.12 | Cao | Kẹt ở bản hỏng | Thử thật trong CI |
| 7.3 | Cao | Sót quyền | Ma trận |
| 7.4 | Cao | Thu hai lần | Thêm bài |
| 7.5 | Trung bình | Chậm khi dùng lâu | Dữ liệu lớn |
| 7.6 | Cao | Số khác sổ cũ | Chủ chạy 1 đến 2 tuần |
| 7.7 | Cao | Bản hỏng được phát hành | GitHub Actions |
| 7.8 | Cao | Như trên | GitHub Actions |
| 7.9 | Thấp | Chậm dần | Ngưỡng |
| 7.10 | Cao | Lỗi lạ trước mặt khách | Thử mọi đường dẫn |
| 7.11 | Trung bình | Bài thử không bắt lỗi | Stryker |
| 7.12 | Trung bình | Nút bấm không chạy | Đối chiếu tự động |
| 7.13 | Thấp | Đỏ giả, xanh giả | Dữ liệu riêng từng bài |
