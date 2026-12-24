# Sổ Quầy: phần mềm bán hàng nhiều chi nhánh

Bán tại quầy, đổi trả, giao hàng, bảo hành, kho theo lô và serial, combo, sản xuất, mua hàng, công nợ, sổ quỹ, báo cáo, phân tích, khuyến mại, nhân viên và lương. Dùng được trên máy tính và điện thoại.

**Đây là bản chạy thử.** Hàng hóa và khách trong app là dữ liệu mẫu. Đừng nhập số liệu thật khi chưa chuyển lên máy chủ thật.

---

## Chạy thử trên máy Mac (lần đầu khoảng 10 phút)

### Bước 1. Cài Node.js (chỉ làm một lần)

Node.js là phần mềm miễn phí giúp máy chạy được app này.

1. Mở trình duyệt, vào trang **https://nodejs.org**
2. Bấm nút tải có chữ **LTS**. File tải về có đuôi `.pkg`.
3. Mở thư mục **Tải về** (Downloads), bấm đúp vào file đó.
4. Bấm **Tiếp tục** cho tới khi có nút **Cài đặt**, bấm nút đó. Máy hỏi mật khẩu thì gõ mật khẩu mở máy Mac của bạn.
5. Hiện chữ cài đặt thành công thì bấm **Đóng**.

### Bước 2. Tải app về

1. Vào **https://github.com/natuancn85-gif/replica-kiotviet/tree/viet-lai-tu-dau-opus56**
2. Bấm nút màu xanh lá **Code**, rồi bấm **Download ZIP** ở cuối bảng hiện ra.
3. Mở thư mục **Tải về**, bấm đúp file `.zip` vừa tải. Máy tạo ra một thư mục tên `replica-kiotviet-viet-lai-tu-dau-opus56`.

### Bước 3. Mở cửa sổ dòng lệnh

1. Nhấn phím **Command** và phím **cách** cùng lúc. Gõ `Terminal` rồi nhấn **Enter**. Một cửa sổ chữ hiện ra.
2. Gõ hai chữ `cd` rồi gõ một dấu cách. **Chưa nhấn Enter.**
3. Kéo thư mục ở bước 2 thả vào cửa sổ chữ đó. Đường dẫn tự hiện ra. Giờ nhấn **Enter**.

### Bước 4. Cài và chạy

1. Chép dòng này, dán vào cửa sổ chữ, nhấn **Enter**, đợi 1 đến 3 phút (chỉ làm lần đầu):

   ```
   npm install
   ```

2. Chép dòng này, dán vào, nhấn **Enter**:

   ```
   npm start
   ```

3. Đợi tới khi hiện câu **App đã chạy. Mở trình duyệt vào địa chỉ: http://localhost:3000**

**Để yên cửa sổ chữ đó.** Đóng cửa sổ là app tắt.

### Bước 5. Mở app

Mở Chrome, gõ `localhost:3000` vào ô địa chỉ, nhấn **Enter**. Đăng nhập bằng một trong các tài khoản mẫu, mật khẩu đều là `chaythu123`:

| Tên đăng nhập | Vai trò |
| --- | --- |
| `chu` | Chủ cửa hàng, làm được mọi việc |
| `quanly` | Quản lý |
| `thungan` | Thu ngân, chỉ bán hàng |
| `thukho` | Thủ kho |

Bấm **Quản lý** để xem hàng hóa, báo cáo. Bấm **Bán hàng** để mở màn hình quầy.

### Tắt app và mở lại lần sau

- Tắt: bấm vào cửa sổ chữ, giữ phím **Control** rồi nhấn phím **C**.
- Mở lại: làm lại **Bước 3**, rồi chỉ gõ `npm start`. Dữ liệu cũ vẫn còn.

---

## Chạy thử trên máy Windows

1. Vào **https://nodejs.org**, tải bản **LTS** (file đuôi `.msi`), bấm đúp, bấm **Next** tới hết rồi **Install**.
2. Tải file ZIP như Bước 2 ở trên. Bấm chuột phải vào file, chọn **Extract All** (Giải nén tất cả), bấm **Extract**.
3. Mở thư mục vừa giải nén tới khi thấy file `package.json`. Bấm vào ô địa chỉ ở trên cùng cửa sổ, xóa hết chữ, gõ `cmd` rồi nhấn **Enter**. Cửa sổ chữ màu đen hiện ra.
4. Gõ `npm install`, nhấn **Enter**, đợi xong. Rồi gõ `npm start`, nhấn **Enter**.
5. Mở Chrome, vào `localhost:3000`, đăng nhập như trên.

---

## Cập nhật khi đã cài bản cũ

Làm theo cách này thì số liệu bạn đã nhập thử vẫn còn.

1. Tắt app đang chạy: bấm vào cửa sổ chữ, giữ **Control**, nhấn **C**.
2. Tải file ZIP mới như Bước 2, giải nén ra một thư mục mới. **Đừng xóa thư mục cũ.**
3. Mở thư mục cũ, tìm thư mục con tên `du-lieu`. Bấm chuột phải vào nó, chọn **Sao chép** (Copy).
4. Mở thư mục mới, bấm chuột phải vào chỗ trống, chọn **Dán** (Paste).
5. Trong thư mục mới, làm lại Bước 3 và Bước 4 ở trên (`npm install` rồi `npm start`). App tự nâng dữ liệu cũ lên bản mới ở lần chạy đầu.
6. Mở app, xem lại vài hóa đơn cũ. Thấy đủ rồi mới xóa thư mục cũ.

Muốn bắt đầu lại với dữ liệu mẫu mới, có sẵn hàng theo lô, serial và combo, thì bỏ qua bước 3 và 4.

---

## Gặp trục trặc

| Thấy gì | Làm gì |
| --- | --- |
| `command not found: npm` hoặc `npm is not recognized` | Chưa cài Node.js, hoặc vừa cài xong mà chưa mở lại cửa sổ chữ. Đóng cửa sổ chữ, mở lại, làm lại từ Bước 3. |
| `Could not read package.json` | Cửa sổ chữ đang ở nhầm thư mục. Làm lại Bước 3, kéo đúng thư mục có file `package.json`. |
| `EADDRINUSE` | App đang chạy ở một cửa sổ chữ khác. Đóng cửa sổ đó rồi chạy lại. |
| Trang trắng hoặc không vào được | Kiểm tra cửa sổ chữ có còn mở không. |

## Sao lưu và khôi phục bản chạy thử

Mọi dữ liệu nằm trong thư mục con tên `du-lieu`.

- **Sao lưu:** tắt app trước, rồi chép cả thư mục `du-lieu` sang chỗ khác.
- **Khôi phục:** tắt app, đổi tên thư mục `du-lieu` hiện tại thành `du-lieu-cu`, chép bản sao lưu vào và đặt tên là `du-lieu`, rồi chạy `npm start`.
- **Làm lại từ đầu với dữ liệu mẫu:** tắt app, đổi tên thư mục `du-lieu` thành `du-lieu-cu`, rồi chạy `npm start`.

## Thử nhanh các việc chính

1. **Bán hàng:** bấm nút vàng **Bán hàng**, gõ `phan ure`, nhấn Enter, nhấn **F9**.
2. **Bán hàng có serial:** ở màn hình bán, gõ `SN1001`, nhấn Enter. App tự hiện máy phun thuốc kèm số serial.
3. **Đổi hàng:** mở **Đơn hàng, Hóa đơn**, bấm vào một hóa đơn, bấm **Đổi hàng**. Gõ số lượng khách trả, tìm món khách lấy mới, bấm **Đổi hàng (F9)**. App chỉ thu hoặc trả phần chênh.
4. **Giao hàng có thu hộ:** ở màn hình bán, chọn khách, thêm hàng, bấm **Giao hàng tận nơi**, chọn bên giao, đánh dấu ô thu hộ. Theo dõi ở **Đơn hàng, Giao hàng**.
5. **Mã QR chuyển khoản:** mở **Thiết lập, Tài khoản ngân hàng**, thêm số tài khoản. Lúc bán, chọn **Chuyển khoản** rồi bấm **Hiện mã QR**. Lần đầu hãy tự quét thử, xem đúng tên người nhận chưa rồi mới cho khách dùng.
6. **Combo:** mở **Hàng hóa, Thêm hàng**, ở ô Loại chọn **Combo**, tìm và thêm từng món. Gói có công thợ thì thêm cả dịch vụ đó vào: kho chỉ trừ hàng thật, công thợ ghi tên trên hóa đơn.
7. **Nhập hàng theo lô:** mở **Mua hàng, Nhập hàng**, thêm `thuoc tru benh theo lo`, bấm **Nhập lô**, gõ số lô và hạn dùng.
8. **Phân quyền:** mở **Thiết lập, Phân quyền**, bấm **Thêm vai trò**. Gán vai trò cho từng chi nhánh ở mục **Người dùng**.
9. **Chấm công, tính lương:** mở **Nhân viên, Hồ sơ nhân viên**, bấm **Mức lương**. Chấm ở **Bảng công tháng**, chốt ở **Bảng lương**.
10. **Phân tích:** mở **Báo cáo, Phân tích**.
11. **Bán khi mất mạng:** tắt cửa sổ chữ (Control C), vẫn bán được hàng thường ở màn hình bán, hóa đơn báo "chờ gửi". Chạy lại `npm start`, hóa đơn tự gửi.

---

## Cài lên máy chủ thật

Chỉ làm khi đã dùng thử xong và quyết định bán hàng thật bằng app. Máy này phải bật suốt giờ bán hàng.

### Bước 1. Cài Docker Desktop

Docker là phần mềm chạy app trong những hộp riêng, dễ cài và dễ quay lại bản cũ.

1. Vào **https://www.docker.com/products/docker-desktop**, tải bản cho máy của bạn. Máy Mac mini M1, M4 chọn **Apple Silicon**.
2. Mở file vừa tải, kéo biểu tượng Docker vào thư mục Applications.
3. Mở **Docker** trong Applications. Đợi tới khi góc dưới bên trái hiện chữ **Engine running**.
4. Bấm hình bánh răng, đánh dấu **Start Docker Desktop when you sign in**, bấm **Apply**.

### Bước 2. Lấy mã

Mở **Terminal**, dán từng dòng, mỗi dòng nhấn Enter. Máy hỏi cài "command line developer tools" thì bấm **Install**, đợi xong rồi dán lại.

```
git clone -b viet-lai-tu-dau-opus56 https://github.com/natuancn85-gif/replica-kiotviet so-quay
cd so-quay
```

### Bước 3. Cài

Cắm ổ cứng ngoài trước. Thay `TEN-O-CUNG` bằng tên ổ hiện trong Finder, vì bản sao lưu phải nằm ngoài máy này:

```
THU_MUC_NGOAI="/Volumes/TEN-O-CUNG/so-quay" van-hanh/cai-dat.sh
```

Lệnh hỏi mật khẩu cho tài khoản `chu`. Gõ từ 10 ký tự trở lên rồi nhấn Enter. Hiện chữ **XONG** là được.

### Bước 4. Cất khóa phục hồi

Chép tệp `khoa-phuc-hoi.txt` trong thư mục `so-quay` ra USB, cất nơi an toàn, rồi xóa tệp đó khỏi máy. **Mất tệp này thì không mở được bản sao lưu nào.**

### Bước 5. Mở app và kiểm tra

1. Mở Chrome, vào **https://localhost**. Lần đầu trình duyệt báo chứng chỉ chưa tin cậy, vì đây là chứng chỉ nội bộ. Dùng tên miền thật thì không còn báo nữa.
2. Đăng nhập bằng `chu`.
3. Hôm sau gõ `tail -10 sao-luu/nhat-ky.txt`. Thấy chữ `tot` và `ngoai: co` là sao lưu đang chạy đúng.

### Bước 6. Mở ra mạng bằng Cloudflare Tunnel (không bắt buộc)

Làm khi muốn vào app từ ngoài tiệm. Cần tên miền đang nằm trong tài khoản Cloudflare và máy này đã chạy sẵn Cloudflare Tunnel.

1. Mở app ở máy này trước, đăng nhập `chu` và cài xong mã hai bước. Chưa xong thì đừng mở ra mạng, vì máy đầu tiên của chủ được vào mà không cần mã duyệt. App tính mỗi địa chỉ trên một máy là một máy riêng: vào bằng `https://localhost` rồi vào bằng tên miền là đã dùng 2 máy.
2. Không bắt buộc: chỉ cho email được phép vào. App đã tự giới hạn mỗi tài khoản 2 máy (chủ 7 máy), máy lạ phải có mã của chủ cửa hàng, nên bước này chỉ để chặt hơn. Nhân viên sẽ phải lấy mã qua email mỗi khi hết hạn. Vào **https://dash.cloudflare.com**, mở **Zero Trust**, **Access controls**, **Applications**. Bấm **Create new application**, chọn **Self-hosted and private**, bấm **Add public hostname** rồi điền địa chỉ sẽ dùng. Ở **Access policies** tạo một luật **Allow**, chọn **Emails** và gõ email của bạn. Bấm **Create**.
3. Cũng ở trang đó, mở **Networking**, **Tunnels**, bấm vào tên đường hầm của máy này. Ở thẻ **Routes** bấm **Add route**, chọn **Published application**.
4. **Subdomain** gõ phần đầu của địa chỉ, **Domain** chọn tên miền, **Service URL** gõ `http://localhost:3300`. Bấm **Add route** hoặc **Save**.
5. Dùng điện thoại tắt Wi-Fi, mở địa chỉ vừa tạo. Hiện màn đăng nhập là được.
6. Đăng nhập trên điện thoại bằng `chu`. App đòi mã 6 số: mã đang hiện ở đầu trang app trên máy đã đăng nhập ở điểm 1. Gõ mã đó vào điện thoại.

**Nếu dùng nhắn Zalo cho khách** mà đã làm bước 2 (chỉ email được phép mới vào được), phải mở riêng trang xem điểm, vì khách không có email trong danh sách:

1. Vẫn ở **Zero Trust**, **Access controls**, **Applications**, mở menu ở dòng ứng dụng vừa tạo, chọn **Edit**.
2. Ở phần **Destinations**, mục **Public path overrides**, bấm **Manage public paths**.
3. Gõ `/diem/*`, bấm **Add path pattern**, bấm **Apply**, rồi bấm **Save**.
4. Kiểm tra bằng cửa sổ ẩn danh: địa chỉ của app thêm `/diem/thu` phải hiện "Đường dẫn này không còn dùng được"; địa chỉ của app để trống phía sau vẫn phải hỏi email.

Muốn tắt: xóa đúng dòng vừa thêm ở bước 4. App trong tiệm vẫn chạy.

### Cập nhật bản mới

```
cd so-quay
van-hanh/cap-nhat.sh
```

Lệnh chỉ nhận bản đã qua đủ bộ kiểm tự động trên GitHub, và tự sao lưu trước khi đổi. Bản mới không chạy được thì tự quay về bản cũ.

**Kiểm mất dữ liệu, lần nào cũng chạy.** Lệnh tắt app một lát (thường dưới một phút), giữ nguyên một bản sổ, nâng cấp, rồi so từng dòng của mọi bảng và các con số: hóa đơn, tiền trong quỹ, khách nợ, nợ nhà cung cấp, tồn kho từng chi nhánh.

- Đủ hết thì hiện `KẾT QUẢ: KHÔNG MẤT DỮ LIỆU` và app mở lại bằng bản mới.
- Mất hay sai dù một dòng thì lệnh tự trả sổ về đúng như trước, mở lại bản cũ và nói rõ sai ở bảng nào.

Kết quả của mọi lần cập nhật nằm trong tệp `nhat-ky-kiem-du-lieu.txt` ở thư mục Sổ Quầy. Tệp có số tiền của cửa hàng nên đừng gửi cho người lạ. Nên cập nhật lúc vắng khách.

## Tài liệu

| Tài liệu | Dành cho |
| --- | --- |
| [Hướng dẫn sử dụng](docs/huong-dan-su-dung.md) | Nhân viên và chủ cửa hàng |
| [Theo dõi tiền chuyển khoản](docs/tien-chuyen-khoan.md) | Chủ cửa hàng: cài đọc tin ngân hàng trên Mac, dùng hằng ngày |
| [Sổ tay sự cố](docs/so-tay-su-co.md) | Người trực máy, in ra dán cạnh máy |
| [Dữ liệu cá nhân](docs/du-lieu-ca-nhan.md) | Chủ cửa hàng |
| [Mục tiêu phục hồi](docs/muc-tieu-phuc-hoi.md), [Mô hình rủi ro](docs/mo-hinh-rui-ro.md), [Quyết định thiết kế](docs/quyet-dinh/), [Danh sách đường dẫn](docs/duong-dan.md) | Người làm kỹ thuật |

---

## Dành cho người làm kỹ thuật

- Công nghệ: TypeScript, Hono, PostgreSQL (chạy thử dùng PGlite nhúng sẵn), React, Vite.
- Kiểm thử: `npm test`, `npm run e2e`, `npm run typecheck`. Đặt `TEST_DATABASE_URL` để chạy trên PostgreSQL thật.
- Hồ sơ theo bộ skill Replica: thư mục `replica/`.
