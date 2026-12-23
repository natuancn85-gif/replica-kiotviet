# Tương đương với app gốc, 23/12/2026

## Từng trường dữ liệu (thêm 23/12)

Bảng điểm bên dưới đếm theo tính năng: có màn Khách hàng là tính đủ, dù trong đó thiếu ngày sinh hay người phụ trách. Cách đếm đó đã bỏ sót 408 trường. Từ bản 1.5.0, mỗi cột, ô lọc, ô nhập, nút là một dòng trong `truong.csv`, kèm tệp mã và cách mở tới nó trên màn hình. Thiếu một dòng là bài thử đỏ.

## Từng tính năng

Kết luận: **chạy thử được, chưa kết luận "dùng được"** theo chuẩn của skill, vì chưa so số liệu với app gốc trên cùng một chuỗi việc. Điểm dưới đây chỉ là điểm tính năng, đếm từ bảng tính năng.

features 99.4  (70 counted, must-haves 30 of 30 done)

## By area, weakest first
- báo cáo                       94.7  (8 features)
- thiết lập, bán hàng, giao dịch, hàng hóa, đối tác, sổ quỹ, nhân viên: 100.0 (62 features)

## Missing, in build order
- [could] báo cáo: Hóa đơn điện tử, thuế và kế toán, no  (cần hợp đồng với nhà cung cấp hóa đơn)

## Left out on purpose (not scored)
- Bán online và sàn thương mại điện tử: hợp đồng và mạng lưới đối tác của app gốc, không dựng lại được
- Hóa đơn đầu vào, tin nhắn chăm sóc khách: dịch vụ trả phí riêng của app gốc

## Chưa đo

- Điểm bố cục từng màn hình.
- Số liệu: chưa chạy cùng một chuỗi việc trên hai app.

## Khác app gốc có chủ đích

| việc | bản dựng | lý do |
| --- | --- | --- |
| khách và nhà cung cấp | riêng từng chi nhánh | quyết định QĐ-09 |
| mẫu in | chọn mục, không gõ mã HTML | người dùng không cần biết mã, không chèn được mã lạ |
| khuyến mại | tự lấy mức lợi nhất, không cộng dồn | D8 |
| giao hàng | cập nhật trạng thái bằng tay | nối hãng vận chuyển cần hợp đồng |
| chuyển khoản | hiện mã QR, người bán tự xem tiền về | xác nhận tự động cần dịch vụ của ngân hàng |
