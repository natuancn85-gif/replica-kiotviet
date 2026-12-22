# Nợ kỹ thuật

Mỗi dòng là một chỗ mã chưa gọn như mong muốn, có lý do và cách trả. Bảng thứ nhất được bài thử `test/cau-truc.test.ts` so với mã: thêm hoặc bỏ một chỗ vượt ngưỡng mà không sửa bảng thì kiểm tra báo đỏ.

## Hàm vượt ngưỡng độ rối 30

| Tệp | Hàm | Vì sao còn | Cách trả |
|---|---|---|---|
| `server/cau-hinh.ts` | `docCauHinh` | Mỗi nhánh là một câu báo lỗi cấu hình | Không cần trả, đọc thẳng dễ hơn |
| `server/chung-tu.ts` | `banHang` | Luật nghiệp vụ nằm trong một giao dịch | Tách bước kiểm ra hàm riêng khi thêm luật mới vào hàm này |
| `server/chung-tu.ts` | `datHang` | Luật nghiệp vụ nằm trong một giao dịch | Tách bước kiểm ra hàm riêng khi thêm luật mới vào hàm này |
| `server/chung-tu.ts` | `nhapHang` | Luật nghiệp vụ nằm trong một giao dịch | Tách bước kiểm ra hàm riêng khi thêm luật mới vào hàm này |
| `server/chung-tu.ts` | `phieuKho` | Luật nghiệp vụ nằm trong một giao dịch | Tách bước kiểm ra hàm riêng khi thêm luật mới vào hàm này |
| `server/chung-tu.ts` | `sanXuat` | Luật nghiệp vụ nằm trong một giao dịch | Tách bước kiểm ra hàm riêng khi thêm luật mới vào hàm này |
| `server/chung-tu.ts` | `traHang` | Luật nghiệp vụ nằm trong một giao dịch | Tách bước kiểm ra hàm riêng khi thêm luật mới vào hàm này |
| `server/routes/doi-tac.ts` | `post /api/doi-tac/:id/thanh-toan` | Luật nghiệp vụ nằm trong một giao dịch | Tách bước kiểm ra hàm riêng khi thêm luật mới vào hàm này |
| `server/routes/giao-hang.ts` | `post /api/giao-hang/:id/trang-thai` | Luật nghiệp vụ nằm trong một giao dịch | Tách bước kiểm ra hàm riêng khi thêm luật mới vào hàm này |
| `server/routes/hang-hoa.ts` | `chuO` | Luật nghiệp vụ nằm trong một giao dịch | Tách bước kiểm ra hàm riêng khi thêm luật mới vào hàm này |
| `server/routes/nguoi-dung.ts` | `luuNguoi` | Luật nghiệp vụ nằm trong một giao dịch | Tách bước kiểm ra hàm riêng khi thêm luật mới vào hàm này |
| `web/src/in.ts` | `mauIn` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/BanHang.tsx` | `BanHang` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/BanHang.tsx` | `napDonVi` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/BanHang.tsx` | `thanhToan` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/BaoCao.tsx` | `BaoCao` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/ChiTietPhieu.tsx` | `ChiTietPhieu` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/DoiTac.tsx` | `ChiTiet` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/HangHoa.tsx` | `FormHang` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/Phieu.tsx` | `DanhSach` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/Phieu.tsx` | `Lap` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/Phieu.tsx` | `Lap` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/Phieu.tsx` | `luu` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |
| `web/src/trang/Phieu.tsx` | `them` | Nhiều ô ẩn hiện theo loại phiếu và quyền | Tách khối thành thành phần riêng khi sửa màn này lần tới |

## Nợ khác

| Chỗ | Nội dung | Rủi ro | Cách trả |
|---|---|---|---|
| `server/db.ts`, `web/src/api.ts` | Kiểu `Dong` của một dòng đọc từ cơ sở dữ liệu còn dùng `any` | Gõ sai tên cột không bị báo lúc biên dịch, phải nhờ bài thử bắt | Khai kiểu riêng cho từng câu truy vấn, làm dần theo từng tệp đường dẫn |
| `server/chung-tu.ts` | Dài gần 1.500 dòng | Khó đọc cho người mới | Tách phiếu kho và sản xuất sang tệp riêng |

## Kiểu `any` còn lại

| Tệp | Chỗ | Vì sao còn | Cách trả |
|---|---|---|---|
| `server/db.ts`, `web/src/api.ts` | `Dong`, một dòng dữ liệu có cột tùy câu truy vấn | Thử đổi sang `unknown` ngày 22/12/2026: khoảng 1.700 chỗ phải khai lại kiểu. Thử từ điển tên cột thì còn 274 chỗ nhưng cùng một tên cột mang nhiều hình dạng, kiểu khai ra sẽ sai mà không ai biết | Khai kiểu kết quả cho từng đường dẫn (`q<...>`, `lay<...>`) khi sửa đường dẫn đó, hết thì bỏ `Dong` |
