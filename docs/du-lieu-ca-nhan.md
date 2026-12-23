# Dữ liệu cá nhân trong Sổ Quầy

Lập theo Nghị định 13/2023/NĐ-CP. Người chịu trách nhiệm: chủ cửa hàng.

| Của ai | Dữ liệu | Để làm gì | Ai xem được | Giữ bao lâu |
|---|---|---|---|---|
| Khách hàng | Tên, hai số điện thoại, địa chỉ, tỉnh, phường xã, email, Facebook, mã số thuế, tên công ty | Ghi nợ, giao hàng, bảo hành, tích điểm, xuất hóa đơn | Người có quyền khách hàng hoặc quyền xuất dữ liệu; người bán chỉ thấy tên, địa chỉ và số điện thoại đã che bớt | Tới khi khách yêu cầu xóa |
| Khách hàng, ô không bắt buộc | Ngày sinh, giới tính, số căn cước, ảnh | Chúc sinh nhật, lập hợp đồng hoặc hóa đơn cần căn cước, nhận mặt khách quen | Chỉ người có quyền khách hàng hoặc quyền xuất dữ liệu | Tới khi khách yêu cầu xóa |
| Khách hàng, thông tin xuất hóa đơn | Tên người mua, tên công ty, mã số thuế, địa chỉ, số căn cước, số hộ chiếu, email, điện thoại, ngân hàng, số tài khoản | Xuất hóa đơn theo yêu cầu của khách | Như trên | Tới khi khách yêu cầu xóa |
| Khách hàng, nơi nhận hàng khác | Người nhận, điện thoại, địa chỉ của tối đa 20 nơi | Giao hàng | Như trên | Tới khi khách yêu cầu xóa |
| Khách được tặng, mua voucher | Mã voucher gắn với khách | Biết đã phát mã cho ai | Người có quyền sửa khuyến mại, chỉ thấy khách của chi nhánh đang xem | Mã giữ lại; tên khách mất khi khách yêu cầu xóa |
| Người nhận hàng | Tên, điện thoại, địa chỉ | Giao hàng | Người có quyền giao hàng | Như trên |
| Nhà cung cấp, bên giao hàng | Tên, điện thoại, địa chỉ, email, tên công ty, mã số thuế, số căn cước, ảnh | Mua hàng, công nợ | Người có quyền nhập hàng; số căn cước, ảnh chỉ người có quyền sửa nhà cung cấp hoặc quyền xuất dữ liệu | Khi còn làm ăn, sau đó 10 năm theo chứng từ |
| Nhân viên | Tên, điện thoại, email, ngày làm, mã chấm công, ngày sinh, giới tính, địa chỉ, tỉnh, phường xã, Facebook, ảnh | Chấm công, liên hệ, phân quyền | Người có quyền hồ sơ, chấm công hoặc quyền xem lương | 10 năm sau khi nghỉ, theo chứng từ lương |
| Nhân viên, phần kín | Lương, tiền ứng, số căn cước, số tài khoản, ngân hàng, chủ tài khoản | Ký hợp đồng, trả lương | Chỉ người có quyền xem lương; người chỉ có quyền chấm công không thấy và không sửa được | Như trên |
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

**Chỉ ghi khi cần:** số căn cước, ngày sinh, giới tính, ảnh khách không bắt buộc. Chỉ hỏi khi có việc dùng tới, và nói cho khách biết để làm gì. Muốn tìm theo số căn cước phải gõ đủ số. Ảnh không gửi kèm danh sách, mỗi lần mở đều kiểm quyền. Số căn cước chỉ được nằm ở hồ sơ khách, nhà cung cấp và hồ sơ nhân viên; bài thử `test/an-ninh.test.ts` 1.25 báo đỏ nếu có ai thêm cột căn cước ở bảng khác.

**Nhân viên nghỉ việc:** hồ sơ được giữ và ghi là đã nghỉ, vì còn chấm công, lương, tạm ứng phải đối chiếu. Hồ sơ chưa có chấm công, lương thì bấm **Xóa** là mất hẳn mọi ô. Người đã nghỉ muốn bỏ ảnh, Facebook, địa chỉ, số căn cước, số tài khoản thì mở hồ sơ, xóa trống các ô đó rồi bấm Lưu; công và lương đã ghi vẫn còn. Đổi tài khoản nhận lương có ghi vào nhật ký, không ghi số tài khoản.

**Không thu:** vị trí của khách.

## Khách yêu cầu xóa

1. Chủ cửa hàng mở **Khách hàng**, bấm vào tên khách, thu hoặc điều chỉnh nợ về 0.
2. Bấm **Xóa dữ liệu cá nhân**. Mọi ô của hồ sơ bị xóa: tên, hai số điện thoại, địa chỉ, email, Facebook, ngày sinh, giới tính, số căn cước, ảnh, thông tin xuất hóa đơn, nơi nhận hàng khác, ghi chú. Tên, điện thoại, địa chỉ cũng bị xóa ở phiếu giao hàng, sổ quỹ và nội dung chuyển khoản đã khớp với khách đó hoặc có ghi mã hóa đơn, số điện thoại của khách đó; ô đồng ý nhận tin Zalo và trang xem điểm cũng mất. Hóa đơn vẫn còn nhưng không còn tên.
3. Khách đó cũng là nhà cung cấp thì hồ sơ nhà cung cấp là hồ sơ riêng, vẫn còn. Muốn xóa thì mở **Nhà cung cấp** rồi sửa hoặc xóa hồ sơ đó.
4. Khách có thể đã chuyển khoản mà không ghi mã hóa đơn, app không biết khoản đó của ai. Mở **Chuyển khoản**, **Tiền về**, gõ tên khách không dấu vào ô tìm. Khoản nào đúng của khách thì bấm vào dòng đó, bấm **Xóa nội dung**.
5. Bản sao lưu cũ vẫn chứa dữ liệu đó cho tới khi hết hạn giữ. Nói rõ điều này với khách.

## Khi bị lộ dữ liệu

Làm theo mục **Nghi bị lộ dữ liệu** trong `so-tay-su-co.md`. Nghị định yêu cầu báo cơ quan chức năng trong 72 giờ kể từ khi biết.
