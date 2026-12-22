# Vòng 2, chấm sau đợt sửa lớn

- Nhánh `viet-lai-tu-dau-opus56`, mã `f47c7c3`. Ngày 22/12/2026.
- Bộ kiểm trên GitHub: [lượt 51049108657](https://github.com/natuancn85-gif/replica-kiotviet/actions/runs/51049108657), cả 9 việc xanh.
- C nghĩa là chờ bằng chứng từ máy chủ thật của chủ cửa hàng, tính 0 trên 2.

| Phần | Tên | Trọng số | Điểm đạt / tối đa | Tỉ lệ | Điểm phần |
|---|---|---|---|---|---|
| 1 | Bảo mật và đăng nhập | 20 | 77 / 78 | 98.7% | 19.74 |
| 2 | Nghiệp vụ bán hàng, tiền, kho | 35 | 49 / 50 | 98.0% | 34.30 |
| 3 | Dữ liệu và độ tin cậy | 15 | 34 / 38 | 89.5% | 13.42 |
| 4 | Kiến trúc và chất lượng mã | 8 | 33 / 34 | 97.1% | 7.76 |
| 5 | Giao diện và thao tác | 8 | 26 / 26 | 100.0% | 8.00 |
| 6 | Vận hành | 4 | 22 / 24 | 91.7% | 3.67 |
| 7 | Kiểm thử | 10 | 24 / 26 | 92.3% | 9.23 |
| | **Tổng** | 100 | | | **96.13** |

- Tiêu chí liệt chưa đủ 2 điểm: 3.2
- Phần 2 chưa tối đa vì: 2.11
- Tiêu chí 0 điểm: không
- Phần dưới 85%: không
- Chờ chủ cửa hàng: 3.2, 3.19, 6.8, 7.6

## Từng tiêu chí

| Mã | Điểm | Bằng chứng |
|---|---|---|
| 1.1 (LIỆT) | 2 | test/an-ninh.test.ts 1.1: argon2id đúng mức, quét mọi bảng không có mật khẩu rõ |
| 1.2 | 2 | test/an-ninh.test.ts 1.2; e2e/dang-nhap.spec.ts 1.2: máy đã nhớ vào bằng PIN |
| 1.3 | 2 | test/an-ninh.test.ts 1.3: khóa sau 5 lần sai, chặn mạng sau 20 lần, PIN sai 5 lần quay về mật khẩu |
| 1.4 | 2 | test/an-ninh.test.ts 1.4 (hai bài): cookie, mã 15 phút, đăng xuất từ xa, đổi mật khẩu hủy phiên |
| 1.5 | 2 | test/an-ninh.test.ts 1.5: chủ, quản lý, kế toán chưa bật hai bước thì không làm được gì; e2e/dang-nhap.spec.ts 1.5 |
| 1.6 | 2 | test/an-ninh.test.ts 1.6; e2e/dang-nhap.spec.ts 1.6 |
| 1.7 (LIỆT) | 2 | test/quet-vai-tro.test.ts: gọi thật mọi đường dẫn × mọi vai trò |
| 1.8 (LIỆT) | 2 | test/quet-chi-nhanh.test.ts: mọi đường dẫn có mã số, kể cả tự khai chi nhánh |
| 1.9 | 2 | test/bang-quyen.txt với quet-vai-tro.test.ts: năm vai trò, quyền riêng cho hủy, sửa giá, giảm giá, giá vốn, lợi nhuận |
| 1.10 | 2 | test/an-ninh.test.ts 1.10 |
| 1.11 (LIỆT) | 2 | test/an-ninh.test.ts 1.11 quét mã; test/quet-xau.test.ts gửi chuỗi tấn công vào mọi ô |
| 1.12 (LIỆT) | 2 | test/thue-doi-soat.test.ts 1.12: mọi loại chứng từ, tự liệt kê từ cơ sở dữ liệu |
| 1.13 | 2 | test/an-ninh.test.ts 1.13, 1.23, 1.31 |
| 1.14 (LIỆT) | 2 | gitleaks quét cả lịch sử trong CI, 0 phát hiện |
| 1.15 | 2 | van-hanh/thu-cap-nhat.sh 1.15 trong CI: http chuyển sang https, HSTS, cơ sở dữ liệu không mở cổng, mạng trong không ra internet |
| 1.16 | 2 | npm audit trong CI, 0 lỗ hổng |
| 1.17 | 2 | test/an-ninh.test.ts 1.17: có người, có giờ; cơ sở dữ liệu chặn sửa, xóa |
| 1.18 | 2 | test/an-ninh.test.ts 1.18, quét mọi đường xem |
| 1.19 | 2 | test/an-ninh.test.ts 1.19 |
| 1.20 | 2 | e2e/dang-nhap.spec.ts 1.20 |
| 1.21 | 2 | test/an-ninh.test.ts 1.21 |
| 1.22 | 2 | CodeQL và gitleaks chạy mỗi lần đẩy mã, phát hiện nặng thì đỏ |
| 1.23 | 2 | test/an-ninh.test.ts 1.23 |
| 1.24 | 2 | test/an-ninh.test.ts 1.24 |
| 1.25 | 2 | Không có ô nào nhập số căn cước nên không có gì để mã hóa, test/an-ninh.test.ts 1.25 giữ điều này; docs/du-lieu-ca-nhan.md; xóa theo yêu cầu có bài thử |
| 1.26 | 2 | docs/mo-hinh-rui-ro.md: tài sản, kẻ tấn công, đường tấn công, biện pháp, rủi ro còn lại |
| 1.27 | 2 | test/an-ninh.test.ts 1.27 |
| 1.28 | 2 | cong-cu/giay-phep.ts trong CI, SBOM đính kèm mỗi lượt chạy |
| 1.29 | 2 | test/an-ninh.test.ts 1.29 |
| 1.30 | 2 | test/an-ninh.test.ts 1.30: sửa tay, xóa giữa, xóa cuối đều bị phát hiện |
| 1.31 | 2 | test/an-ninh.test.ts 1.31; e2e chạy đủ dưới chính sách đó |
| 1.32 | 2 | test/an-ninh.test.ts 1.32 |
| 1.33 | 1 | Trivy trong CI quét hai hộp tự dựng (app, cơ sở dữ liệu), chưa quét hộp cổng HTTPS lấy sẵn |
| 1.34 | 2 | test/quet-vai-tro.test.ts (ba bài) |
| 1.35 | 2 | test/quet-chi-nhanh.test.ts (ba bài), so từng dòng dữ liệu của chi nhánh kia |
| 1.36 | 2 | test/an-ninh.test.ts 1.36 |
| 1.37 | 2 | test/an-ninh.test.ts 1.37 (ba bài), gồm gửi dồn cùng lúc |
| 1.38 | 2 | test/an-ninh.test.ts 1.38 (hai bài) |
| 1.39 | 2 | test/toan-cuc.ts: sau cả bộ thử, quét nhật ký tìm mọi mật khẩu, mã đã dùng |
| 2.1 (LIỆT) | 2 | test/co-so-du-lieu.test.ts 2.1 (hai bài): cột và mã nguồn, cả giao diện |
| 2.2 (LIỆT) | 2 | test/khop-so.test.ts 2.23; test/thuoc-tinh.test.ts |
| 2.3 (LIỆT) | 2 | test/dong-thoi.test.ts, test/tranh-nhau.test.ts; công tắc cho bán âm có bài thử |
| 2.4 | 2 | test/co-so-du-lieu.test.ts 2.4; hủy bắt buộc ghi lý do |
| 2.5 | 2 | test/api.test.ts T010, T025, T026; test/khop-so.test.ts |
| 2.6 | 2 | e2e/luong.spec.ts T020; test/api.test.ts T021; kiemSo cộng lại sổ nợ sau mỗi tệp |
| 2.7 | 2 | test/api.test.ts G-R07, G-R17; test/thuoc-tinh.test.ts giá vốn bình quân |
| 2.8 | 2 | test/api.test.ts T017, T018, T019 |
| 2.9 | 2 | test/mo-rong.test.ts ca làm việc; test/thue-doi-soat.test.ts két lệch |
| 2.10 | 2 | test/api.test.ts G-R12 |
| 2.11 | 1 | Thuế từng dòng, bảng kê, ghi số hóa đơn đã phát hành, danh sách phải điều chỉnh: có bài thử. App chưa tự phát hành hóa đơn điện tử và chưa gửi dữ liệu cho cơ quan thuế |
| 2.12 | 2 | test/khop-so.test.ts 2.23; test/thue-doi-soat.test.ts 2.20 |
| 2.13 | 2 | test/api.test.ts T036, T038, T042; test/mo-rong.test.ts T040; test/day-du.test.ts T068; test/luat-tien.test.ts |
| 2.14 | 2 | test/khop-so.test.ts 2.14, tự liệt kê mọi lệnh làm sổ dài thêm |
| 2.15 | 2 | test/thue-doi-soat.test.ts 2.15 |
| 2.16 | 2 | test/thue-doi-soat.test.ts 2.16 |
| 2.17 | 2 | test/thue-doi-soat.test.ts 2.17: làm hỏng từng mục, mục nào cũng báo |
| 2.18 | 2 | test/thuoc-tinh.test.ts, 2.000 bộ số mỗi thuộc tính, trên đúng hàm máy chủ dùng |
| 2.19 | 2 | test/quet-hai-lan.test.ts, mọi đường ghi |
| 2.20 | 2 | test/thue-doi-soat.test.ts 2.20; xuất được ở Báo cáo, Đối soát sổ sách |
| 2.21 | 2 | test/ngau-nhien.test.ts: 300 bước, hai hạt, kiểm sau từng bước |
| 2.22 | 2 | test/tranh-nhau.test.ts: 8 người cho mỗi lệnh, tự liệt kê |
| 2.23 | 2 | test/khop-so.test.ts 2.23: 40 hóa đơn ngẫu nhiên, mọi nơi hiện số |
| 2.24 | 2 | test/khop-so.test.ts 2.24, danh sách loại đọc từ cơ sở dữ liệu |
| 2.25 | 2 | test/khop-so.test.ts 2.25, mọi đường có lọc ngày |
| 3.1 (LIỆT) | 2 | test/quet-hai-lan.test.ts: hỏng ở từng câu lệnh của mọi lệnh ghi, không để lại gì |
| 3.2 (LIỆT) | chờ chủ | Lệnh sao lưu, mã hóa, chép ra ngoài, thử phục hồi chạy đúng trong CI; chưa có nhật ký từ máy chủ thật |
| 3.3 | 2 | test/dong-thoi.test.ts; e2e T039 |
| 3.4 | 2 | test/co-so-du-lieu.test.ts 3.4 |
| 3.5 | 2 | test/tranh-nhau.test.ts số phiếu liên tục, kể cả khi nửa số lệnh bị từ chối |
| 3.6 | 2 | test/khop-so.test.ts 2.25 |
| 3.7 | 2 | e2e T039: mất mạng vẫn bán, có mạng tự gửi |
| 3.8 | 2 | test/co-so-du-lieu.test.ts 3.15: đánh số liên tục |
| 3.9 | 2 | docs/muc-tieu-phuc-hoi.md; van-hanh/thu-van-hanh.sh đo và báo đỏ khi vượt |
| 3.10 | 2 | van-hanh/thu-van-hanh.sh: tệp ra ngoài đã mã hóa, khóa riêng không nằm trên máy chủ |
| 3.11 | 2 | test/co-so-du-lieu.test.ts 3.11 |
| 3.12 | 2 | test/an-ninh.test.ts 3.12 |
| 3.13 | 2 | van-hanh/thu-van-hanh.sh: phục hồi tới đúng thời điểm |
| 3.14 | 2 | test/co-so-du-lieu.test.ts 3.14 |
| 3.15 | 2 | test/co-so-du-lieu.test.ts 3.15 |
| 3.16 | 2 | test/quet-hai-lan.test.ts: hỏng ở từng câu lệnh |
| 3.17 | 2 | van-hanh/thu-van-hanh.sh: phục hồi đủ từng dòng, hỏng 1 byte thì báo |
| 3.18 | 2 | test/co-so-du-lieu.test.ts 3.18 |
| 3.19 | chờ chủ | Lịch và lệnh kiểm 7 ngày đã có, chạy đúng trên nhật ký giả; chưa có nhật ký thật |
| 4.1 | 2 | test/cau-truc.test.ts 4.1 |
| 4.2 | 2 | test/van-hanh.test.ts 4.2 |
| 4.3 | 2 | test/du-lieu-lon.test.ts: chia trang, chỉ mục, tìm hàng dưới 0,5 giây, báo cáo không làm treo quầy |
| 4.4 | 2 | TypeScript chặt và Biome trong CI |
| 4.5 | 2 | test/van-hanh.test.ts 4.5; test/cau-truc.test.ts |
| 4.6 | 2 | package-lock; cong-cu/thu-vien-cu.ts báo đỏ khi để cũ quá 90 ngày |
| 4.7 | 2 | Ngưỡng trong vitest.config.ts và e2e/do-phu.ts, dưới ngưỡng thì CI đỏ |
| 4.8 | 2 | test/cau-truc.test.ts 4.8 |
| 4.9 | 2 | test/tai-lieu.test.ts 4.9 |
| 4.10 | 2 | test/van-hanh.test.ts 4.10 |
| 4.11 | 2 | test/cau-truc.test.ts 4.11 |
| 4.12 | 2 | test/cau-truc.test.ts 4.12 |
| 4.13 | 1 | Biome 0 cảnh báo; còn hai chỗ khai kiểu any cho dòng dữ liệu ở server/db.ts và web/src/api.ts |
| 4.14 | 2 | test/cau-truc.test.ts 4.14 với docs/no-ky-thuat.md |
| 4.15 | 2 | test/tai-lieu.test.ts 4.15: năm quyết định, đủ mục |
| 4.16 | 2 | test/cau-truc.test.ts 4.16 |
| 4.17 | 2 | shellcheck trong CI, 0 lỗi |
| 5.1 | 2 | e2e/quay.spec.ts 5.1: ba món, chỉ bàn phím, khoảng 3 giây |
| 5.2 | 2 | e2e hủy, xóa, kết ca đều qua hộp xác nhận |
| 5.3 | 2 | test/quet-xau.test.ts: mọi câu từ chối đều có lời tiếng Việt; test/cau-truc.test.ts |
| 5.4 | 2 | e2e/man.spec.ts ba cỡ màn hình, mọi màn |
| 5.5 | 2 | e2e/luong.spec.ts giữ đơn khi tải lại; e2e/mo-rong.spec.ts T043 |
| 5.6 | 2 | e2e/quay.spec.ts 5.6, đo khổ tệp in cả bốn khổ |
| 5.7 | 2 | test/cau-truc.test.ts 5.7 |
| 5.8 | 2 | e2e/man.spec.ts, axe 0 lỗi |
| 5.9 | 2 | e2e/quay.spec.ts 5.9: 137 KB |
| 5.10 | 2 | e2e/man.spec.ts, danh sách màn tự đọc từ mã nguồn; e2e/xem-nut.spec.ts soi cả hộp thoại |
| 5.11 | 2 | e2e/man.spec.ts 390 × 844 |
| 5.12 | 2 | e2e/man.spec.ts 320 × 568 |
| 5.13 | 2 | e2e/quay.spec.ts 5.13, có đo giờ, trong CI |
| 6.1 | 2 | test/van-hanh.test.ts 6.1 |
| 6.2 | 2 | van-hanh/thu-cap-nhat.sh 6.2 |
| 6.3 | 2 | test/gac.test.ts; van-hanh.test.ts |
| 6.4 | 2 | docs/huong-dan-su-dung.md, docs/so-tay-su-co.md; tên mục và lệnh được kiểm tự động, lệnh phục hồi chạy thật trong CI |
| 6.5 | 2 | test/van-hanh.test.ts 6.5 |
| 6.6 | 2 | test/van-hanh.test.ts 6.6; CHANGELOG.md |
| 6.7 | 2 | van-hanh/thu-cap-nhat.sh 6.7; bản nền ghim mã băm |
| 6.8 | chờ chủ | Sổ tay đủ mục, có lịch diễn tập; chưa có lần diễn tập thật |
| 6.9 | 2 | test/van-hanh.test.ts 6.9 |
| 6.10 | 2 | test/van-hanh.test.ts 6.10 |
| 6.11 | 2 | test/van-hanh.test.ts 6.11 |
| 6.12 | 2 | van-hanh/thu-cap-nhat.sh 6.12 trong CI: bản chạy lên là tắt và bản không dựng được |
| 7.1 | 2 | test/luat-tien.test.ts, tinh.test.ts, so-cai.test.ts, api.test.ts |
| 7.2 | 2 | e2e/luong.spec.ts, mo-rong.spec.ts, day-du.spec.ts |
| 7.3 | 2 | test/quet-vai-tro.test.ts |
| 7.4 | 2 | test/tranh-nhau.test.ts, gồm thu nợ cùng lúc |
| 7.5 | 2 | test/du-lieu-lon.test.ts: 12.000 mặt hàng, 40.000 hóa đơn, trên 100.000 dòng sổ |
| 7.6 | chờ chủ | Chưa chạy song song với sổ cũ |
| 7.7 | 2 | CI mỗi lần đẩy; van-hanh/cap-nhat.sh không nhận bản chưa xanh, có bài thử |
| 7.8 | 2 | Việc trình duyệt trong CI |
| 7.9 | 2 | test/du-lieu-lon.test.ts; e2e/quay.spec.ts, vượt ngưỡng thì đỏ |
| 7.10 | 2 | test/quet-xau.test.ts, mọi đường dẫn × mọi ô |
| 7.11 | 2 | npm run dot-bien trong CI, mọi tệp trên 91% |
| 7.12 | 2 | test/cau-truc.test.ts 7.12 |
| 7.13 | 2 | CI chạy xáo thứ tự, từng tệp chạy riêng; độ phủ giao diện trên 80% tính trên mọi tệp |

## Điểm chưa đạt

| Mã | Mức độ | Hậu quả nếu để nguyên | Cách sửa |
|---|---|---|---|
| 1.33 | Trung bình | Lỗ hổng của cổng HTTPS không được báo | Thêm hộp thứ ba vào bước quét |
| 2.11 | Cao | Nếu cửa hàng thuộc diện bắt buộc thì phải phát hành ở phần mềm khác rồi gõ số vào, dễ sót | Chủ ký hợp đồng với một nhà cung cấp hóa đơn điện tử, có chữ ký số, rồi nối vào app |
| 3.2 | Nghiêm trọng | Hỏng ổ cứng là mất sổ | Chủ cài máy chủ, để chạy rồi gửi sao-luu/nhat-ky.txt |
| 3.19 | Cao | Sót bản sao mà không ai biết | Chủ để máy chạy 7 ngày rồi chạy van-hanh/kiem-lich.sh |
| 4.13 | Thấp | Gõ sai tên cột thì kiểm kiểu không báo, phải chờ bài thử | Khai kiểu từng câu truy vấn, khoảng 1.700 chỗ |
| 6.8 | Trung bình | Lúng túng khi hỏng thật | Chủ làm một lần theo mục Lịch diễn tập, ghi vào bảng |
| 7.6 | Cao | Số khác sổ cũ mà không biết | Chủ nhập song song 1 đến 2 tuần, ghi bảng đối chiếu từng ngày |
