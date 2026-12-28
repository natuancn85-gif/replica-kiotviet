# Theo dõi tiền chuyển khoản

Khách chuyển khoản, ngân hàng nhắn tin về iPhone. iPhone chuyển tin đó sang máy Mac mini đang chạy Sổ Quầy. Một chương trình nhỏ trên Mac mini đọc tin của ngân hàng rồi đưa vào app. App tự khớp với hóa đơn. Hóa đơn ghi chuyển khoản mà không thấy tiền thì hiện cảnh báo.

Mọi thứ nằm trong máy Mac mini, không phải mở thêm đường nào ra mạng và không tốn phí dịch vụ.

## Nên biết trước khi bật

- **Mọi tin nhắn SMS của iPhone, kể cả mã OTP của ngân hàng, sẽ hiện trên Mac mini.** Đây là cách Apple làm, không chọn riêng từng người gửi được. Ai mở được máy đó là đọc được. Hãy đặt mật khẩu máy, để máy tự khóa màn hình, và chỉ đưa mật khẩu cho người bạn tin.
- **Chương trình nhỏ cần quyền "Toàn quyền truy cập ổ đĩa".** macOS không có quyền nào nhỏ hơn cho việc đọc Tin nhắn. Chương trình chỉ mở kho Tin nhắn để đọc, chỉ hỏi tin của những tên ngân hàng bạn khai, bỏ mọi tin có mã xác nhận, không sửa và không xóa gì. Mã nguồn ở `van-hanh/mac/doc-tin.js`.
- **App không giữ** số dư, mã OTP hay bản gốc tin nhắn. App chỉ giữ số tiền, giờ, vài số cuối tài khoản và nội dung chuyển khoản.
- **Tin nhắn SMS có thể bị giả tên người gửi.** Kẻ gian có thể gửi tin mang tên ngân hàng. Với khoản tiền lớn, hãy mở app ngân hàng xem lại trước khi giao hàng.
- Có ngân hàng không nhắn SMS cho khoản nhỏ. Hỏi ngân hàng xem mức thấp nhất được nhắn là bao nhiêu và phí hằng tháng.

## Cài lần đầu, khoảng 20 phút

Bạn cần: iPhone nhận tin ngân hàng, máy Mac mini chạy Sổ Quầy, mật khẩu Apple ID, mật khẩu máy Mac.

### Bước 1. Cho Mac mini đăng nhập cùng Apple ID với iPhone

1. Trên Mac mini, đăng nhập đúng tài khoản máy đang chạy Sổ Quầy.
2. Bấm biểu tượng kính lúp ở góc trên bên phải màn hình, gõ `Tin nhắn` (hoặc `Messages`), nhấn **Enter**.
3. Máy hỏi Apple ID thì gõ đúng Apple ID và mật khẩu đang dùng trên iPhone. Có mã gửi về iPhone thì gõ mã đó.
4. Bấm chữ **Tin nhắn** ở góc trên bên trái, chọn **Cài đặt**, mở mục **iMessage**. Kiểm tra Apple ID ở đó có giống trên iPhone không.

### Bước 2. Bật chuyển tiếp tin nhắn trên iPhone

1. Mở **Cài đặt** trên iPhone, bấm **Ứng dụng**, bấm **Tin nhắn**. iPhone đời cũ thì **Tin nhắn** nằm ngay trong **Cài đặt**.
2. Bấm **Chuyển tiếp tin nhắn văn bản**.
3. Gạt công tắc cạnh tên **Mac mini** sang bật. Mac mini hiện một mã thì gõ mã đó vào iPhone.
4. Không thấy mục này: tắt **iMessage** rồi bật lại, bấm **Gửi và nhận**, đăng nhập Apple ID, rồi làm lại từ đầu bước này.
5. Thử: nhờ người khác nhắn một tin SMS thường vào số của bạn. Tin phải hiện trên cả Mac mini.

### Bước 3. Khai số tài khoản ngân hàng trong app

1. Mở Sổ Quầy bằng tài khoản chủ, bấm **Thiết lập**, chọn **Tài khoản ngân hàng**.
2. Mỗi tài khoản nhận tiền phải có **Số tài khoản** đúng. App dựa vào các số cuối trong tin nhắn để biết tiền vào tài khoản nào.

### Bước 4. Bật theo dõi trong app

1. Bấm **Chuyển khoản** trên thanh menu, bấm **Cài đặt**.
2. Ở ô **Cách nhận tin**, chọn **Tự đọc tin nhắn ngân hàng trên máy chủ**.
3. Ở ô **Tên ngân hàng gửi tin**, gõ đúng tên hiện ở đầu tin nhắn ngân hàng trên iPhone, ví dụ `Vietcombank`. Có hai ngân hàng thì cách nhau bằng dấu phẩy.
4. Bấm **Tạo khóa kết nối**. Hộp hiện ra một dãy chữ và số. Bấm **Chép khóa**. Khóa này chỉ hiện một lần.
5. Bấm **Tôi đã dán xong**, rồi bấm **Lưu cài đặt**. Khóa vẫn nằm trong bộ nhớ chép, đừng chép thứ khác trước khi xong bước 5.

Làm bước này ngay trên Mac mini thì bước sau dán được luôn.

### Bước 5. Cài chương trình đọc tin trên Mac mini

1. Mở **Finder**, vào thư mục cài Sổ Quầy, mở thư mục `van-hanh`, rồi mở `mac`.
2. Bấm đúp vào tệp `cai-doc-tin.command`. Máy báo không mở được thì bấm chuột phải vào tệp đó, chọn **Mở**, rồi bấm **Mở** lần nữa.
3. Một cửa sổ chữ hiện ra, sau đó là hộp **Đọc tin ngân hàng**. Bấm vào ô trống, nhấn **Command** cùng **V** để dán khóa, bấm **Tiếp tục**.
4. Chờ tới dòng **Bước 4 trên 4**. Máy tự mở cửa sổ **Toàn quyền truy cập ổ đĩa** và một cửa sổ Finder có biểu tượng **Doc Tin Ngan Hang**.
5. Kéo biểu tượng **Doc Tin Ngan Hang** thả vào danh sách ở cửa sổ kia. Máy hỏi mật khẩu thì tự gõ. Gạt công tắc cạnh tên đó sang bật.
6. Quay lại cửa sổ chữ, chờ dòng **XONG**. Đóng cửa sổ được rồi.

### Bước 6. Thử

1. Bán thử một món ở quầy, chọn **Chuyển khoản**, bấm **Hiện mã QR**, dùng điện thoại khác quét và chuyển thật. Chọn số tiền đủ lớn để ngân hàng có nhắn SMS.
2. Bấm **Thanh toán** để lưu hóa đơn.
3. Trong khoảng một phút sau khi có tin nhắn, mở **Chuyển khoản, Tiền về**. Khoản tiền phải hiện và có chữ **Đã khớp**.
4. Thử xong, hủy hóa đơn thử và chuyển trả tiền.

## Dùng hằng ngày

- **Dải đỏ ở đầu trang** báo có bao nhiêu khoản chuyển khoản quá 15 phút chưa thấy tiền. Bấm **Xem ngay**. Số phút này đổi được ở **Cài đặt**.
- **Chưa thấy tiền:** mở app ngân hàng xem. Tiền đã về thật thì bấm vào dòng đó, bấm **Đã xem, thôi cảnh báo** và ghi lý do. Tiền không về thì gọi khách hoặc hỏi người lập hóa đơn.
- **Tiền về, chưa khớp:** bấm vào dòng đó. App ghi rõ vì sao chưa khớp. Bấm **Chọn hóa đơn để khớp**, đánh dấu hóa đơn đúng, bấm **Khớp**. Tiền góp vốn, tiền cho vay thì bấm **Không phải tiền bán hàng**.
- **Khớp nhầm:** bấm **Gỡ khớp**, ghi lý do, rồi chọn lại.
- **Không có tin nhắn tự động:** bấm **Dán tin nhắn**, dán từng tin ngân hàng vào. App hỏi lại khi đã có một khoản giống vậy; chỉ bấm **Khoản khác, vẫn ghi** khi khách chuyển hai lần thật.
- **Tin có hai số tiền cùng dấu cộng, hoặc tiền ngoại tệ:** app không đoán nên bỏ qua. Hóa đơn đó nằm ở cảnh báo, hãy mở app ngân hàng xem rồi xử lý bằng tay.

Khách phải giữ nguyên nội dung chuyển khoản trong mã QR, ví dụ `Thanh toan SQ1A2B3C4D`. App dựa vào mã đó để khớp. Mã QR in trên giấy có số hóa đơn, cũng khớp được.

## App tự khớp khi nào

Máy chỉ tự khớp khi đủ cả bốn điều: nội dung có mã của đúng một hóa đơn, đúng số tiền, đúng tài khoản, và hóa đơn đó chưa nhận tiền lần nào. Các trường hợp sau chờ người xem: không có mã, chuyển thiếu, chuyển thừa, chuyển hai lần, một lần chuyển cho nhiều hóa đơn, tiền vào tài khoản khác, tiền hoàn, hóa đơn đã hủy.

Khớp chỉ là đối chiếu. **Sổ quỹ và công nợ không thay đổi**, vì tiền đã được ghi lúc lập hóa đơn. Hủy hóa đơn thì khoản tiền tự quay về danh sách chờ. Sửa hóa đơn mà số tiền chuyển khoản và tài khoản vẫn như cũ thì khoản tiền đi theo hóa đơn mới; đã đổi một trong hai thì cũng quay về danh sách chờ.

Người có quyền xem sổ quỹ mới thấy menu này. Người có quyền lập phiếu thu chi mới khớp và thôi cảnh báo được. Thu ngân không có hai quyền đó, nên không tự gạt được cảnh báo của hóa đơn mình lập.

## Khi app báo không nhận được tin

1. Mac mini có đang bật và đã đăng nhập không. Máy vừa khởi động lại thì phải có người gõ mật khẩu vào máy.
2. Mở **Tin nhắn** trên Mac mini. Tin ngân hàng mới không hiện thì xem lại bước 2: iPhone phải bật và có mạng.
3. Mở **Cài đặt hệ thống, Quyền riêng tư và bảo mật, Toàn quyền truy cập ổ đĩa**. Công tắc cạnh **Doc Tin Ngan Hang** phải bật.
4. Vẫn không được: bấm **Tạo khóa kết nối mới** ở **Cài đặt**, rồi làm lại bước 5 ở trên. Có sẵn tên trong danh sách quyền thì bấm dấu trừ bỏ ra rồi kéo vào lại.

App tắt hay máy tắt thì không mất tin. Khi chạy lại, chương trình gửi bù các tin chưa gửi. Tin gửi hai lần app chỉ ghi một lần.

## Gỡ ra

Bấm đúp `van-hanh/mac/go-doc-tin.command`, bỏ tên **Doc Tin Ngan Hang** khỏi danh sách quyền, rồi chọn **Tắt** ở **Chuyển khoản, Cài đặt**.
