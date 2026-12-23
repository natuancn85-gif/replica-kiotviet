# Dữ liệu cá nhân trong Sổ Quầy

Lập theo Nghị định 13/2023/NĐ-CP. Người chịu trách nhiệm: chủ cửa hàng.

| Của ai | Dữ liệu | Để làm gì | Ai xem được | Giữ bao lâu |
|---|---|---|---|---|
| Khách hàng | Tên, điện thoại, địa chỉ, email, mã số thuế | Ghi nợ, giao hàng, bảo hành, tích điểm, xuất hóa đơn | Người có quyền khách hàng; người bán chỉ thấy số điện thoại đã che bớt | Tới khi khách yêu cầu xóa |
| Người nhận hàng | Tên, điện thoại, địa chỉ | Giao hàng | Người có quyền giao hàng | Như trên |
| Nhà cung cấp, bên giao hàng | Tên, điện thoại, địa chỉ, mã số thuế | Mua hàng, công nợ | Người có quyền nhập hàng | Khi còn làm ăn, sau đó 10 năm theo chứng từ |
| Nhân viên | Tên, điện thoại, email, ngày làm, lương | Chấm công, trả lương, phân quyền | Người có quyền chấm công, lương | 10 năm sau khi nghỉ, theo chứng từ lương |
| Người nộp, nhận tiền khác | Tên, điện thoại, địa chỉ | Ghi phiếu thu, chi, mua dịch vụ | Người có quyền sổ quỹ | Khi còn giao dịch, sau đó 10 năm theo chứng từ |
| Người chuyển khoản | Nội dung chuyển khoản, có khi kèm tên | Khớp tiền về với hóa đơn | Người có quyền xem sổ quỹ | Tới khi khách yêu cầu xóa |
| Người dùng app | Tên đăng nhập, mật khẩu đã băm, địa chỉ mạng, tên máy | Đăng nhập, báo máy lạ | Chính họ và chủ cửa hàng | Phiên hết hạn và máy xin vào mà không được duyệt bị dọn hằng ngày; máy đã duyệt giữ tới khi bị gỡ; nhật ký thao tác giữ từ 10 năm |
| Khách nhận tin Zalo | Có đồng ý không, lúc nào, ai ghi; tin nào đã gửi | Nhắn cảm ơn, báo điểm | Người có quyền khách hàng; danh sách tin chỉ chủ xem | Đồng ý: tới khi khách yêu cầu xóa. Tin đã gửi: 1 năm |

Bảng có dữ liệu cá nhân: `chi_nhanh`, `doi_tac`, `giao_hang`, `nguoi_dung`, `nguoi_nop_nhan`, `nhan_vien`, `phien`, `su_kien`, `thiet_bi_nguoi`. Bài thử báo đỏ khi có bảng mới chứa điện thoại, địa chỉ, email mà chưa ghi vào dòng này.

Khi chủ cửa hàng nối Zalo, tên nhân viên, tên đăng nhập, loại máy, giờ và mã 6 số của lần xin vào máy mới được gửi qua dịch vụ Zalo Bot về Zalo của chủ. Không gửi dữ liệu khách hàng. Không muốn gửi thì bấm **Bỏ nối Zalo** ở **Thiết lập, An ninh**.

Bảng `khach_da_xem` ghi hôm nay ai đã xem đủ số điện thoại của những khách nào (chỉ mã hồ sơ, không có số). Người không có quyền xuất dữ liệu xem đủ số của tối đa 300 khách mỗi ngày; quá mức thì số bị che và chủ được báo. Dòng của ngày cũ tự xóa.

Tin nhắn ngân hàng: chỉ giữ số tiền, giờ, số cuối tài khoản và nội dung chuyển khoản. Bản gốc, số dư và tin có mã xác nhận không được lưu.

## Chuyển cho Zalo

Khi chủ bật nhắn Zalo và khách đã đồng ý, app gửi cho Zalo: số điện thoại, tên khách, số hóa đơn, ngày mua, số tiền, điểm. Không gửi địa chỉ, công nợ hay món hàng đã mua. Khách chưa đồng ý thì không có gì được gửi đi. Khách rút lại thì bỏ tích ô **Khách đồng ý nhận tin Zalo**, tin đang chờ cũng dừng.

Trang tự xem điểm mở bằng mã ngẫu nhiên riêng của từng khách, không tra được bằng số điện thoại. Trang chỉ hiện tên viết tắt, số điểm và 10 lần đổi điểm gần nhất. Ai cầm đường dẫn đều mở được, nên lỡ lộ thì đổi mã trong hồ sơ khách.

**Không thu:** số căn cước, ngày sinh, ảnh khách, vị trí. Bài thử `test/an-ninh.test.ts` 1.25 báo đỏ nếu có ai thêm cột căn cước.

## Khách yêu cầu xóa

1. Chủ cửa hàng mở **Khách hàng**, bấm vào tên khách, thu hoặc điều chỉnh nợ về 0.
2. Bấm **Xóa dữ liệu cá nhân**. Tên, điện thoại, địa chỉ bị xóa ở hồ sơ, phiếu giao hàng, sổ quỹ và nội dung chuyển khoản đã khớp với khách đó hoặc có ghi mã hóa đơn, số điện thoại của khách đó; ô đồng ý nhận tin Zalo và trang xem điểm cũng mất. Hóa đơn vẫn còn nhưng không còn tên.
3. Khách có thể đã chuyển khoản mà không ghi mã hóa đơn, app không biết khoản đó của ai. Mở **Chuyển khoản**, **Tiền về**, gõ tên khách không dấu vào ô tìm. Khoản nào đúng của khách thì bấm vào dòng đó, bấm **Xóa nội dung**.
4. Bản sao lưu cũ vẫn chứa dữ liệu đó cho tới khi hết hạn giữ. Nói rõ điều này với khách.

## Khi bị lộ dữ liệu

Làm theo mục **Nghi bị lộ dữ liệu** trong `so-tay-su-co.md`. Nghị định yêu cầu báo cơ quan chức năng trong 72 giờ kể từ khi biết.
