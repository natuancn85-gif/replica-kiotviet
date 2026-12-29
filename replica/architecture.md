# Kiến trúc

## Công nghệ

- TypeScript toàn bộ, Node 22: một ngôn ngữ cho máy chủ, trình duyệt và phần tính tiền dùng chung
- Máy chủ Hono: nhỏ, chạy một tiến trình, không microservice
- PostgreSQL, SQL thuần qua `pg`: khóa dòng và ràng buộc nằm ở cơ sở dữ liệu
- PGlite khi không có `DATABASE_URL`: PostgreSQL nhúng, chạy thử không phải cài gì (D9); một tiến trình, không dùng cho cửa hàng thật
- React + Vite, CSS thường với biến từ `replica/design/tokens.json`
- Kiểm thử: Vitest (hàm và API), Playwright (giao diện)

## Schema

Migration: `server/migrations/`. 42 bảng, 1 view.

- `chung_tu` + `chung_tu_dong` là khung chung cho mọi loại phiếu, nên hủy, in, danh sách chỉ viết một lần
- Ba sổ chỉ thêm, không sửa: `the_kho`, `so_no`, `phieu_quy`. Số tồn, giá trị tồn, nợ hiện tại được cập nhật trong cùng giao dịch
- Chỉ `server/so-cai.ts` được ghi ba sổ này
- Tiền `bigint` đồng, SL `numeric(14,3)`, giá trị kho `numeric(20,4)`; tính bằng số nguyên (BigInt) trong `shared/tinh.ts`
- Quyền truy cập: một chỗ ở `server/quyen.ts`, mỗi route khai quyền cần có; chi nhánh lấy từ tiêu đề `x-chi-nhanh` và đối chiếu `nguoi_dung_chi_nhanh`

## Đường nối giữa các phần

- Mọi phiếu ghi vào các sổ gốc (thẻ kho, sổ quỹ, công nợ), mọi màn đọc từ các sổ đó, không màn nào giữ con số riêng
- `replica/lien-ket.csv`: mỗi khóa ngoại và mỗi cột mã, cột danh sách không có khóa ngoại là một dòng, ghi chỗ trong mã giúp đi từ bên này sang bên kia và ngược lại
- Thêm bảng, thêm cột mã thì khai một dòng ở đó, nếu không `test/lien-ket.test.ts` hỏng
- Danh sách mã lưu trong một ô thì cơ sở dữ liệu không tự giữ đường nối: `server/dang-dung.ts` kiểm lúc ghi và lúc xóa
- Con số ở Tổng quan và danh sách mở ra khi bấm vào nó dùng chung một điều kiện, ở `server/canh-bao.ts` và `server/ca.ts`
- Con số trong báo cáo mở ra danh sách phiếu qua `server/routes/bao-cao-nguon.ts`, dùng lại đúng câu tính của báo cáo ở `server/bao-cao.ts`
- Mã nằm lẫn trong câu chữ: `web/src/tim-ma.ts` tách ra, hỏi `GET /api/tim-ma` một lượt cho cả trang; máy chủ chỉ trả mã mà người đang xem mở được
- Phiếu mới thay phiếu cũ (sửa hóa đơn, gộp đơn): thứ gắn với phiếu cũ mà không nằm trong sổ nào thì chuyển ở `server/theo-phieu-moi.ts`. Thêm bảng trỏ tới phiếu hoặc phiếu thu thì xem lại tệp này

## API

`method path | việc | quyền | luồng`

- POST /api/dang-nhap, POST /api/dang-xuat, GET /api/toi | phiên | mọi người |
- GET /api/hang-hoa/tim | tìm tại quầy và lập phiếu | đăng nhập | F01 F02
- GET, POST /api/hang-hoa; GET, PUT, DELETE /api/hang-hoa/:id; GET /api/hang-hoa/:id/the-kho | hàng hóa | hang.xem, hang.sua |
- GET, POST /api/nhom-hang; GET, POST, PUT /api/bang-gia | danh mục | hang.sua, gia.sua |
- POST /api/ban-hang | bán, sửa hóa đơn | ban.tao | F01
- POST /api/tra-hang | khách trả | tra_hang.tao | F03
- POST /api/nhap-hang, /api/tra-nhap | mua | nhap.tao | F02
- POST /api/kiem-kho, /api/xuat-huy, /api/chuyen-hang, /api/chuyen-hang/:id/nhan | kho | kho.* | F04 F05
- GET /api/chung-tu, GET /api/chung-tu/:id, POST /api/chung-tu/:id/huy | mọi loại phiếu | theo loại, chung_tu.huy |
- GET, POST, PUT /api/doi-tac; GET /api/doi-tac/:id/so-no; POST /api/doi-tac/:id/thanh-toan, /dieu-chinh | đối tác, công nợ | khach.*, ncc.* | F06
- GET, POST /api/so-quy; POST /api/so-quy/:id/huy | quỹ | quy.xem, quy.lap |
- GET /api/bao-cao/tong-quan, /cuoi-ngay, /ban-hang, /kho, /cong-no, /tai-chinh | báo cáo | bao_cao.xem | F07
- GET, PUT /api/thiet-lap; /api/nguoi-dung; /api/vai-tro; /api/chi-nhanh; GET /api/nhat-ky | thiết lập | thiet_lap.sua |

## Những phần dễ cắn

- "Ngày" trong báo cáo: theo Asia/Ho_Chi_Minh, không theo giờ máy chủ
- Bấm hai lần, gửi lại: `khoa_lap` duy nhất + khóa tư vấn trong giao dịch
- Hai máy bán món cuối cùng: khóa dòng `ton_kho` theo thứ tự id hàng, kiểm tồn sau khi khóa
- Giá vốn khi tồn âm rồi nhập: lấy giá nhập mới, phần chênh ghi cột `dieu_chinh`
- Hủy phiếu nhập khi hàng đã bán: chặn nếu tồn không đủ
- Trả hàng nhiều lần: lần trả cuối lấy phần tiền còn lại để tổng hoàn đúng bằng tiền đã mua
- Tìm tiếng Việt không dấu: lưu sẵn cột `ten_tim`
- Sao lưu, chuyển dữ liệu thật từ app gốc: bước deploy, cần chủ dự án đồng ý

## Sửa

- Danh sách trống trong kỳ nhưng kỳ khác có dữ liệu: nút tìm toàn thời gian | keep
- Khách dùng chung cả chuỗi | later (hỏi chủ dự án)
- Người thường hủy, sửa chứng từ mà chủ không biết: mặc định chỉ chủ cửa hàng hủy, mọi lần đều vào lịch sử | fix

## Thứ tự xây

Lát 1  T001 T002 T003 T006 T007 T013 T029 · chung_tu, ton_kho, the_kho, phieu_quy, so_no · /ban-hang · đăng nhập, thêm hàng, bán, tồn giảm
Lát 2  T011 T010 T009 T004 T005 T008 · hủy, sửa, trả hàng, in, nhiều hóa đơn, phím tắt
Lát 3  T012 T014 T015 T016 T022 T030 · hàng hóa, mua hàng, nhà cung cấp
Lát 4  T017 T018 T019 · kho
Lát 5  T020 T021 T023 T024 · khách, công nợ, sổ quỹ
Lát 6  T025 T026 T027 T028 T037 · báo cáo
Lát 7  T031 T032 T036 T038 T042 · phân quyền, bảng giá, ca, thiết lập, lịch sử
Lát 8  T033 T034 T035 T039 · file Excel, tem, đặt hàng, offline
Lát 9  T040 T041 T043 T044 T045 · khuyến mại, điểm, nhân viên, đặt nhập, mẫu in
Lát 10 T051 T052 T053 T054 T055 · vai_tro, nguoi_dung_chi_nhanh, chi_nhanh.khoa_so · thiết lập
Lát 11 T046 T056 T062 T063 T064 · thanh_phan, chung_tu_tp, lo_hang, the_lo · hàng hóa
Lát 12 T065 T066 T067 · giao_hang, sua_chua · đổi hàng, giao hàng, bảo hành
Lát 13 T068 T069 T070 T071 T072 · nhom_khach, voucher · bán hàng
Lát 14 T057 T058 T059 T060 T061 · nhan_vien, ca_truc, lich_lam, bang_hoa_hong · nhân viên
Lát 15 T048 · chỉ đọc · phân tích
