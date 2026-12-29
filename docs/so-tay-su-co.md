# Sổ tay sự cố

In trang này ra, dán cạnh máy chủ. Điền tên và số điện thoại vào bảng dưới.

## Ai gọi ai

| Thứ tự | Người | Điện thoại | Khi nào |
|---|---|---|---|
| 1 | Quản lý ca đang làm | ............ | Ngay khi thấy lỗi |
| 2 | Chủ cửa hàng | ............ | Quá 10 phút chưa xong, hoặc liên quan tiền, dữ liệu |
| 3 | Người hỗ trợ kỹ thuật | ............ | Chủ cửa hàng gọi |

**Trong lúc chờ, quầy vẫn bán được.** App tự giữ hóa đơn khi mất kết nối và tự gửi khi có lại. Nếu màn hình bán cũng không mở được thì ghi tay: giờ, hàng, số lượng, giá, khách trả bao nhiêu. Có app lại thì nhập vào.

## Trước khi gõ lệnh nào

Ngồi ở máy chủ. Mở ứng dụng **Terminal** (máy Mac: nhấn Command và phím cách, gõ `Terminal`, nhấn Enter). Gõ `cd`, một dấu cách, kéo thư mục Sổ Quầy thả vào, nhấn Enter. Mọi lệnh dưới đây gõ ở cửa sổ đó.

## App không vào được

1. Thử từ một máy khác. Chỉ một máy hỏng thì khởi động lại máy đó, kiểm tra Wi-Fi.
2. Ở máy chủ, xem biểu tượng cá voi Docker có chạy không. Không thấy thì mở **Docker Desktop**, đợi 1 phút.
3. Gõ:
   ```
   docker compose ps
   ```
   Dòng nào không có chữ `running` hoặc `healthy` là phần bị hỏng.
4. Máy bị tắt hay mất điện đúng lúc đang cập nhật thì **đừng** gõ lệnh ở điểm 5. Muốn biết chắc, gõ `ls .dang-cap-nhat`. Hiện ra đúng tên đó là lần cập nhật còn dở: gõ `van-hanh/cap-nhat.sh`, đợi chữ **XONG** là dùng được. Hiện `No such file` thì làm tiếp điểm 5.
5. Gõ:
   ```
   docker compose up -d
   ```
   Đợi 1 phút rồi thử vào app lại.
6. Vẫn hỏng thì gõ lệnh sau, chụp màn hình gửi người hỗ trợ:
   ```
   docker compose logs --tail 50 app csdl
   ```
7. Vừa cập nhật xong thì hỏng: xem mục **Cập nhật hỏng**.

**Đừng** gõ `docker compose down -v`. Chữ `-v` xóa hết dữ liệu.

## App báo đồng hồ máy chủ sai

Dòng báo màu đỏ nằm trên cùng mọi màn hình. Hay gặp sau khi mất điện: máy chủ lên lại mà đồng hồ còn ở ngày cũ. App vẫn mở được, nhưng phiếu lập lúc này ghi sai ngày và mã 6 số không khớp.

1. Ngừng lập phiếu. Khách đang đợi thì ghi tay: giờ, hàng, số lượng, giá, khách trả bao nhiêu.
2. Ở máy chủ, so đồng hồ góc trên bên phải màn hình với điện thoại.
3. Bấm hình quả táo ở góc trên bên trái, chọn **System Settings** (Cài đặt hệ thống), rồi **General** (Cài đặt chung), rồi **Date & Time** (Ngày & Giờ).
4. Tắt rồi bật lại nút **Set time and date automatically** (Tự động đặt ngày giờ). Máy hỏi mật khẩu thì gõ mật khẩu của máy chủ.
5. Sau 1 phút vẫn sai thì xem máy chủ có mạng không, vì máy lấy giờ qua mạng. Chưa có mạng thì tắt nút đó, bấm **Set** (Đặt) ở dòng **Date and time**, gõ ngày giờ theo điện thoại. Có mạng lại thì bật nút lên.
6. Đồng hồ đúng rồi thì đợi 1 phút, tải lại trang app. Dòng báo mất là lập phiếu được. App vẫn báo thì bấm hình cá voi Docker ở thanh trên cùng màn hình máy chủ, chọn **Restart**, đợi 1 phút, tải lại trang.
7. Phiếu lỡ lập lúc sai giờ: tiền, nợ, tồn kho vẫn cộng đủ, chỉ sai ngày. Cần đúng ngày thì hủy phiếu đó rồi lập lại ngay hôm nay.

Muốn khỏi gặp lại thì cắm máy chủ và cục mạng qua một bộ lưu điện (UPS).

## Web báo chỉ mở được trong mạng nhà

Dòng này hiện khi chế độ thử đang bật, chỉ mở trong mạng nhà, và app thấy máy bạn không ở mạng nhà.

1. Trên điện thoại hay máy tính, tắt 4G và VPN, nối vào wifi nhà, rồi tải lại trang.
2. Vẫn không được thì mạng nhà vừa đổi địa chỉ, thường là sau khi modem khởi động lại. Ra máy chủ, bấm đúp tệp **Mo-Lai-Mang-Nha** ở màn hình chính, đợi hiện chữ **XONG**, rồi tải lại trang.
3. Không thấy tệp đó thì mở Terminal, vào thư mục Sổ Quầy và chạy `van-hanh/che-do-thu.sh mang`.

## Đang mở thử cho cả internet mà thấy máy lạ

1. Trên máy chủ, mở Terminal, vào thư mục Sổ Quầy và chạy `van-hanh/che-do-thu.sh bat`. Web khóa về mạng nhà ngay, mọi người bị đăng xuất, máy nhận từ lúc bắt đầu thử bị gỡ hết.
2. Ở trong nhà, đăng nhập lại, xem **Thiết lập**, **An ninh** và danh sách người dùng. Tài khoản lạ thì bỏ dấu Được đăng nhập.
3. Sổ bị sửa bậy thì phục hồi bản sao lưu app đã tự lưu trước lúc mở, theo mục **Phục hồi khi mất hoặc hỏng dữ liệu**.

## Hết thời gian thử, trước ngày bán thật

1. Đang mở cho cả internet thì chạy `van-hanh/che-do-thu.sh bat` trên máy chủ để khóa về mạng nhà trước.
2. Mỗi người đang dùng 123456 vào **Tài khoản của tôi** đổi sang mật khẩu từ 10 ký tự.
3. Trên máy chủ chạy `van-hanh/che-do-thu.sh tat`. Còn ai để 123456 thì lệnh báo tên và chưa tắt.
4. Vào **Thiết lập**, **An ninh** gỡ máy không còn dùng. Xem danh sách người dùng, ai được thêm lúc thử mà không còn dùng thì khóa lại.
5. Nếu đã từng mở cho cả internet, người lạ có thể đã sửa các mục không tự trở lại khi tắt. Xem kỹ: số tài khoản ngân hàng nhận tiền, quyền của từng vai trò, quyền của từng người dùng. Chắc nhất là phục hồi bản sao lưu app tự lưu trước lúc mở, khi các số liệu nhập sau đó không cần giữ.

## Chủ không vào được app vì mất hết máy

Làm ngay tại máy chủ. Người ở nơi khác không dùng được cách này.

1. Trên máy mới, mở app, gõ tên đăng nhập và mật khẩu của chủ. Để nguyên màn hình "Máy này chưa được duyệt". Nếu app hỏi mã trong ứng dụng xác thực thì gõ mã đó; gõ xong mà app báo đã dùng đủ máy thì làm bước 2 đến 4 để gỡ máy đã mất, rồi gõ mã mới trong ứng dụng xác thực là vào được.
2. Ở máy chủ, làm như mục **Trước khi gõ lệnh nào**, rồi gõ:
   ```
   van-hanh/duyet-may.sh
   ```
3. Màn hình hiện mã 6 số của máy đang xin vào, và danh sách máy được dùng có đánh số.
4. Tài khoản đã đủ máy (chủ 7 máy, người khác 2 máy) thì gõ số ở đầu dòng của máy đã mất rồi nhấn Enter để gỡ. Chưa đủ thì chỉ nhấn Enter.
5. Gõ mã 6 số vào máy mới, bấm **Vào máy này**. Mã hết hạn thì bấm **Lấy mã mới** rồi chạy lại lệnh ở bước 2.

## Có lỗi kèm mã

App hiện câu như "Có lỗi xảy ra. Mã tra cứu 46B7V5J8RX". Gõ lệnh sau, thay bằng mã của bạn, rồi gửi kết quả cho người hỗ trợ:
```
docker compose logs app | grep 46B7V5J8RX
```

## Cập nhật hỏng

Lệnh cập nhật tự quay về bản cũ. Nếu nó báo "Bản cũ cũng không lên lại":
```
docker tag so-quay:cu so-quay:moi
docker compose up -d --no-build app gac
```

Lệnh báo `CÓ DỮ LIỆU BỊ MẤT HOẶC BỊ SỬA`: sổ đã được trả về đúng như trước khi cập nhật, app chạy bản cũ, cứ bán bình thường. Gửi tệp `nhat-ky-kiem-du-lieu.txt` cho người hỗ trợ, đừng cập nhật lại cho tới khi có bản sửa.

Mất điện, tắt máy hay lỡ đóng cửa sổ giữa lúc cập nhật: mở máy, đợi Docker chạy, gõ lại `van-hanh/cap-nhat.sh`. Lệnh đưa sổ và bản cũ lên lại trước, rồi cập nhật lại từ đầu. Trước khi gõ lại, app có thể không vào được, đó là cố ý để không đơn nào ghi nhầm chỗ. Quầy vẫn bán được bằng màn hình đang mở, app tự gửi hóa đơn khi có lại.

Lệnh báo "Chưa trả được sổ về như trước": sổ cũ vẫn còn nguyên. Gõ lại lệnh một lần, vẫn vậy thì gọi người hỗ trợ.

Đang bật chế độ thử thì **đừng** lùi về bản 1.5.3 hay cũ hơn: các bản đó không có khóa mạng nhà nên web mở ra internet trong khi còn mật khẩu 123456. Phải lùi thì tắt chế độ thử trước (`van-hanh/che-do-thu.sh tat`).

## Sao lưu hỏng

1. Xem 10 dòng cuối của nhật ký:
   ```
   tail -10 sao-luu/nhat-ky.txt
   ```
   Có chữ `HONG` là lần đó hỏng, `ngoai: KHONG` là chưa chép ra được nơi cất ngoài máy.
2. Kiểm tra ổ cứng ngoài hoặc thư mục đồng bộ có đang cắm, đang chạy, còn chỗ trống không.
3. Chạy lại bằng tay:
   ```
   docker compose exec saoluu /van-hanh/sao-luu.sh tay
   ```
   Kết quả đúng: dòng cuối nhật ký có `tot` và `ngoai: co`.

## Phục hồi khi mất hoặc hỏng dữ liệu

**Chỉ chủ cửa hàng quyết định.** Dữ liệu đang có không bị xóa mà được đổi tên giữ lại.

1. Cắm USB có tệp `khoa-phuc-hoi.txt`, chép tệp đó vào thư mục Sổ Quầy.
2. Chọn bản sao lưu: `ls sao-luu/` rồi chọn tệp có ngày giờ muốn quay về.
3. Tắt app: `docker compose stop app`
4. Chạy lệnh sau, thay tên tệp:
   ```
   docker compose run --rm --user root -v "$PWD/khoa-phuc-hoi.txt:/khoa.txt:ro" -e KHOA_RIENG=/khoa.txt --entrypoint /van-hanh/phuc-hoi.sh saoluu /sao-luu/TEN-TEP.age DONG-Y
   ```
5. Bật app: `docker compose up -d`
6. Mở app, xem hóa đơn cuối cùng, tồn kho vài món, tiền trong sổ quỹ. Nhập lại các hóa đơn bán sau giờ sao lưu.
7. Mọi người đăng nhập lại bằng mật khẩu. Lệnh ở bước 4 in ra một trong hai câu:
   - "Máy đã duyệt được giữ nguyên": không phải làm gì thêm.
   - "Máy đã duyệt lấy theo bản sao lưu": ai bị hỏi mã 6 số thì làm theo mục **Chủ không vào được app vì mất hết máy**. Chủ vào trước, rồi gỡ máy cũ của từng người ở **Thiết lập, An ninh** và đọc mã cho họ.
8. Nếu phục hồi vì có người lạ vào app: máy của người đó có thể vẫn còn trong danh sách đã duyệt. Chủ vào **Thiết lập, An ninh**, bấm **Gỡ máy** ở mọi máy không nhận ra, rồi đổi mật khẩu của tài khoản đó.
9. Xóa tệp `khoa-phuc-hoi.txt` khỏi máy chủ.

Muốn quay về đúng một phút nào đó, nhờ người hỗ trợ dùng `van-hanh/phuc-hoi-toi-luc.sh`. Phải dùng lệnh của bản 1.5.3 trở lên, vì từ bản đó nhật ký ghi được nén; lệnh cũ không đọc được và báo lỗi. Sao lưu hằng ngày không bị ảnh hưởng.

## Sổ lệch

App tự đối soát mỗi ngày và báo ở **Thiết lập, An ninh**. Mở **Báo cáo, Đối soát sổ sách**, bấm vào mục lệch để xem chứng từ nào. Không tự sửa trong cơ sở dữ liệu. Chụp màn hình gửi người hỗ trợ.

## Nghi bị lộ dữ liệu

1. Chủ cửa hàng mở **Thiết lập, An ninh**, bấm **Gỡ máy** ở từng máy lạ.
2. Đổi mật khẩu chủ. Tắt tài khoản nghi bị lộ ở **Thiết lập, Người dùng**.
3. Xem **Lịch sử thao tác**, lọc việc xuất dữ liệu, ghi lại ai xuất, lúc nào.
4. Trong 72 giờ báo Cục An ninh mạng và phòng, chống tội phạm sử dụng công nghệ cao (Bộ Công an), theo Nghị định 13/2023.

## Lịch diễn tập

Mỗi quý một lần, vào ngày vắng khách. Lần này không đụng dữ liệu đang chạy:
```
docker compose run --rm --user root -v "$PWD/khoa-phuc-hoi.txt:/khoa.txt:ro" -e KHOA_RIENG=/khoa.txt --entrypoint /van-hanh/thu-phuc-hoi.sh saoluu
```
Kết quả đúng: có dòng `thu_phuc_hoi` và chữ `tot` trong `sao-luu/nhat-ky.txt`. Ghi vào bảng:

| Ngày | Ai làm | Bản sao lưu dùng | Mất bao lâu | Kết quả | Điều rút ra |
|---|---|---|---|---|---|
| (chưa diễn tập lần nào trên máy chủ thật) | | | | | |
