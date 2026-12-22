# Báo cáo tổng: Sổ Quầy theo bộ tiêu chí cấp 4

## 1. Kết luận

**96.62 trên 100 điểm. Theo đúng chữ của bộ tiêu chí thì vẫn là "Chưa đạt"**, vì còn hai điều kiện mã không tự làm được:

- 3.2 (tiêu chí liệt): chưa có nhật ký sao lưu từ một máy chủ thật.
- 2.11: phần 2 phải đủ điểm tối đa, mà app chưa tự phát hành hóa đơn điện tử. Việc này cần hợp đồng với nhà cung cấp và chữ ký số của cửa hàng.

Mọi tiêu chí sửa được bằng mã đã đủ 2 điểm. Không có tiêu chí 0 điểm ngoài 4 tiêu chí chờ máy chủ thật, không phần nào dưới 85%.

- Mã đã chấm: `c3e2467`, nhánh [`viet-lai-tu-dau-opus56`](https://github.com/natuancn85-gif/replica-kiotviet/tree/viet-lai-tu-dau-opus56).
- Bộ kiểm trên GitHub: [xanh cả 9 việc](https://github.com/natuancn85-gif/replica-kiotviet/actions/runs/51054201135).
- Bản này nên dùng để **chạy thử**, chưa thay sổ đang dùng, cho tới khi xong mục 6.

**Bổ sung sau khi chấm (22/12/2026, bản 1.0.1).** Một đợt soát độc lập sau vòng 3 tìm thêm 24 lỗi mà bản được 96,62 điểm vẫn sót: 6 nặng, 9 vừa, 9 thấp. Vì vậy điểm vòng 3 cao hơn chất lượng thật của mã lúc đó. 15 lỗi nặng và vừa đã sửa ở bản 1.0.1, mỗi lỗi có bài thử riêng. 9 lỗi thấp đã sửa ở bản 1.0.2. Chưa chấm lại điểm trên các bản này.

Bản 1.0.1 đã cài trên máy chủ thật. Đã sao lưu và phục hồi thử một lần trên máy đó, khớp đủ 54 bảng. Lúc thử, dữ liệu còn trống và bản sao lưu còn nằm cùng ổ cứng, nên 3.2 và 3.19 vẫn chờ nhật ký đủ 7 ngày.

Hai cách hiểu đã chọn:

- Câu cuối của yêu cầu là "kiểm tra lại GitHub phần cuối". Kho `phan-cuoi` đã chấm riêng ở vòng 13 (94,64 điểm), nên lần này chỉ chấm Sổ Quầy.
- Bộ tiêu chí đòi mở pull request nháp. Nhánh này cố ý không chung lịch sử với `main` nên GitHub không cho mở; mã nằm thẳng trên nhánh, `main` không đổi.

## 2. Điểm từng vòng

| Vòng | Mã | Tổng | P1 (20) | P2 (35) | P3 (15) | P4 (8) | P5 (8) | P6 (4) | P7 (10) | Liệt chưa đủ | P2 chưa đủ |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `a0c6ab4` | **33.46** | 4.10 | 17.50 | 3.95 | 1.88 | 3.38 | 0.33 | 2.31 | 10 | 17 |
| 2 | `f47c7c3` | **96.13** | 19.74 | 34.30 | 13.42 | 7.76 | 8.00 | 3.67 | 9.23 | 1 (3.2) | 1 (2.11) |
| 3 | `c3e2467` | **96.62** | 20.00 | 34.30 | 13.42 | 8.00 | 8.00 | 3.67 | 9.23 | 1 (3.2) | 1 (2.11) |

Chi tiết từng tiêu chí: `vong-1.md`, `vong-2.md`, `vong-3.md`. Dừng ở vòng 3 vì không còn tiêu chí nào sửa được bằng mã.

## 3. Các chỗ đã sửa (53 dòng)

| Tiêu chí | Lỗi | Tệp sửa | Bài thử |
|---|---|---|---|
| 1.34 | Thu ngân tự điều chỉnh nợ của khách về 0, tự ghi chiết khấu khi thu nợ, tự cộng điểm: che được tiền thu rồi giữ lại. Tách thành quyền riêng cho quản lý, kế toán | `shared/quyen.ts`, `server/routes/doi-tac.ts`, `server/routes/khuyen-mai.ts`, `server/migrations/0006` | `test/quet-vai-tro.test.ts`, `test/bang-quyen.txt` |
| 1.35 | Xem lịch sử lô bằng mã số của chi nhánh khác trả lời "có" kèm danh sách rỗng, làm lộ là lô có tồn tại. Nay trả lời không thấy | `server/routes/hang-hoa.ts` | `test/quet-chi-nhanh.test.ts` |
| 2.19 | Đổi hàng gửi lại lần hai trả kết quả thiếu số tiền chênh, người bán không biết phải thu hay trả bao nhiêu | `server/chung-tu.ts` | `test/quet-hai-lan.test.ts` |
| 2.19 | Thêm, sửa, xóa người dùng và vai trò gửi lại lần hai bị báo lỗi hoặc ghi nhật ký hai lần | `server/routes/nguoi-dung.ts` | `test/quet-hai-lan.test.ts` |
| 7.10 | Đổi PIN, bật tắt xác thực hai bước với ô mật khẩu trống làm máy chủ báo lỗi 500 | `server/mat-khau.ts` | `test/quet-xau.test.ts` |
| 5.3 | Sửa chi nhánh không còn tồn tại vẫn báo đã lưu. Bốn đường xem với mã số lạ trả danh sách rỗng như thể có thật | `server/routes/thiet-lap.ts`, `hang-hoa.ts`, `khuyen-mai.ts` | `test/quet-xau.test.ts` |
| 1.18 | Danh sách khách che số điện thoại nhưng cột phụ dùng để tìm kiếm vẫn gửi kèm đủ số, ai mở công cụ của trình duyệt là thấy | `server/routes/doi-tac.ts` | `test/an-ninh.test.ts` 1.18, quét mọi đường xem |
| 1.37 | Gửi hàng chục mã hai bước cùng một lúc thì vượt được giới hạn 10 lần thử, vì so mã trước rồi mới đếm | `server/routes/dang-nhap.ts` | `test/an-ninh.test.ts` 1.37 |
| 2.18 | Giảm giá gần hết tiền hàng trên hóa đơn nhiều dòng: phần làm tròn dồn hết vào dòng cuối làm dòng đó âm vài đồng, doanh thu theo mặt hàng và thuế của dòng sai. Bốc ngẫu nhiên thì khoảng 5% số hóa đơn kiểu này bị | `shared/tinh.ts` phanBo | `test/thuoc-tinh.test.ts` phân bổ giảm giá, 2.000 bộ số |
| 2.22 | Hai người trở lên cùng đếm một món rồi cùng gửi phiếu kiểm: phần lệch bị ghi nhiều lần (8 người đếm thấy hết 1 món thì tồn thành -7) | `server/chung-tu.ts` chanKiemTrung | `test/tranh-nhau.test.ts` kiểm kho |
| 5.3 | Hai người cùng hoàn thành một phiếu tạm: người sau thấy "Không thấy chứng từ" khó hiểu. Nay nói rõ phiếu vừa được người khác hoàn thành | `server/chung-tu.ts` khoaPhieuTam | `test/tranh-nhau.test.ts` hoàn thành cùng một phiếu tạm |
| 2.21 | Trả nhà cung cấp cả phiếu nhập máy có serial trong khi một chiếc đã bán: máy chủ vẫn nhận, tồn kho thấp hơn số serial còn trong kho | `server/lo.ts` traLo | `test/ngau-nhien.test.ts` hạt 20261222 bước 181 |
| 2.14 | Khóa sổ rồi vẫn điều chỉnh nợ, sửa điểm, báo đã giao (thu hộ) được, vì ba việc này không sinh chứng từ hay phiếu quỹ | `server/migrations/0007` | `test/khop-so.test.ts` 2.14, tự liệt kê mọi lệnh |
| 3.4 | 30 cột tiền và số lượng chưa có chốt không âm trong cơ sở dữ liệu; loại phiếu quỹ là chữ tự do | `server/migrations/0007` | `test/co-so-du-lieu.test.ts` 3.4, 2.24 |
| 4.1 | Công thức tiền trả hàng, giảm giá theo số lượng, mệnh giá viết lặp ở máy chủ và hai màn hình; màn hình tính bằng số thực nên có thể lệch 1 đồng | gom về `shared/tinh.ts` (`tienTraDong`, `giamTheoSl`, `diemToiDa`) | `test/cau-truc.test.ts` 4.1 |
| 4.12 | Hai vòng nhập lẫn nhau (Phiếu với Đối tác, Phiếu với Lô); tệp đường dẫn đối tác gọi sang tệp nhân viên | tách `ChiTietPhieu.tsx`, `TrangLo.tsx`; `conUng` về `server/so-cai.ts` | `test/cau-truc.test.ts` 4.8, 4.12 |
| 5.7 | Năm chỗ tự đổi số ra chữ thay vì dùng hàm chung | dùng `vnd`, `soLe` của `web/src/api.ts` | `test/cau-truc.test.ts` 5.7 |
| 4.9 | Chưa có tài liệu đường dẫn máy chủ | `cong-cu/duong-dan.ts` sinh `docs/duong-dan.md` | `test/tai-lieu.test.ts` |
| 7.5 | Với 12.000 mặt hàng: tìm ở trang Hàng hóa mất tới 0,78 giây; phân tích kinh doanh ba năm mất 3 giây | `server/routes/hang-hoa.ts` dùng tập con thay vì dò từng dòng (dưới 0,5 giây); `server/routes/phan-tich.ts` gộp 7 truy vấn thành một (0,6 giây) | `test/du-lieu-lon.test.ts` |
| 4.3 | Báo cáo công nợ và bán hàng theo hàng, theo khách trả hết một lần, tối đa 5.000 và 2.000 dòng; dòng tổng công nợ cộng từ danh sách đã cắt nên sai khi có trên 5.000 khách | chia trang ở máy chủ, tổng do cơ sở dữ liệu cộng | `test/du-lieu-lon.test.ts` chia trang |
| 5.6 | Hóa đơn giấy cuộn 58 mm và 80 mm khai khổ "dài tự động", trình duyệt không hiểu nên bỏ luôn khổ giấy và in ra khổ to. Nay đo nội dung rồi đặt chiều dài vừa đủ | `web/src/in.ts`, `web/src/trang/BaoHanh.tsx` | `e2e/quay.spec.ts` 5.6, đo khổ tệp PDF |
| 5.6 | Hóa đơn A5 có đủ cột thì bảng dài hơn tờ giấy 167 điểm ảnh | `web/src/in.ts` | `e2e/quay.spec.ts` 5.6 A5 |
| 5.9 | Mọi màn nằm chung một tệp, máy nào mở lần đầu cũng phải tải hết (186 KB). Nay chỉ tải phần đăng nhập và bán hàng, 137 KB | `web/src/main.tsx` | `e2e/quay.spec.ts` 5.9 |
| 5.10 | Trên điện thoại, bảng rộng ở 11 màn chỉ vuốt được, không cuộn được bằng bàn phím | `web/src/ui.tsx` `Cuon`, dùng ở mọi bảng | `e2e/man.spec.ts` |
| 5.5 | Chấm công ở ngày đã khóa sổ: ô hiện số mới một lúc rồi tự mất, không nói rõ là chưa lưu. Bấm nhanh nhiều lần có thể lưu sai thứ tự | `web/src/trang/NhanVien.tsx` | `e2e/mo-rong.spec.ts` T043 |
| 5.5 | Trang đăng nhập giữ một đường truyền treo sau khi hỏi máy chủ | `web/src/api.ts` | `e2e/quay.spec.ts` 5.9 |
| 1.2 | Màn đăng nhập viết lại theo bố cục chủ cửa hàng gửi, có nút hiện và ẩn mật khẩu | `web/src/trang/DangNhap.tsx` | `e2e/dang-nhap.spec.ts` |
| 7.13 | 12 bài thử chỉ xanh khi chạy đúng thứ tự, hai kịch bản trình duyệt đỏ vì dùng chung dữ liệu | `test/`, `e2e/` | CI chạy xáo thứ tự, và từng tệp chạy riêng |
| 7.11 | Bài thử cũ chỉ bắt 0% đến 67% lỗi cố ý cài vào luật tiền; thêm bài tính tay. Tìm thấy một vòng lặp thừa trong hàm chia giảm giá | `shared/tinh.ts`, `test/luat-tien.test.ts`, `test/luat-luong.test.ts`, `test/so-cai.test.ts` | `npm run dot-bien`, tệp nào dưới 80% thì đỏ |
| 3.10 3.13 3.17 | Chưa có sao lưu. Viết lệnh sao lưu mã hóa, thử phục hồi, phục hồi tới từng phút | `van-hanh/` | `van-hanh/thu-van-hanh.sh` chạy thật trong CI |
| 1.15 6.2 6.7 6.12 | Chưa có gói cài máy chủ. Viết gói Docker có HTTPS, lệnh cài, lệnh cập nhật tự quay về bản cũ | `Dockerfile`, `compose.yaml`, `van-hanh/` | `van-hanh/thu-cap-nhat.sh` chạy thật trong CI |
| 6.3 | Không ai báo khi app ngừng. Thêm người gác chạy riêng | `server/gac.ts` | `test/gac.test.ts` |
| 4.5 | Hai lệnh tự đọc biến môi trường, bỏ qua nơi kiểm cấu hình | `server/cau-hinh.ts` | `test/van-hanh.test.ts` 4.5 |
| 1.22 1.28 1.33 4.6 7.7 | Nhánh chưa có bộ kiểm tự chạy | `.github/` | chính các việc đó |
| 6.2 | Lệnh cài máy chủ làm mất mật khẩu chủ vừa gõ: một lệnh Docker chạy trước đó đọc hết phần gõ vào. Cài xong không đăng nhập được | `van-hanh/cai-dat.sh`, `server/tao-chu.ts` | `van-hanh/thu-cap-nhat.sh`, đỏ ở lượt chạy 51039635657 |
| 1.22 | CodeQL báo ba chỗ: tạo khóa máy thử có khe hở khi hai lần chạy cùng lúc, tài liệu đường dẫn chưa thoát dấu gạch chéo ngược, một bài thử bỏ sót chữ hoa | `server/cau-hinh.ts`, `cong-cu/duong-dan.ts`, `e2e/quay.spec.ts` | việc CodeQL trong CI |
| 1.25 | Máy chủ có lệnh xóa dữ liệu cá nhân của khách nhưng trên màn hình không có nút nào để bấm | `web/src/trang/DoiTac.tsx` | `test/an-ninh.test.ts` 1.25, `e2e/xem-nut.spec.ts` |
| 6.7 | Ảnh nền chưa ghim mã băm; cổng HTTPS và cơ sở dữ liệu còn giữ quyền hệ thống không cần | `Dockerfile`, `van-hanh/Dockerfile`, `compose.yaml` | `van-hanh/thu-cap-nhat.sh` 6.7 |
| 6.4 6.8 | Sổ tay sự cố chưa có. Nay có, và lệnh phục hồi trong sổ tay được chạy thật mỗi lần đổi mã | `docs/so-tay-su-co.md` | `van-hanh/thu-cap-nhat.sh` 6.4, `test/tai-lieu.test.ts` 6.4 |
| 1.25 1.26 3.9 4.15 | Chưa có tài liệu dữ liệu cá nhân, mô hình rủi ro, mục tiêu phục hồi, năm quyết định thiết kế | `docs/` | `test/tai-lieu.test.ts` |
| 7.7 | Lệnh cập nhật máy chủ lấy bản mới nhất kể cả khi bộ kiểm đang đỏ. Nay chỉ nhận bản đã xanh | `van-hanh/cap-nhat.sh` | `van-hanh/thu-cap-nhat.sh` 7.7 |
| 4.6 | Dependabot chỉ chạy trên nhánh chính nên nhánh này không được nhắc cập nhật. Thêm bước báo đỏ khi thư viện để cũ quá 90 ngày | `cong-cu/thu-vien-cu.ts` | việc đầu tiên trong CI |
| 1.33 | Trivy thấy lỗ hổng nặng đã có bản vá trong hai chương trình đi kèm hộp cơ sở dữ liệu (`gosu` và `age` dựng sẵn). Bỏ `gosu` vì không dùng, dựng `age` 1.4.0 bằng Go đã vá | `van-hanh/Dockerfile` | bước Trivy trong CI, đỏ ở lượt 51040461208 |
| 4.3 | Phục hồi xong thì cơ sở dữ liệu chưa có số liệu thống kê, báo cáo chạy chậm trong những phút đầu | `van-hanh/phuc-hoi.sh` | `van-hanh/thu-van-hanh.sh` |
| 7.13 | Chạy xáo thứ tự: bài dữ liệu xấu khóa tài khoản chủ làm bài sau không đăng nhập được | `test/quet-xau.test.ts` | CI chạy xáo thứ tự, đỏ ở lượt 51040461208 |
| 5.6 | Bài thử khổ giấy dựng lại tờ in thiếu dòng khai báo đầu trang nên đo sai trên vài hóa đơn. Sửa bài thử; đo thật 24 hóa đơn trên hai khổ giấy cuộn, tờ nào cũng còn dư từ 4 mm | `e2e/quay.spec.ts` | `e2e/quay.spec.ts` 5.6 |
| 4.13 | Kiểu của một dòng dữ liệu là `any` nên gõ sai tên ô không bị báo. Khai kiểu cho từng câu truy vấn và từng câu trả lời ở 58 tệp, không còn `any` nào trong mã chạy thật | `shared/kieu.ts`, `server/db.ts`, `web/src/api.ts` và các tệp dùng tới | `npx tsc --noEmit`, `npx biome ci --error-on-warnings` |
| 4.13 | Khai kiểu làm lộ lỗi: hàng chỉ có lịch bảo trì vẫn hiện ngày hết bảo hành là ngày bán và báo "Hết hạn" | `server/routes/bao-hanh.ts`, `web/src/trang/BaoHanh.tsx` | `test/day-du.test.ts` bài serial, bảo hành |
| 4.13 | Khai kiểu làm lộ lỗi: hóa đơn đã hủy vẫn có nút "Ghi số" ở bảng kê thuế, bấm lưu thì máy chủ từ chối | `server/routes/thue.ts`, `web/src/trang/Thue.tsx` | `test/thue-doi-soat.test.ts` |
| 6.12 | Cập nhật hoặc quay về xong, cổng HTTPS còn báo lỗi thêm tối đa 10 giây vì đợi lượt hỏi thăm sau. Nay cổng giữ yêu cầu và thử lại tới 5 giây | `van-hanh/cong/Caddyfile` | `van-hanh/thu-cap-nhat.sh` 6.12, đỏ ở lượt 51051444281 |
| 3.7 | App tắt mà cổng HTTPS còn chạy thì màn bán hàng báo "Có lỗi xảy ra" và không bán được, vì tưởng vẫn có mạng. Nay coi như mất mạng: vẫn mở trang, tìm hàng, bán, tự gửi sau | `web/src/api.ts`, `web/public/sw.js` | `e2e/mo-rong.spec.ts` T039 app đang tắt |
| 1.33 | Gói cổng HTTPS dựng sẵn có 8 lỗ hổng nặng đã có bản vá. Dựng lại Caddy từ mã nguồn với Go và thư viện đã vá, bỏ hẳn hệ điều hành trong gói (còn 13 lỗ hổng nữa nằm ở đó); quét cả ba gói | `van-hanh/cong/`, `compose.yaml`, `.github/workflows/kiem-tra.yml` | bước Trivy trong CI |
| 6.2 | Lệnh cập nhật chỉ dựng lại app, bản vá của gói cơ sở dữ liệu và cổng HTTPS không bao giờ lên máy chủ. Nay dựng và quay về cả ba gói cùng lúc | `van-hanh/cap-nhat.sh` | `van-hanh/thu-cap-nhat.sh` |

## 4. Bài thử mới và lỗi thật bắt được

Trước khi chấm có 87 bài thử máy chủ và 28 kịch bản trình duyệt. Nay có 391 bài thử máy chủ và 44 kịch bản trình duyệt.

| Bài thử mới | Làm gì | Lỗi thật đã lộ |
|---|---|---|
| `test/quet-vai-tro.test.ts` | Gọi mọi đường dẫn bằng mọi vai trò | Thu ngân tự xóa nợ, tự cộng điểm cho khách được |
| `test/quet-chi-nhanh.test.ts` | Dùng mã số của chi nhánh khác ở mọi đường dẫn | Lộ việc một lô hàng có tồn tại ở chi nhánh khác |
| `test/quet-hai-lan.test.ts` | Gửi hai lần, làm hỏng ở từng câu lệnh ghi | Đổi hàng gửi lại thì mất số tiền chênh; ghi nhật ký hai lần |
| `test/quet-xau.test.ts` | Gửi dữ liệu xấu vào mọi ô | Máy chủ lỗi 500 khi đổi PIN; báo đã lưu khi chưa lưu |
| `test/tranh-nhau.test.ts` | 8 người cùng làm một việc | Kiểm kho trùng nhau làm tồn thành -7 |
| `test/ngau-nhien.test.ts` | 300 thao tác ngẫu nhiên, đối chiếu sổ sau từng bước | Trả nhà cung cấp cả máy có serial đã bán |
| `test/thuoc-tinh.test.ts` | 2.000 bộ số cho mỗi quy tắc tính tiền | Dòng hàng bị âm vài đồng khi giảm giá gần hết hóa đơn |
| `test/khop-so.test.ts`, `test/thue-doi-soat.test.ts` | So từng đồng ở mọi nơi hiện số; thuế, đối soát | Khóa sổ rồi vẫn sửa được nợ và điểm |
| `test/an-ninh.test.ts` | Đăng nhập, phiên, nhật ký, dữ liệu cá nhân | Vượt được giới hạn thử mã hai bước; lộ đủ số điện thoại đã che |
| `test/du-lieu-lon.test.ts` | 12.000 mặt hàng, 40.000 hóa đơn | Tổng công nợ sai khi có trên 5.000 khách; tìm hàng chậm |
| `test/co-so-du-lieu.test.ts`, `test/cau-truc.test.ts` | Chốt chặn trong cơ sở dữ liệu, cấu trúc mã | 30 cột tiền, số lượng chưa chặn số âm |
| `e2e/quay.spec.ts`, `man.spec.ts`, `xem-nut.spec.ts` | Bán chỉ bằng bàn phím, bốn khổ giấy, mọi màn, mọi nút | Hóa đơn 58 mm, 80 mm in ra khổ to |
| `e2e/mo-rong.spec.ts` T039 | Bán khi app đang tắt mà cổng HTTPS còn chạy | Quầy báo lỗi, không bán được |
| `van-hanh/thu-van-hanh.sh`, `thu-cap-nhat.sh` | Cài, sao lưu, phục hồi, cập nhật bản hỏng thật trên GitHub | Lệnh cài làm mất mật khẩu chủ vừa gõ; cập nhật xong còn báo lỗi thêm 10 giây |
| Khai kiểu dữ liệu ở 58 tệp | Gõ sai tên ô là báo ngay | Ngày hết bảo hành sai; nút "Ghi số" ở hóa đơn đã hủy |

Ngoài ra có thử đột biến: cố ý làm hỏng công thức tiền và sổ cái, bài thử bắt được trên 91% ở từng tệp.

## 5. Tiêu chí còn dưới 2 điểm

| Mã | Điểm | Vì sao | Ai làm tiếp |
|---|---|---|---|
| 2.11 | 1 | Đã có thuế từng dòng, bảng kê, ghi số hóa đơn đã phát hành ở nơi khác, danh sách phải điều chỉnh. Chưa tự phát hành hóa đơn điện tử | Chủ ký hợp đồng và có chữ ký số, sau đó nối vào app |
| 3.2 (liệt) | 0, chờ máy chủ thật | Lệnh sao lưu và phục hồi chạy đúng trên GitHub, chưa có nhật ký thật | Chủ, mục 6 việc 1 và 2 |
| 3.19 | 0, chờ máy chủ thật | Chưa có đủ 7 ngày sao lưu liên tục | Chủ, mục 6 việc 3 |
| 6.8 | 0, chờ máy chủ thật | Chưa diễn tập phục hồi lần nào trên máy thật | Chủ, mục 6 việc 4 |
| 7.6 | 0, chờ máy chủ thật | Chưa chạy song song với sổ đang dùng | Chủ, mục 6 việc 5 |

## 6. Việc chờ chủ cửa hàng

Làm lần lượt từ trên xuống. Lệnh gõ trong cửa sổ **Terminal**, đứng ở thư mục `so-quay`.

| Việc | Cách làm | Kết quả đúng |
|---|---|---|
| 1. Cài lên máy thật | Làm theo [README, mục "Cài lên máy chủ thật"](https://github.com/natuancn85-gif/replica-kiotviet/tree/viet-lai-tu-dau-opus56#cài-lên-máy-chủ-thật), từng bước một. Cần một ổ cứng ngoài | Hiện chữ **XONG**, mở được `https://localhost` |
| 2. Xem sao lưu có chạy không, vào hôm sau | `tail -10 sao-luu/nhat-ky.txt` | Các dòng có chữ `tot` và `ngoai: co` |
| 3. Kiểm đủ 7 ngày, sau một tuần | `docker compose exec saoluu /van-hanh/kiem-lich.sh` | Câu "Đủ mọi lần sao lưu trong 7 ngày" |
| 4. Diễn tập phục hồi | Lệnh trong `docs/so-tay-su-co.md`, mục "Lịch diễn tập" | Dòng `thu_phuc_hoi` có chữ `tot`; ghi ngày làm vào bảng ở mục đó |
| 5. Chạy song song 1 đến 2 tuần | Mỗi ngày nhập cả ở sổ đang dùng và Sổ Quầy, cuối ngày so doanh thu, tiền mặt, tồn vài món, nợ vài khách | Hai bên bằng nhau; lệch thì chụp lại gửi để tìm lý do |
| 6. Hóa đơn điện tử | Hỏi kế toán xem cửa hàng có thuộc diện bắt buộc không. Nếu có thì ký với một nhà cung cấp và lấy chữ ký số | Có tài khoản nối thử của nhà cung cấp, gửi lại để viết phần nối |

Nên thử thêm trước khi bán thật: in một hóa đơn trên máy in của tiệm, và quét thử mã QR bằng app ngân hàng xem đúng tên người nhận. Hai việc này chưa thử trên thiết bị thật.

## 7. Khi cập nhật máy chủ

Gõ hai dòng này, lúc vắng khách:

```
cd so-quay
van-hanh/cap-nhat.sh
```

- Lệnh tự sao lưu trước, và chỉ nhận bản đã xanh cả bộ kiểm trên GitHub.
- Hiện **XONG** là đã chạy bản mới. Bản mới hỏng thì lệnh tự quay về bản cũ và nói rõ.
- Trong vài giây chuyển bản, màn bán hàng vẫn bán được; hóa đơn tự gửi khi app chạy lại.
- Chưa có máy nào cài bản trước đợt này, nên không có bước chuyển dữ liệu nào phải làm thêm.
