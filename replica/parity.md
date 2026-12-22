# Tương đương với app gốc, 22/12/2026

Kết luận: **chạy thử được, chưa kết luận "dùng được"** theo chuẩn của skill, vì chưa so số liệu và chưa so ảnh màn hình với app gốc (tài khoản app gốc đang ở màn hình đăng nhập, chủ dự án bảo làm sau). Điểm dưới đây chỉ là điểm tính năng, đếm từ bảng tính năng.

features 97.6  (48 counted, must-haves 30 of 30 done)

## By area, weakest first
- báo cáo                       87.5  (7 features)
- hàng hóa                      96.0  (10 features)
- thiết lập                    100.0  (8 features)
- bán hàng                     100.0  (13 features)
- giao dịch                    100.0  (4 features)
- đối tác                      100.0  (4 features)
- sổ quỹ                       100.0  (2 features)

## Missing, in build order
- [could] báo cáo: Hóa đơn điện tử, thuế và kế toán, no  (cần hợp đồng với nhà cung cấp hóa đơn)
- [could] báo cáo: Phân tích kinh doanh, no  (để sau: tổng quan và báo cáo đã phủ số liệu chính)
- [could] hàng hóa: Combo, lô và hạn dùng, serial, no  (để sau: chưa dựng, app gốc có)

## Left out on purpose (not scored)
- Bán online và sàn thương mại điện tử: hợp đồng và mạng lưới đối tác của app gốc, không dựng lại được
- Hóa đơn đầu vào, mua dịch vụ, tin nhắn chăm sóc khách: dịch vụ trả phí riêng của app gốc

## Chưa đo

- Điểm bố cục từng màn hình: chưa có ảnh app gốc.
- Số liệu: chưa chạy cùng một chuỗi việc trên hai app.

## Khác app gốc có chủ đích

| việc | bản dựng | lý do |
| --- | --- | --- |
| khách và nhà cung cấp | riêng từng chi nhánh | quyết định QĐ-09 |
| mẫu in | chọn mục, không gõ mã HTML | người dùng không cần biết mã, không chèn được mã lạ |
| khuyến mại | tự lấy mức lợi nhất, không cộng dồn | D8 |
| đổi hàng | trả hàng rồi bán mới | chưa làm bước gộp |
