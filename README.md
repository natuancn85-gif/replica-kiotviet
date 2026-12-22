# Sổ Quầy: phần mềm bán hàng nhiều chi nhánh

Bán tại quầy, kho, mua hàng, công nợ, sổ quỹ, báo cáo, khuyến mại, nhân viên. Dùng được trên máy tính và điện thoại.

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

Bấm **Vào quản lý** để xem hàng hóa, báo cáo. Bấm **Vào bán hàng** để mở màn hình quầy.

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

## Thử nhanh 5 việc

1. **Bán hàng:** vào bán hàng, gõ `phan ure`, nhấn Enter, nhấn **F9**.
2. **Đặt hàng có cọc:** chọn khách, thêm hàng, bấm **Đặt hàng, nhận cọc**. Khi giao: mở **Đơn hàng, Đặt hàng**, bấm **Giao hàng**.
3. **Bán khi mất mạng:** tắt cửa sổ chữ (Control C), vẫn bán ở màn hình quầy, hóa đơn báo "chờ gửi". Chạy lại `npm start`, hóa đơn tự gửi.
4. **Nhập hàng từ Excel:** mở **Hàng hóa**, bấm **Nhập từ Excel**, tải file mẫu, điền rồi chọn lại file.
5. **In tem mã vạch:** mở **Hàng hóa, In tem mã vạch**.

---

## Dành cho người làm kỹ thuật

- Công nghệ: TypeScript, Hono, PostgreSQL (chạy thử dùng PGlite nhúng sẵn), React, Vite.
- Máy chủ thật: đặt `DATABASE_URL` (xem `.env.example`), chạy `npm start`, tạo tài khoản đầu tiên bằng `npx tsx server/tao-chu.ts <tên đăng nhập> "<tên>"`. Phải có HTTPS.
- Kiểm thử: `npm test`, `npm run e2e`, `npm run typecheck`. Đặt `TEST_DATABASE_URL` để chạy trên PostgreSQL thật.
- Hồ sơ theo bộ skill Replica: thư mục `replica/`.
