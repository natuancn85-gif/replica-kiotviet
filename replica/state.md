# Trạng thái Replica

target: phần mềm bán hàng KiotViet (bản web chủ dự án đang dùng) @ xem đến 2026-12-22
owner: third-party
goal: dựng lại theo app khác, viết mới từ đầu
stack: chưa có -> TypeScript, Hono, PostgreSQL, React + Vite
size: L
phase: design
coverage: 191 mục · gắn 191 · dead 0 · open 0

Thẻ mục tiêu: TRONG: bán tại quầy, hàng hóa, kho, mua hàng, đối tác, sổ quỹ, báo cáo, thiết lập, phân quyền · NGOÀI: sàn
thương mại điện tử, dịch vụ trả phí · Giữ: quyết định nghiệp vụ QĐ-01 đến QĐ-18 của chủ dự án · KHÔNG dùng mã app cũ ·
Xong = `check.py audit` qua, test xanh, build xanh.

## decisions

- D1: viết mới hoàn toàn trên nhánh riêng `viet-lai-tu-dau-opus56`, không chung lịch sử với main (chủ dự án yêu cầu 22/12)
- D2: câu hỏi về tiền, tồn kho, làm tròn, hủy sửa, bán nợ: lấy theo quyết định QĐ-01, 02, 03, 04, 05, 06, 11, 13, 17 chủ dự án đã chốt, không hỏi lại
- D3 ASSUMED: khách và nhà cung cấp riêng từng chi nhánh (QĐ-09), dù app gốc dùng chung cả chuỗi
- D4 ASSUMED: app nội bộ -> bỏ entrepreneur và launch, brand chỉ chạy bước quét
- D5 ASSUMED: phiên 12 giờ, 30 ngày nếu duy trì đăng nhập; sai 5 lần khóa 5 phút
- D6 ASSUMED: bốn vai trò mẫu: chủ cửa hàng, quản lý, thu ngân, thủ kho; chỉ chủ cửa hàng được hủy chứng từ lúc mới cài
- D7 ASSUMED: nhập file hàng hóa không ghi đè tồn kho của hàng đã có
- D8 ASSUMED: khuyến mại không cộng dồn trên cùng một dòng
- D9 ASSUMED: không có máy chủ dữ liệu thì app tự dùng cơ sở dữ liệu nhúng (PGlite) để chạy thử; chạy thật dùng PostgreSQL

## open

- Khách hàng dùng chung cả chuỗi như app gốc, hay riêng từng chi nhánh như đã chốt (đang làm: riêng)

## gaps

- Lần này chưa xem lại được tài khoản app gốc trên Chrome: đang ở màn hình đăng nhập, chờ chủ dự án bấm vào

## log

- 2026-12-22 recon: bắt đầu
- 2026-12-22 recon: QUA (191 mục, sót 0)
- 2026-12-22 spec: QUA (45 thẻ); điểm dừng (b) không chờ vì câu hỏi tiền, tồn kho đã có QĐ của chủ dự án (D2)
- 2026-12-22 architect: QUA (9 lát)
