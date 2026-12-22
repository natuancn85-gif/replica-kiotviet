# Nhật ký thay đổi

Mỗi bản phát hành một mục, bản mới nhất ở trên cùng. Số bản lấy từ `package.json` và hiện ở góc dưới thanh menu.

## 1.0.1 (22/12/2026)

- Đổi hoặc đặt lại mật khẩu thì mã PIN cũ bị xóa trên mọi máy. Tài khoản bật xác thực hai bước vào bằng PIN cũng phải nhập mã.
- Hóa đơn bán lúc mất mạng có giá, tồn hoặc công nợ khác thường phải có người quản lý duyệt, và chủ được báo ở mục An ninh.
- Kiểm kho: nếu kho thay đổi trong lúc đếm thì hỏi lại từng món đã đếm trước hay sau, rồi mới ghi sổ.
- Thu hộ: tính lại số khách còn thiếu lúc bấm Đã giao.
- Mọi chỗ thu, chi tiền đều chọn được đúng tài khoản ngân hàng. Hoàn cọc mặc định ra khỏi tài khoản đã nhận cọc.
- Xếp khách vào nhóm giảm giá cần quyền giảm giá. Đổi hạn mức nợ cần quyền điều chỉnh công nợ.
- Báo cáo lãi tính thêm phần chênh giá vốn khi bán lúc kho âm.
- Mật khẩu của chính mình chỉ đổi ở mục Tài khoản của tôi, nơi có hỏi mật khẩu đang dùng.
- Chặt lại phân quyền ở phần người dùng, chi nhánh, hồ sơ nhân viên, phiếu của người khác và danh sách khách.

## 1.0.0 (22/12/2026)

- Viết lại từ đầu: bán hàng, nhập hàng, kho, trả hàng, công nợ, sổ quỹ, ca làm việc, nhân viên, lương, báo cáo, phân tích.
- Thuế theo từng mặt hàng, bảng kê thuế tháng và quý, danh sách hóa đơn điều chỉnh, tự đối soát hằng ngày, đối chiếu cuối tháng.
- Đăng nhập bằng PIN trên máy đã nhớ, xác thực hai bước, quên mật khẩu, báo việc lạ cho chủ, nhật ký chống sửa lén.
- Gói cài máy chủ: HTTPS, sao lưu có mã hóa 5 lần một ngày, phục hồi tới từng phút, cập nhật tự quay về bản cũ khi hỏng.
