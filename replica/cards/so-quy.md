# Thẻ tính năng: sổ quỹ

### T023 Sổ quỹ: đầu kỳ, thu, chi, tồn quỹ
Ưu tiên: must · mục RT15 AC60 AC61 TB20 RL20
Kích hoạt: S18 mở menu Sổ quỹ
Đường đi: GET /api/so-quy -> phieu_quy
Quy tắc: R15 tồn cuối = đầu kỳ + thu − chi; phiếu đã hủy vẫn hiện nhưng ghi bằng dòng đảo tại ngày hủy
Trạng thái: trống · có dữ liệu · lọc theo quỹ
Tác động: chỉ đọc
Ví dụ: đầu kỳ 1.000.000, thu 42.560, chi 15.000 -> 1.027.560
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-037

### T024 Lập phiếu thu, phiếu chi và hủy phiếu
Ưu tiên: must · mục AC62 AC63 TB21
Kích hoạt: S18 nút Phiếu thu | Phiếu chi
Đường đi: POST /api/so-quy -> phieu_quy
Quy tắc: số tiền > 0; có ô tính vào kết quả kinh doanh; phiếu sinh từ chứng từ không hủy tay
Trạng thái: trống · đang lưu · số tiền 0 bị chặn
Tác động: phieu_quy · nhat_ky
Ví dụ: chi tiền điện 350.000 có hạch toán -> chi phí báo cáo tài chính +350.000
Bằng chứng: OBSERVED sổ xem tài khoản của chủ dự án, mục KV-053

