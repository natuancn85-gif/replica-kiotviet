# Bản đồ phân tích: phần mềm bán hàng gốc (web)

Phạm vi: bán tại quầy, hàng hóa, kho, mua hàng, đối tác, sổ quỹ, báo cáo, thiết lập
Cho: chuỗi cửa hàng của chủ dự án, dùng nội bộ
Ngày: 2026-12-22

## Nguồn

| # | nguồn | URL | ghi chú |
| --- | --- | --- | --- |
| 1 | tài khoản của chủ dự án, chỉ xem, không lưu gì | trang quản lý và trang bán hàng | 74 ghi nhận nghiệp vụ (KV-001 đến KV-074) từ các lần xem 11 và 12/2026 |
| 2 | trang giới thiệu công khai | https://www.kiotviet.vn | tên các nhóm tính năng; chưa mở được chi tiết từ máy dựng |
| 3 | quyết định nghiệp vụ chủ dự án đã chốt cho app cũ | QĐ-01 đến QĐ-18 | dùng cho tiền, tồn kho, phân quyền |

Phòng sạch: không đọc mã nguồn, không chép API nội bộ, không ghi số liệu thật, tên khách hay ảnh màn hình vào kho mã này.
Không dùng mã của app cũ (nhánh main).

## Vòng lõi

Thu ngân bán một hóa đơn trong vài giây, và ngay lúc đó tồn kho, quỹ tiền, công nợ, lợi nhuận đều đúng.

## Màn hình

| Mã | màn hình | đường dẫn / cách tới | mục đích | thành phần chính | tính năng |
| --- | --- | --- | --- | --- | --- |
| S01 | Đăng nhập | /dang-nhap | vào hệ thống, chọn Quản lý hay Bán hàng | form | T001 |
| S02 | Bán hàng tại quầy | /ban-hang | lập và thanh toán hóa đơn | ô tìm, giỏ, khung thanh toán, lưới hàng | T002 đến T009 |
| S03 | Hóa đơn | Đơn hàng > Hóa đơn | xem, hủy, sửa, in lại | bộ lọc, bảng, chi tiết dưới dòng | T011 |
| S04 | Trả hàng | Đơn hàng > Trả hàng | khách trả hàng | chọn hóa đơn, form trả | T010 |
| S05 | Danh sách hàng hóa | Hàng hóa | tra cứu hàng, tồn, giá | bộ lọc, bảng | T012 |
| S06 | Thêm, sửa hàng | Hàng hóa > Thêm | khai báo hàng | form, bảng đơn vị | T013 |
| S07 | Thiết lập giá | Hàng hóa > Bảng giá | giá theo bảng | bảng sửa trực tiếp | T032 |
| S08 | Chi tiết hàng | bấm dòng hàng | thẻ kho, tồn các chi nhánh | tab | T014 |
| S09 | Nhập hàng | Mua hàng > Nhập hàng | danh sách phiếu nhập | bảng | T015 |
| S10 | Lập phiếu nhập | nút Nhập hàng | nhập từ NCC | ô tìm, dòng, khung tiền | T015 |
| S11 | Trả hàng nhập | Mua hàng > Trả hàng nhập | trả NCC | form | T016 |
| S12 | Kiểm kho | Kho > Kiểm kho | đếm và cân bằng | dòng đếm, lọc khớp lệch | T017 |
| S13 | Chuyển hàng | Kho > Chuyển hàng | chuyển giữa chi nhánh | form, nút nhận | T018 |
| S14 | Xuất hủy, xuất nội bộ | Kho > Xuất hủy | ghi giảm hàng hỏng, hàng dùng | form | T019 |
| S15 | Khách hàng | Khách hàng | danh sách khách | bảng, form | T020 |
| S16 | Chi tiết khách, công nợ | bấm dòng khách | lịch sử, thu nợ | tab, hộp thu nợ | T021 |
| S17 | Nhà cung cấp | Mua hàng > Nhà cung cấp | NCC và nợ phải trả | bảng, form | T022 |
| S18 | Sổ quỹ | Sổ quỹ | thu, chi, tồn quỹ | thẻ tổng, bảng | T023 |
| S19 | Phiếu thu, phiếu chi | nút ở Sổ quỹ | lập phiếu tay | form | T024 |
| S20 | Tổng quan | trang đầu quản lý | tình hình trong ngày | thẻ số, biểu đồ | T025 |
| S21 | Báo cáo cuối ngày | Báo cáo > Cuối ngày | chốt ngày | bảng in được | T026 |
| S22 | Báo cáo bán hàng | Báo cáo > Bán hàng | doanh thu, lợi nhuận | biểu đồ, bảng | T027 |
| S23 | Báo cáo kho | Báo cáo > Kho | xuất nhập tồn | bảng | T028 |
| S24 | In tem mã | Hàng hóa > In tem | in tem mã vạch | xem trước | T034 |
| S25 | Đặt hàng | Đơn hàng > Đặt hàng | giữ hàng, cọc | bảng, form | T035 |
| S26 | Ca làm việc | Bán hàng > Ca | mở, kết ca | hộp đếm tiền | T036 |
| S27 | Báo cáo công nợ, tài chính | Báo cáo | nợ, kết quả kinh doanh | bảng | T037 |
| S28 | Khuyến mại, voucher | Khách hàng > Khuyến mại | giảm giá tự động | form | T040 |
| S29 | Thiết lập | bánh răng | tùy chọn cửa hàng | form | T038 |
| S30 | Người dùng, vai trò | bánh răng | tài khoản, quyền | bảng, ma trận | T031 |
| S31 | Chi nhánh | bánh răng | chi nhánh | bảng | T029 |
| S32 | Lịch sử thao tác | bánh răng | ai làm gì | bảng | T042 |
| S33 | Nhân viên | Nhân viên | chấm công, lương | bảng | T043 |
| S34 | Đặt hàng nhập | Mua hàng > Đặt hàng nhập | đặt NCC | form | T044 |
| S35 | Mẫu in | bánh răng | sửa mẫu | soạn mẫu | T045 |
| S36 | Thuế, hóa đơn điện tử | Thuế và kế toán | phát hành hóa đơn | bảng | T047 |
| S37 | Phân tích | Phân tích | so kỳ, xếp hạng | biểu đồ | T048 |
| S38 | Bán online, dịch vụ | Bán online | ngoài phạm vi | không dựng | T049 T050 |

## Luồng

```
F01 Thu ngân bán một hóa đơn
    S02 tìm hoặc quét -> giỏ -> F9 -> in
    số thao tác đường chính: 4
    biên: hết tồn, đổi đơn vị, khách nợ một phần, mất mạng, mã không có, bấm hai lần
F02 Nhập hàng
    S09 -> S10 thêm hàng, chi phí, trả tiền -> hoàn thành
    số thao tác đường chính: 6
    biên: trả một phần, giảm giá phiếu, tồn âm trước khi nhập, hủy khi hàng đã bán
F03 Khách trả hàng
    S03 -> S04 chọn SL trả -> hoàn tiền hoặc trừ nợ
    số thao tác đường chính: 5
    biên: trả quá số, khách còn nợ, phí trả
F04 Chuyển hàng
    S13 gửi -> chi nhánh kia nhận
    số thao tác đường chính: 5
    biên: tồn không đủ, hủy khi đang chuyển, không có quyền nơi nhận
F05 Kiểm kho
    S12 đếm -> cân bằng
    số thao tác đường chính: 4
    biên: có bán trong lúc đếm, hàng không có trong phiếu
F06 Thu nợ khách
    S15 -> S16 thu nợ -> phiếu thu
    số thao tác đường chính: 4
    biên: thu quá nợ, chiết khấu
F07 Chốt ngày
    S21 chọn ngày -> xem, in
    số thao tác đường chính: 2
    biên: hóa đơn hủy khác ngày bán, chỉ xem phần của mình
```

## Thành phần

| thành phần | biến thể | trạng thái | dùng ở |
| --- | --- | --- | --- |
| Nút | chính, phụ, nguy hiểm, trong suốt | mặc định, rê chuột, focus, vô hiệu, đang xử lý | mọi nơi |
| Bảng | có lọc, có tổng, mở chi tiết dưới dòng | trống, đang tải, lỗi | mọi danh sách |
| Ô tìm hàng | quầy, lập phiếu | trống, có gợi ý, không thấy | S02 S10 S12 S13 S14 |
| Ô tiền, ô số lượng | đ, %, số lẻ | hợp lệ, sai | mọi form |
| Hộp thoại | form, xác nhận | mở, đang lưu, lỗi | mọi nơi |

## Mô hình dữ liệu suy ra

```
HangHoa      mã, tên, nhóm, giá, định mức    bằng chứng: S05 S06    độ tin cậy: cao
DonViTinh    tên, quy đổi, giá, mã vạch      bằng chứng: S06        độ tin cậy: cao
ChungTu      hóa đơn, trả, nhập, trả nhập, kiểm, chuyển, hủy        bằng chứng: S03 S04 S09 đến S14   độ tin cậy: cao
TheKho       loại, SL, giá vốn, tồn cuối     bằng chứng: S08        độ tin cậy: cao
SoNo         phát sinh, dư sau phiếu         bằng chứng: S16        độ tin cậy: cao
PhieuQuy     thu, chi, quỹ, hạch toán        bằng chứng: S18 S19    độ tin cậy: cao
```

Quan hệ: ChiNhanh 1-n ChungTu, ChungTu 1-n Dong, HangHoa 1-n DonViTinh, DoiTac 1-n SoNo, ChungTu 1-n PhieuQuy.

## Ma trận tính năng

Xem `features.csv`. must: 30, should: 37, could: 3, skip: 2.

## Ngoài phạm vi (không thể hoặc không nên dựng lại)

- Sàn thương mại điện tử, dịch vụ trả phí, kho dữ liệu hàng dùng chung của app gốc
- Logo, tên, hình ảnh, câu chữ, màu thương hiệu của app gốc

## Ước lượng

Màn hình 51, luồng 7, thực thể 6 nhóm. Phần khó: giá vốn bình quân, hủy và sửa chứng từ, nhiều máy bán cùng lúc. Cỡ: L.
