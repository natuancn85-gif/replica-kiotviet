# Mô hình rủi ro

## Tài sản cần giữ

1. Sổ tiền, sổ kho, sổ nợ: sai là mất tiền thật.
2. Danh sách khách và giá vốn: lộ là mất khách, mất lợi thế.
3. Khả năng bán hàng: app ngừng là quầy đứng.
4. Khóa phục hồi, mật khẩu cơ sở dữ liệu, khóa mã hóa, khóa nối Zalo.

## Ai có thể gây hại, bằng đường nào

| Người | Đường tấn công | Biện pháp đang có | Rủi ro còn lại |
|---|---|---|---|
| Người ngoài internet | Dò mật khẩu | Khóa sau 5 lần sai, chặn địa chỉ mạng sau 20 lần, mã hai bước, báo chủ | Nhân viên đưa mật khẩu cho người khác |
| Người ngoài internet | Đoán ra mật khẩu 123456 lúc chế độ thử đang bật | App từ chối mọi máy không ở địa chỉ mạng nhà; thiếu địa chỉ thì không bật được; tắt là 123456 hết dùng | Khách dùng nhờ wifi nhà vào được; chủ chỉ biết qua báo động máy mới |
| Người ngoài internet | Vào bằng 123456 lúc chế độ thử mở cho cả internet | Hạn số máy, báo động máy mới, tự sao lưu trước khi mở, chặn đổi tài khoản chủ, mã hai bước và khóa kết nối; khóa lại là đuổi hết | Xem, sửa được sổ trong lúc mở. Chủ dự án chấp nhận vì sổ chỉ có số liệu thử |
| Người ngoài internet | Nhập sai mật khẩu nhiều lần | Máy quen và máy lạ có số đếm lần sai riêng | Chủ chưa có máy quen nào thì phải đợi 5 phút |
| Người có mật khẩu của nhân viên | Đăng nhập từ máy lạ | Mỗi tài khoản 2 máy đã duyệt (chủ 7 máy); máy lạ phải có mã 6 số mà chỉ chủ cửa hàng nhận; sai 5 lần thì hỏng mã, sai 15 lần một giờ thì tạm dừng | Chủ đọc mã cho người gọi điện giả làm nhân viên |
| Người có mật khẩu và mã hai bước của chủ | Đăng nhập từ máy lạ, không cần mã duyệt | Vẫn trong hạn 7 máy; máy mới của chủ luôn có báo động an ninh trên các máy khác | Cầm được cả mật khẩu và điện thoại của chủ thì vào được |
| Nhân viên | Chép dấu nhận máy sang máy thứ ba | Dấu đổi mới mỗi lần vào, hai bên không cùng dùng được, dấu cũ bị đưa ra hoặc dấu được dùng từ loại máy khác thì chủ được báo | Chép sang máy cùng loại thì phải đợi máy gốc vào lại mới có báo |
| Người giữ máy đã bị gỡ | Tắt mạng, mở lại app để xem khách và nợ đã lưu | Máy có mạng là bị xóa dữ liệu đã lưu, chỉ giữ hóa đơn chưa gửi | Máy không bao giờ nối mạng lại thì không xóa từ xa được |
| Người ngoài internet | Chèn câu lệnh SQL, mã độc vào trang | Mọi truy vấn dùng tham số, CSP cấm mã chèn thẳng, bài thử quét mã, CodeQL | Lỗ hổng mới trong thư viện; Dependabot báo hằng tuần |
| Người ngoài internet | Gọi dồn làm nghẽn | Giới hạn tần suất từng đường dẫn, giới hạn cỡ dữ liệu | Tấn công băng thông lớn, một máy chủ không chống được |
| Người ngoài internet | Vào qua Cloudflare Tunnel, tự khai địa chỉ mạng giả để né chặn | Đường hầm chỉ nối vào app, không lộ cơ sở dữ liệu; app lấy địa chỉ do Cloudflare ghi sau cùng; máy lạ có đúng mật khẩu vẫn phải có mã của chủ; muốn chặt hơn thì bật thêm Cloudflare Access | Tài khoản Cloudflare bị chiếm thì đổi được đường đi |
| Người ngoài internet | Dò trang xem điểm để biết ai là khách | Mã ngẫu nhiên 32 ký tự cho từng khách, không tra theo số điện thoại, mã sai trả lời giống nhau, chặn dò dồn dập; trang không có số điện thoại, công nợ | Khách tự đưa đường dẫn cho người khác |
| Người lấy được khóa Zalo | Nhắn tin mạo danh cửa hàng, tiêu tiền tin nhắn | Khóa mã hóa trong cơ sở dữ liệu, không màn nào hiện lại, chỉ chủ đổi được; mức tin mỗi ngày | Khóa bị lộ từ trang của Zalo hoặc từ chỗ chủ chép tạm; phải đổi khóa bí mật bên Zalo |
| Thu ngân gian lận | Xóa, sửa hóa đơn để giữ tiền | Hủy cần quyền và lý do, sổ chỉ ghi thêm, nhật ký nối băm, đối soát két lúc kết ca | Bán không nhập vào app; phải kiểm kho mới thấy |
| Thu ngân gian lận | Tự giảm nợ khách, tự cộng điểm | Quyền điều chỉnh nợ tách riêng cho quản lý và kế toán | Quản lý thông đồng |
| Người ngoài internet | Gửi tin báo tiền về giả để hóa đơn thành "đã thấy tiền" | Đường nhận tin chỉ nhận chương trình trên chính máy chủ, có khóa bí mật mã hóa trong cơ sở dữ liệu; gọi qua Cloudflare hoặc cổng HTTPS là bị từ chối; sai khóa thì báo chủ | SMS giả tên ngân hàng gửi thẳng vào điện thoại; khoản lớn phải xem app ngân hàng |
| Thu ngân gian lận | Ghi hóa đơn tiền mặt thành chuyển khoản để giữ tiền | Hóa đơn chuyển khoản không thấy tiền về thì vào cảnh báo; thu ngân không gạt được cảnh báo | Người có quyền sổ quỹ dán tin giả; có ghi tên người dán |
| Người có quyền trên máy chủ | Đọc tin nhắn của chủ trên máy Mac, kể cả OTP | Chương trình chỉ đọc tin của ngân hàng đã khai, bỏ tin OTP | Ai đăng nhập được máy Mac thì mở được Tin nhắn; phải giữ mật khẩu máy |
| Nhân viên chi nhánh khác | Đổi mã số để xem chi nhánh khác | Mọi đường dẫn kiểm chi nhánh ở máy chủ, bài thử quét đủ đường dẫn | Không thấy |
| Nhân viên đã nghỉ | Dùng phiên cũ trên điện thoại | Tắt tài khoản là mọi máy bị đăng xuất | Chủ quên tắt tài khoản |
| Kẻ trộm máy quầy | Mở app trên máy đã nhớ | Phải có PIN, sai 5 lần thì khóa; chủ đăng xuất được từ xa | Đơn chờ gửi lúc mất mạng nằm trên máy |
| Người có quyền trên máy chủ | Sửa thẳng cơ sở dữ liệu | Trigger chặn, chuỗi băm phát hiện, đối soát hằng ngày | Người đó tính lại được cả chuỗi băm; đối chiếu với bản sao lưu ngoài máy |
| Mã độc tống tiền, hỏng ổ cứng | Mất hết dữ liệu | Sao lưu mã hóa 5 lần một ngày ra ngoài máy, thử phục hồi | Nơi cất ngoài cũng bị mã độc nếu luôn cắm vào máy; nên có bản rút ra được |
| Thư viện bị cài mã độc | Chạy mã lạ trong app | Khóa phiên bản, mã băm trong package-lock, app không chạy quyền cao nhất, cơ sở dữ liệu không ra internet | Bản độc mới chưa ai phát hiện |

## Việc của chủ cửa hàng

Phần mềm không tự làm được những việc này: mỗi người một tài khoản, tắt tài khoản khi nghỉ việc, cất khóa phục hồi ngoài máy chủ, xem mục An ninh mỗi tuần, khóa màn hình máy quầy.
