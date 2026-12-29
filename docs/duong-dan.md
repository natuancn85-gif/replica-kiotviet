# Đường dẫn của máy chủ

Tệp này do `npx tsx cong-cu/duong-dan.ts` sinh từ mã nguồn, đừng sửa tay. Kiểm tra tự động báo đỏ khi tệp lệch với mã.

- Mọi đường dẫn cần phiên đăng nhập, trừ nơi ghi "không cần đăng nhập".
- Lệnh ghi phải có tiêu đề `x-ung-dung: 1`; lệnh nên kèm `x-khoa-lap` để gửi lại không ghi hai lần. Chi nhánh đang làm nằm ở tiêu đề `x-chi-nhanh`. Câu trả lời nào cũng kèm `x-gio`, giờ của máy chủ tính bằng mili giây.
- Cột "Ai dùng được" lấy từ `test/bang-quyen.txt`, là kết quả gọi thật bằng từng vai trò mặc định.
- Phần thân viết theo cú pháp zod: `.optional()` là không bắt buộc, `.nullable()` là được để trống.

Tổng cộng 290 đường dẫn.

## server/routes/bang-gia.ts

### `GET /api/bang-gia`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `tat_ca`

### `POST /api/bang-gia`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên bảng giá').max(100) })`

### `PUT /api/bang-gia/:id`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên bảng giá').max(100), hoat_dong: z.boolean().default(true) })`

### `GET /api/bang-gia/gia`

- Ai dùng được: chu quan_ly
- Tham số trên địa chỉ: `bang`, `q`, `nhom`, `ton`, `so_gia`, `so_phep`, `so_voi`, `co`, `trang`

### `PUT /api/bang-gia/:id/gia`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ don_vi_id: zId, gia: zTien.nullable() })`

### `POST /api/bang-gia/:id/cong-thuc`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ thu: z.boolean(), goc: z.enum(['chung', 'bang', 'von', 'nhap_cuoi']), kieu: z.enum(['phan_tram', 'tien']), muc: z.number().min(-1e9).max(1e9), tron: z.union([z.literal(1), z.literal(100), z.literal(500), z.literal(1000)]).default(1), loc: zLocGia}).refine((b) => (b.kieu === 'tien' ? Number.isInteger(b.muc) : b.muc >= -100 && b.muc <= 1000 && Math.abs(b.muc * 100 - Math.round(b.muc * 100)) < 1e-6), 'Mức đổi không hợp lệ: phần trăm từ -100 đến 1.000, tối đa 2 số lẻ; số tiền là số nguyên')`

## server/routes/bao-cao-hang.ts

### `GET /api/bao-cao/hang-ban`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `theo`, `xep`, `sap`, `co`, `trang`

### `GET /api/bao-cao/nhap-hang`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `sap`, `co`, `trang`

### `GET /api/bao-cao/hang-nhap`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `xep`, `sap`, `co`, `trang`

### `GET /api/bao-cao/kho-chi-tiet`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `sap`, `co`, `trang`

### `GET /api/bao-cao/dong-kho`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `o`, `sap`, `co`, `trang`

### `GET /api/bao-cao/gia-tri-kho`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `den`, `sap`, `co`, `trang`

### `GET /api/bao-cao/xuat-huy`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `loai_xuat`, `sap`, `co`, `trang`

### `GET /api/bao-cao/dat-hang`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `theo`, `trang_thai`, `sap`, `co`, `trang`

## server/routes/bao-cao-nguon.ts

### `GET /api/bao-cao/phieu-ky`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `loai`, `tu`, `den`, `loai_phi`, `sap`, `co`, `trang`

### `GET /api/bao-cao/no-ky`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `sap`, `co`, `trang`

## server/routes/bao-cao.ts

### `GET /api/bao-cao/phieu-ban`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `loai`, `co_tinh`, `con_hieu_luc`, `giam`, `sap`, `co`, `trang`

### `GET /api/bao-cao/thu-chi`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `sap`, `co`, `trang`

### `GET /api/bao-cao/hang-trong-ngay`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `sap`, `co`, `trang`

### `GET /api/bao-cao/tong-quan`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `tu`, `den`

### `GET /api/bao-cao/cuoi-ngay`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `tu`, `den`

### `GET /api/bao-cao/ban-hang`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `theo`, `co`, `trang`

### `GET /api/bao-cao/kho`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `co`, `trang`

### `GET /api/bao-cao/cong-no`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `loai`, `co`, `trang`

### `GET /api/bao-cao/tai-chinh`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`

### `GET /api/bao-cao/tai-chinh/so-sanh`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `kieu`, `den`, `so`

## server/routes/bao-hanh.ts

### `GET /api/bao-hanh`

- Ai dùng được: chu quan_ly thu_ngan
- Tham số trên địa chỉ: `trang_thai`, `khach`, `dong`, `q`, `co`, `trang`

### `GET /api/sua-chua`

- Ai dùng được: chu quan_ly thu_ngan
- Tham số trên địa chỉ: `tu`, `den`, `trang_thai`, `qua_hen`, `q`, `co`, `trang`

### `GET /api/sua-chua/:id`

- Ai dùng được: chu quan_ly thu_ngan

### `POST /api/sua-chua`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ doi_tac_id: zId.nullish(), dong_id: zId.nullish(), ten_hang: z.string().trim().min(1, 'Chưa nhập tên máy, tên hàng').max(300), serial: chu, tinh_trang: z.string().trim().min(1, 'Chưa ghi tình trạng hỏng').max(1000), ket_qua: chu, trong_bao_hanh: z.boolean().default(false), ky_thuat_id: zId.nullish(), hen_tra: z.iso.date().nullish(), phi: zTien.default(0)})`

### `PUT /api/sua-chua/:id`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ doi_tac_id: zId.nullish(), dong_id: zId.nullish(), ten_hang: z.string().trim().min(1, 'Chưa nhập tên máy, tên hàng').max(300), serial: chu, tinh_trang: z.string().trim().min(1, 'Chưa ghi tình trạng hỏng').max(1000), ket_qua: chu, trong_bao_hanh: z.boolean().default(false), ky_thuat_id: zId.nullish(), hen_tra: z.iso.date().nullish(), phi: zTien.default(0)})`

### `POST /api/sua-chua/:id/trang-thai`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ trang_thai: z.enum(['tiep_nhan', 'dang_sua', 'xong', 'da_tra', 'huy']), phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat'), tai_khoan_id: zId.nullish(), khach_tra: zTien.optional(), phi: zTien.optional()})`

## server/routes/ca.ts

### `GET /api/ca`

- Ai dùng được: chu quan_ly thu_ngan

### `GET /api/ca/danh-sach`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `trang_thai`, `nguoi`, `tu`, `den`, `sap`, `co`, `trang`

### `POST /api/ca`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ tien_dau_ca: zTien })`

### `POST /api/ca/ket`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ tien_dem: zTien, ly_do: z.string().trim().max(300).default('') })`

### `POST /api/ca/:id/ghi-lech`

- Ai dùng được: chu quan_ly ke_toan

## server/routes/chung-tu.ts

### `POST /api/ban-hang`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ khoa_lap: zId, khach_id: zId.nullish(), nguoi_ban_id: zId.nullish(), bang_gia_id: zId.nullish(), dong: nhieuDong(zDongBan), kenh: z.string().trim().max(40).default(''), diem_dung: z.number().int().min(0).max(1e9).default(0), giao: zGiao.nullish(), giam_gia: zTien.default(0), thu_khac: zTien.default(0), thanh_toan: z.array(zTra).max(10).default([]), ghi_chu: zChu, khoan_phu: zKhoanPhu, thay_cho_id: zId.nullish(), don_dat_id: zId.nullish(), voucher: z.string().trim().max(60).nullish(), voucher_them: z.array(z.string().trim().max(60)).max(10).default([]), mat_mang_luc: z.iso .datetime({ offset: true }) .transform((s) => (Date.parse(s) > Date.now() ? new Date().toISOString() : s)) .nullish()})`

### `POST /api/tra-hang`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ khoa_lap: zId, hoa_don_id: zId.nullish(), khach_id: zId.nullish(), nguoi_lam_id: zId.nullish(), phi_tra: zTien.default(0), thu_khac_hoan: zTien.default(0), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), ghi_chu: zChu, dong: nhieuDong( z.object({ dong_goc_id: zId.nullish(), don_vi_id: zId.nullish(), so_luong: zSl, don_gia: zTien.default(0), lo: zLoXuat, lo_moi: zLoNhap }))})`

### `POST /api/doi-hang`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ tra: zTraHang.omit({ phuong_thuc: true, tai_khoan_id: true }), ban: zBan.omit({ thanh_toan: true, thay_cho_id: true, don_dat_id: true, mat_mang_luc: true, khach_id: true }), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), ghi_no: zTien.default(0), chenh: z.number().int()})`

### `POST /api/san-xuat`

- Ai dùng được: chu quan_ly kho
- Thân: `zPhieuKho.extend({ dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true }).extend({ lo: zLoNhap })) })`

### `POST /api/nhap-hang`

- Ai dùng được: chu quan_ly kho
- Thân: `z.object({ khoa_lap: zId, id: zId.nullish(), hoan_thanh: z.boolean(), ncc_id: zId.nullish(), nguoi_lam_id: zId.nullish(), dong: nhieuDong(zDong.extend({ lo: zLoNhap, thue: zThue })), khoan_phu: zKhoanPhu, giam_gia: zTien.default(0), chi_phi: zTien.default(0), chi_phi_khac: zTien.default(0), da_tra: zTien.default(0), cho_quy_am: z.boolean().default(false), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), so_ngoai: zChu, ghi_chu: zChu, don_dat_id: zId.nullish()})`

### `POST /api/tra-nhap`

- Ai dùng được: chu quan_ly kho
- Thân: `z.object({ khoa_lap: zId, phieu_nhap_id: zId, nguoi_lam_id: zId.nullish(), dong: nhieuDong(z.object({ dong_goc_id: zId, so_luong: zSl, lo: zLoXuat })), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), ghi_chu: zChu})`

### `POST /api/kiem-kho`

- Ai dùng được: chu quan_ly kho
- Thân: `zPhieuKho.extend({ dong: nhieuDong( z.object({ don_vi_id: zId, so_luong: z.coerce.number().min(0).max(1_000_000), ton_luc_dem: z.coerce.number<number>(), ton_xac_nhan: z.number().nullish(), ghi_chu: zChu, lo: zLoNhap}))})`

### `POST /api/xuat-huy`

- Ai dùng được: chu quan_ly kho
- Thân: `zPhieuKho.extend({ loai_xuat: z.enum(['', 'noi_bo']).default(''), nguoi_nhan: z.string().trim().max(200).default(''), sua_chua_id: zId.nullish(), ly_do: z.string().trim().min(1, 'Phải ghi lý do xuất').max(500), dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true }).extend({ lo: zLoXuat }))})`

### `POST /api/chuyen-hang`

- Ai dùng được: chu quan_ly kho
- Thân: `zPhieuKho.extend({ chi_nhanh_den_id: zId, dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true }).extend({ lo: zLoXuat }))})`

### `POST /api/chuyen-hang/:id/nhan`

- Ai dùng được: chu quan_ly kho
- Thân: `z.object({ dong: z .array(z.object({ id: zId, sl_nhan: z.number().min(0).max(1_000_000).refine(le3, 'tối đa 3 số lẻ'), lo: zLoXuat })) .max(1000) .default([])})`

### `POST /api/dat-hang`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ khoa_lap: zId, id: zId.nullish(), hoan_thanh: z.boolean().default(true), doi_tac_id: zId.nullish(), nguoi_ban_id: zId.nullish(), bang_gia_id: zId.nullish(), nguoi_lam_id: zId.nullish(), kenh: z.string().trim().max(40).default(''), giao_dat: zGiaoDat.nullish(), dong: nhieuDong(zDong.extend({ thue: zThue })), giam_gia: zTien.default(0), coc: zTien.default(0), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), hen_ngay: z.iso.date().nullish(), ghi_chu: zChu, cho_don_id: zId.nullish()})`

### `POST /api/dat-nhap`

- Ai dùng được: chu quan_ly kho
- Thân: `z.object({ khoa_lap: zId, id: zId.nullish(), hoan_thanh: z.boolean().default(true), doi_tac_id: zId.nullish(), nguoi_ban_id: zId.nullish(), bang_gia_id: zId.nullish(), nguoi_lam_id: zId.nullish(), kenh: z.string().trim().max(40).default(''), giao_dat: zGiaoDat.nullish(), dong: nhieuDong(zDong.extend({ thue: zThue })), giam_gia: zTien.default(0), coc: zTien.default(0), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), hen_ngay: z.iso.date().nullish(), ghi_chu: zChu, cho_don_id: zId.nullish()})`

### `POST /api/chung-tu/:id/ket-thuc`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat'), tai_khoan_id: zId.nullish() })`

### `POST /api/dat-hang/gop`

- Ai dùng được: chu quan_ly
- Thân: `zGopDon`

### `POST /api/hoa-don/nguoi-ban`

- Ai dùng được: chu
- Thân: `zDoiNguoiBan`

### `PUT /api/dau-sao`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Thân: `zDauSao`

### `PUT /api/chung-tu/:id/ghi-chu`

- Ai dùng được: chu
- Thân: `zSuaHoaDon`

### `POST /api/chung-tu/:id/huy`

- Ai dùng được: chu
- Thân: `z.object({ ly_do: z.string().trim().min(3, 'Phải ghi lý do hủy').max(300) })`

### `GET /api/chung-tu`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `loai`, `tu`, `den`, `theo_ngay`, `trang_thai`, `nguoi`, `doi_tac`, `phuong_thuc`, `kenh`, `con_no`, `nguoi_ban`, `nguoi_lap`, `nguoi_lam`, `bang_gia`, `tre`, `so_ngoai`, `giao`, `tra_hang`, `loai_tra`, `chieu`, `khop`, `sao`, `q`, `sap`, `co`, `trang`

### `GET /api/chung-tu-dong`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `loai`, `tu`, `den`, `theo_ngay`, `trang_thai`, `nguoi`, `doi_tac`, `phuong_thuc`, `kenh`, `con_no`, `nguoi_ban`, `nguoi_lap`, `nguoi_lam`, `bang_gia`, `tre`, `so_ngoai`, `giao`, `tra_hang`, `loai_tra`, `chieu`, `khop`, `sao`, `q`, `co`, `trang`

### `GET /api/chung-tu/:id`

- Ai dùng được: chu quan_ly ke_toan

## server/routes/dang-nhap.ts

### `POST /api/dang-nhap`

- Ai dùng được: không cần đăng nhập
- Thân: `z.object({ ten_dang_nhap: z.string().trim().toLowerCase().min(1, 'Chưa nhập tên đăng nhập').max(60), mat_khau: z.string().min(1, 'Chưa nhập mật khẩu').max(200), duy_tri: z.boolean().default(false), ma2: z.string().trim().max(20).nullish()})`

### `POST /api/may-moi/ma`

- Ai dùng được: không cần đăng nhập
- Thân: `z.object({ nguoi_dung_id: zId, ma: z.string().trim().max(10), duy_tri: z.boolean().default(false) })`

### `POST /api/may-moi/gui-lai`

- Ai dùng được: không cần đăng nhập
- Thân: `zMayCho.pick({ nguoi_dung_id: true })`

### `GET /api/may-nay`

- Ai dùng được: không cần đăng nhập

### `POST /api/dang-nhap-pin`

- Ai dùng được: không cần đăng nhập
- Thân: `z.object({ nguoi_dung_id: zId, pin: z.string().max(6), ma2: z.string().trim().max(20).nullish() })`

### `POST /api/lam-moi`

- Ai dùng được: không cần đăng nhập

### `POST /api/dang-xuat`

- Ai dùng được: không cần đăng nhập

### `POST /api/quen-mat-khau`

- Ai dùng được: không cần đăng nhập
- Thân: `z.object({ ten_dang_nhap: z.string().trim().toLowerCase().min(1, 'Chưa nhập tên đăng nhập').max(60) })`

### `POST /api/dat-lai-mat-khau`

- Ai dùng được: không cần đăng nhập
- Thân: `z.object({ ten_dang_nhap: z.string().trim().toLowerCase().max(60), ma: z.string().trim().max(40), moi: z.string().max(200) })`

### `GET /api/toi`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `POST /api/doi-mat-khau`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Thân: `z.object({ cu: z.string().max(200), moi: z.string().max(200) })`

### `POST /api/toi/pin`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Thân: `z.object({ mat_khau: z.string().max(200), pin: z.string().max(6) })`

### `POST /api/toi/ma2/bat-dau`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Thân: `z.object({ mat_khau: z.string().max(200) })`

### `POST /api/toi/ma2/bat`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Thân: `z.object({ ma: z .string() .trim() .regex(/^\\d{6}$/, 'Mã xác thực gồm 6 số')})`

### `POST /api/toi/ma2/tat`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Thân: `z.object({ mat_khau: z.string().max(200) })`

### `GET /api/toi/phien`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `tat_ca`

### `POST /api/toi/phien/:id/dang-xuat`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

## server/routes/danh-ba.ts

### `GET /api/doi-tac/:id/anh`

- Ai dùng được: chu quan_ly thu_ngan ke_toan

### `POST /api/doi-tac/nhap-file`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ loai: z.enum(['khach', 'ncc']), thu: z.boolean(), trung: z.enum(['cap_nhat', 'bo_qua']).default('cap_nhat'), dong: z.array(z.record(z.string(), z.unknown())).min(1, 'File không có dòng nào').max(5000, 'Mỗi lần nhập tối đa 5.000 dòng')})`

### `POST /api/doi-tac/:id/cung-la`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ ncc_id: zId.nullish(), tao_moi: z.boolean().default(false) })`

### `POST /api/doi-tac/:id/can-tru`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ so_tien: zTien.min(1, 'Số tiền phải lớn hơn 0'), ghi_chu: chu })`

### `GET /api/nhom-ncc`

- Ai dùng được: chu quan_ly ke_toan kho

### `POST /api/nhom-ncc`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), ghi_chu: chu })`

### `PUT /api/nhom-ncc/:id`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), ghi_chu: chu })`

### `DELETE /api/nhom-ncc/:id`

- Ai dùng được: chu quan_ly ke_toan

### `GET /api/nhom-dieu-kien`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `dem`

### `POST /api/nhom-dieu-kien`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), dieu_kien: zDieuKien, ghi_chu: chu })`

### `PUT /api/nhom-dieu-kien/:id`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), dieu_kien: zDieuKien, ghi_chu: chu })`

### `DELETE /api/nhom-dieu-kien/:id`

- Ai dùng được: chu quan_ly

## server/routes/danh-muc-hang.ts

### `GET /api/nhom-hang`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `POST /api/nhom-hang`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), cha_id: zId.nullish()})`

### `PUT /api/nhom-hang/:id`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), cha_id: zId.nullish()})`

### `DELETE /api/nhom-hang/:id`

- Ai dùng được: chu quan_ly

### `GET /api/nhan-hang`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `PUT /api/nhan-hang`

- Ai dùng được: chu quan_ly
- Thân: `z .object({ loai: z.enum(['thuong_hieu', 'vi_tri', 'don_vi', 'thuoc_tinh', 'gia_tri']), thuoc_tinh: z.string().max(50).default(''), cu: z.string().min(1).max(300), moi: z.string().trim().max(300)}) .refine((v) => v.loai !== 'don_vi' \|\| v.moi.length <= 40, 'Tên đơn vị dài quá 40 chữ') .refine((v) => v.loai !== 'thuoc_tinh' \|\| (v.moi.length <= 50 && !/[:;]/.test(v.moi)), 'Tên thuộc tính tối đa 50 chữ, không có dấu hai chấm, chấm phẩy') .refine((v) => v.loai !== 'gia_tri' \|\| (v.moi.length <= 200 && !v.moi.includes(';')), 'Giá trị thuộc tính tối đa 200 chữ, không có dấu chấm phẩy')`

## server/routes/dich-vu.ts

### `GET /api/dich-vu`

- Ai dùng được: chu quan_ly ke_toan kho
- Tham số trên địa chỉ: `tu`, `den`, `q`, `sap`, `co`, `trang`

### `POST /api/dich-vu`

- Ai dùng được: chu quan_ly ke_toan kho
- Thân: `z.object({ khoa_lap: zId, loai_thu_chi_id: z.uuid('Chưa chọn loại chi'), doi_tuong: z.enum(['ncc', 'khac']).default('ncc'), nguoi_id: zId.nullish(), nguoi: zChu, tong: zTien.min(1, 'Số tiền cần thanh toán phải lớn hơn 0'), da_tra: zTien, phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat'), tai_khoan_id: zId.nullish(), so_ngoai: zChu, ghi_chu: z.string().trim().max(500).default(''), nguoi_lam_id: zId.nullish(), cho_quy_am: z.boolean().default(false)})`

## server/routes/doi-tac.ts

### `GET /api/doi-tac`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `loai`, `q`, `nhom`, `no_tu`, `no_den`, `ngay_no_tu`, `ngay_no_den`, `mua_tu`, `mua_den`, `mua_tu_ngay`, `mua_den_ngay`, `tao_tu`, `tao_den`, `gd_tu`, `gd_den`, `nguoi_tao`, `phu_trach`, `loai_khach`, `gioi_tinh`, `sinh_nhat`, `khu_vuc`, `mua_trong_ngay`, `vang_ngay`, `moi_trong_ngay`, `zalo`, `id`, `trang_thai`, `sap`, `co`, `trang`

### `POST /api/doi-tac`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ loai: zLoai, ma: chu(40).default(''), ten: chu(200).min(1, 'Chưa nhập tên'), sdt: zSdt.default(''), dia_chi: o300, email: o300, ma_so_thue: o300, nhom: o300, ghi_chu: o300, no_toi_da: zTien.default(0), sdt2: zSdt.optional(), ngay_sinh: zNgaySinh.optional(), gioi_tinh: z.enum(['', 'nam', 'nu']).optional(), facebook: chu(300).optional(), khu_vuc: chu(100).optional(), phuong_xa: chu(100).optional(), loai_khach: z.enum(['ca_nhan', 'cong_ty']).optional(), ten_cong_ty: chu(300).optional(), cccd: zCccd.optional(), anh: zAnh.optional(), phu_trach_id: z.uuid().nullable().optional(), nhom_phu: z.array(chu(100).min(1, 'Tên nhóm đang trống')).max(20, 'Một khách thuộc tối đa 20 nhóm').optional(), xuat_hd: zXuatHd.optional(), dia_chi_khac: z.array(zNoiNhan).max(20, 'Mỗi khách ghi tối đa 20 nơi nhận hàng').optional()})`

### `PUT /api/doi-tac/:id`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `zHoSo.extend({ hoat_dong: z.boolean().default(true), vua_doi: zVuaDoi })`

### `POST /api/doi-tac/phu-trach`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ khach: z.array(zId).min(1, 'Chưa chọn khách nào').max(1000, 'Mỗi lần đổi tối đa 1.000 khách'), phu_trach_id: zId.nullable() })`

### `DELETE /api/doi-tac/:id`

- Ai dùng được: chu quan_ly thu_ngan

### `GET /api/doi-tac/:id/so-no`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `co`, `trang`

### `POST /api/doi-tac/:id/thanh-toan`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ khoa_lap: zId, so_tien: zTien, chiet_khau: zTien.default(0), phuong_thuc: zPt, tai_khoan_id: zId.nullish(), ghi_chu: chu, cho_tra_truoc: z.boolean().default(false), cho_quy_am: z.boolean().default(false)})`

### `POST /api/doi-tac/:id/dieu-chinh`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ no_moi: z.number().int().min(-1e12).max(1e12), no_cu: z.number().int(), ghi_chu: z.string().trim().min(1, 'Phải ghi lý do điều chỉnh').max(300)})`

### `GET /api/nhom-khach`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `POST /api/nhom-khach`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), giam: z.coerce.number().min(0).max(100).default(0), bang_gia_id: zId.nullish(), mua_tu: zTien.default(0), ghi_chu: chu})`

### `PUT /api/nhom-khach/:id`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), giam: z.coerce.number().min(0).max(100).default(0), bang_gia_id: zId.nullish(), mua_tu: zTien.default(0), ghi_chu: chu})`

### `DELETE /api/nhom-khach/:id`

- Ai dùng được: chu quan_ly

## server/routes/giao-hang.ts

### `GET /api/giao-hang/nguoi`

- Ai dùng được: chu quan_ly thu_ngan kho

### `GET /api/giao-hang`

- Ai dùng được: chu quan_ly thu_ngan kho
- Tham số trên địa chỉ: `tu`, `den`, `cho_xu_ly`, `trang_thai`, `doi_tac`, `khach`, `nguoi_giao`, `dich_vu`, `khu_vuc`, `q`, `co`, `trang`

### `PUT /api/giao-hang/:id`

- Ai dùng được: chu quan_ly thu_ngan kho
- Thân: `zGiao.omit({ thu_ho: true }).extend({ thu_ho: z.number().int().min(0).max(1e12), ...zGoiHang.partial().shape })`

### `POST /api/giao-hang/:id/trang-thai`

- Ai dùng được: chu quan_ly thu_ngan kho
- Thân: `z.object({ trang_thai: zTt, huy_hoa_don: z.boolean().default(false), giao_luc: zLuc.nullish() })`

### `PUT /api/giao-hang/:id/giao-luc`

- Ai dùng được: chu quan_ly thu_ngan kho
- Thân: `z.object({ giao_luc: zLuc })`

## server/routes/hang-hoa.ts

### `GET /api/hang-hoa/tim`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `q`, `bang_gia`, `nhom`, `ban`, `kho`, `san_xuat`, `co`, `trang`

### `POST /api/hang-hoa/don-vi`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Thân: `z.object({ hang: z.array(zId).max(1000), bang_gia_id: zId.nullish() })`

### `GET /api/hang-hoa`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `q`, `trung_ten`, `thuong_hieu`, `vi_tri`, `don_vi`, `nhom`, `thuoc_tinh`, `gia_tri`, `nguoi_tao`, `sao`, `truc_tiep`, `du_kien`, `ncc`, `tu`, `den`, `loai`, `trang_thai`, `ton`, `sap`, `co`, `trang`

### `GET /api/hang-hoa/:id`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `GET /api/hang-hoa/:id/anh`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `thu`

### `GET /api/hang-hoa/:id/the-kho`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `co`, `trang`

### `GET /api/hang-hoa/:id/lo`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `tat_ca`

### `GET /api/lo/:id/lich-su`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `GET /api/lo`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `loai`, `da_xuat`, `q`, `han`, `co`, `trang`

### `POST /api/hang-hoa`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ ma: z.string().trim().max(40).default(''), ten: z.string().trim().min(1, 'Chưa nhập tên hàng').max(300), loai: z.enum(['hang', 'dich_vu', 'combo']).default('hang'), nhom_id: zId.nullish(), thuong_hieu: chu, vi_tri: chu, mo_ta: z.string().trim().max(3000).default(''), ton_min: soLuong, ton_max: soLuong, don_vi: z.string().trim().min(1, 'Chưa nhập đơn vị').max(40), gia_ban: zTien, ma_vach: maVach, don_vi_phu: z .array( z.object({ id: zId.nullish(), ten: z.string().trim().min(1, 'Chưa nhập tên đơn vị phụ').max(40), quy_doi: z.coerce.number().gt(1, 'Quy đổi phải lớn hơn 1').max(100_000).refine(le3, 'Quy đổi chỉ được tối đa 3 số lẻ'), gia_ban: zTien, ma_vach: maVach, ban_truc_tiep: z.boolean().default(true), gia_bang: zGiaBang})) .max(10) .default([]), ton_dau: soLuong, gia_von_dau: zTien.default(0), theo_doi: z.enum(['khong', 'lo', 'serial']).default('khong'), san_xuat: z.boolean().default(false), bao_hanh: z.number().int().min(0).max(240).default(0), bao_tri: z.number().int().min(0).max(240).default(0), thue: z.enum(THUE).default(''), anh: zAnh.default(''), anh_phu: z.array(zAnh.min(1, 'Ảnh đang trống')).max(4, 'Mỗi hàng tối đa 5 ảnh').default([]), trong_luong: z.coerce.number().min(0).max(100_000_000).refine(le3, 'Trọng lượng chỉ được tối đa 3 số lẻ').default(0), ban_truc_tiep: z.boolean().default(true), goc_truc_tiep: z.boolean().default(true), tich_diem: z.boolean().default(true), mau_ghi_chu: z.string().trim().max(500, 'Mẫu ghi chú tối đa 500 chữ').default(''), thuoc_tinh: zThuocTinh.default([]), chi_nhanh_ids: z.array(zId).min(1, 'Chọn ít nhất một chi nhánh được bán').max(500).nullish(), gia_bang: zGiaBang, cung_loai: zId.nullish(), thanh_phan: z .array( z.object({ hang_hoa_id: zId, so_luong: z.coerce .number() .positive('Số lượng thành phần phải lớn hơn 0') .max(1_000_000) .refine(le3, 'Số lượng thành phần chỉ được tối đa 3 số lẻ')})) .max(100) .default([])})`

### `POST /api/hang-hoa/nhap-file`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ thu: z.boolean(), dong: z.array(z.record(z.string(), z.unknown())).min(1, 'File không có dòng nào').max(5000, 'Mỗi lần nhập tối đa 5.000 dòng')})`

### `PUT /api/hang-hoa/:id`

- Ai dùng được: chu quan_ly
- Thân: `zHang.extend({ vua_doi: zVuaDoi })`

### `POST /api/hang-hoa/:id/trang-thai`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ hoat_dong: z.boolean() })`

### `POST /api/hang-hoa/nhieu`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ hang: z.array(zId).min(1, 'Chưa chọn hàng nào').max(1000, 'Mỗi lần làm tối đa 1.000 hàng'), viec: z.enum(['nhom', 'ngung', 'mo', 'bat_truc_tiep', 'tat_truc_tiep', 'bat_diem', 'tat_diem', 'xoa']), nhom_id: zId.nullish()})`

### `DELETE /api/hang-hoa/:id`

- Ai dùng được: chu quan_ly

## server/routes/khoan-phu.ts

### `GET /api/khoan-phu`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `loai`, `dang_dung`

### `POST /api/khoan-phu`

- Ai dùng được: chu
- Thân: `z .object({ loai: zLoai, ma: z.string().trim().max(30).default(''), ten: z.string().trim().min(1, 'Chưa nhập tên khoản').max(100), kieu: z.enum(['tien', 'phan_tram']).default('tien'), muc: z.number().min(0).max(1_000_000_000_000).multipleOf(0.01, 'Mức chỉ được tối đa 2 số lẻ').default(0), tu_dong: z.boolean().default(false), hoat_dong: z.boolean().default(true)}) .refine((k) => k.kieu !== 'phan_tram' \|\| k.muc <= 100, 'Phần trăm không được quá 100') .refine((k) => k.kieu !== 'tien' \|\| Number.isInteger(k.muc), 'Số tiền phải là số nguyên')`

### `PUT /api/khoan-phu/:id`

- Ai dùng được: chu
- Thân: `z .object({ loai: zLoai, ma: z.string().trim().max(30).default(''), ten: z.string().trim().min(1, 'Chưa nhập tên khoản').max(100), kieu: z.enum(['tien', 'phan_tram']).default('tien'), muc: z.number().min(0).max(1_000_000_000_000).multipleOf(0.01, 'Mức chỉ được tối đa 2 số lẻ').default(0), tu_dong: z.boolean().default(false), hoat_dong: z.boolean().default(true)}) .refine((k) => k.kieu !== 'phan_tram' \|\| k.muc <= 100, 'Phần trăm không được quá 100') .refine((k) => k.kieu !== 'tien' \|\| Number.isInteger(k.muc), 'Số tiền phải là số nguyên')`

### `DELETE /api/khoan-phu/:id`

- Ai dùng được: chu

## server/routes/khuyen-mai.ts

### `GET /api/khuyen-mai/dang-chay`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `GET /api/khuyen-mai/cua-khach`

- Ai dùng được: chu quan_ly thu_ngan
- Tham số trên địa chỉ: `khach`, `sua`

### `GET /api/khuyen-mai`

- Ai dùng được: chu quan_ly
- Tham số trên địa chỉ: `q`, `trang_thai`, `hinh_thuc`, `sap`, `co`, `trang`

### `POST /api/khuyen-mai`

- Ai dùng được: chu quan_ly
- Thân: `z .object({ ma: z .string() .trim() .toUpperCase() .regex(/^[A-Z0-9_.-]{0,30}$/, 'Mã chỉ gồm chữ không dấu, số và dấu gạch') .default(''), ten: z.string().trim().min(1, 'Chưa nhập tên chương trình').max(200), pham_vi: z.enum(['hoa_don', 'nhom', 'hang']), nhom_id: zId.nullish(), hang_hoa_id: zId.nullish(), tien_tu: zTien.default(0), sl_tu: z.coerce.number().min(0).max(1_000_000).default(0), kieu: z.enum(['phan_tram', 'tien']).default('phan_tram'), muc: zMuc.default(0), tu_ngay: z.iso.date(), den_ngay: z.iso.date(), chi_nhanh_id: zId.nullish(), hoat_dong: z.boolean().default(true), hinh_thuc: z.enum(['giam', 'tang_hang', 'giam_hang', 'tang_voucher']).default('giam'), bac: z.array(zBac).max(10, 'Nhiều nhất 10 mức').default([]), kem_tien_tu: zTien.default(0), thang: zSo(1, 12), ngay: zSo(1, 31), thu: zSo(0, 6), gio_tu: zGio, gio_den: zGio, sinh_nhat: z.enum(['', 'ngay', 'tuan', 'thang']).default(''), so_lan_khach: z.number().int().min(0).max(1000).default(0), nhom_khach: z.array(z.string().trim().min(1).max(100)).max(100).default([]), nguoi_ban_ids: z.array(zId).max(200).default([]), ghi_chu: z.string().trim().max(500).default('')}) .refine((b) => b.den_ngay >= b.tu_ngay, 'Ngày kết thúc phải sau ngày bắt đầu') .refine((b) => b.kieu !== 'phan_tram' \|\| b.muc <= 100, 'Giảm nhiều nhất 100%') .refine((b) => b.pham_vi !== 'nhom' \|\| b.nhom_id, 'Chưa chọn nhóm hàng') .refine((b) => b.pham_vi !== 'hang' \|\| b.hang_hoa_id, 'Chưa chọn hàng') .refine((b) => !!b.gio_tu === !!b.gio_den, 'Khung giờ phải có cả giờ bắt đầu và giờ kết thúc') .refine((b) => b.hinh_thuc === 'giam' \|\| b.bac.length, 'Chưa nhập điều kiện và phần được hưởng') .refine((b) => b.hinh_thuc !== 'giam' \|\| b.bac.length \|\| b.muc > 0, 'Mức giảm phải lớn hơn 0')`

### `PUT /api/khuyen-mai/:id`

- Ai dùng được: chu quan_ly
- Thân: `z .object({ ma: z .string() .trim() .toUpperCase() .regex(/^[A-Z0-9_.-]{0,30}$/, 'Mã chỉ gồm chữ không dấu, số và dấu gạch') .default(''), ten: z.string().trim().min(1, 'Chưa nhập tên chương trình').max(200), pham_vi: z.enum(['hoa_don', 'nhom', 'hang']), nhom_id: zId.nullish(), hang_hoa_id: zId.nullish(), tien_tu: zTien.default(0), sl_tu: z.coerce.number().min(0).max(1_000_000).default(0), kieu: z.enum(['phan_tram', 'tien']).default('phan_tram'), muc: zMuc.default(0), tu_ngay: z.iso.date(), den_ngay: z.iso.date(), chi_nhanh_id: zId.nullish(), hoat_dong: z.boolean().default(true), hinh_thuc: z.enum(['giam', 'tang_hang', 'giam_hang', 'tang_voucher']).default('giam'), bac: z.array(zBac).max(10, 'Nhiều nhất 10 mức').default([]), kem_tien_tu: zTien.default(0), thang: zSo(1, 12), ngay: zSo(1, 31), thu: zSo(0, 6), gio_tu: zGio, gio_den: zGio, sinh_nhat: z.enum(['', 'ngay', 'tuan', 'thang']).default(''), so_lan_khach: z.number().int().min(0).max(1000).default(0), nhom_khach: z.array(z.string().trim().min(1).max(100)).max(100).default([]), nguoi_ban_ids: z.array(zId).max(200).default([]), ghi_chu: z.string().trim().max(500).default('')}) .refine((b) => b.den_ngay >= b.tu_ngay, 'Ngày kết thúc phải sau ngày bắt đầu') .refine((b) => b.kieu !== 'phan_tram' \|\| b.muc <= 100, 'Giảm nhiều nhất 100%') .refine((b) => b.pham_vi !== 'nhom' \|\| b.nhom_id, 'Chưa chọn nhóm hàng') .refine((b) => b.pham_vi !== 'hang' \|\| b.hang_hoa_id, 'Chưa chọn hàng') .refine((b) => !!b.gio_tu === !!b.gio_den, 'Khung giờ phải có cả giờ bắt đầu và giờ kết thúc') .refine((b) => b.hinh_thuc === 'giam' \|\| b.bac.length, 'Chưa nhập điều kiện và phần được hưởng') .refine((b) => b.hinh_thuc !== 'giam' \|\| b.bac.length \|\| b.muc > 0, 'Mức giảm phải lớn hơn 0')`

### `GET /api/doi-tac/:id/so-diem`

- Ai dùng được: chu quan_ly thu_ngan
- Tham số trên địa chỉ: `co`, `trang`

### `POST /api/doi-tac/:id/diem`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ diem: z.number().int().min(-1e9).max(1e9), diem_cu: z.number().int(), ghi_chu: z.string().trim().min(1, 'Phải ghi lý do').max(300)})`

## server/routes/lien-quan.ts

### `GET /api/tim-ma`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `ma`

### `GET /api/nguoi/:id/phieu`

- Ai dùng được: chu quan_ly ke_toan kho

### `GET /api/nguoi`

- Ai dùng được: chu quan_ly ke_toan kho
- Tham số trên địa chỉ: `ten`

### `GET /api/hang-hoa/:id/don-cho`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `GET /api/hang-hoa/:id/dung-o`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `GET /api/hang-hoa/:id/doi-tac`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `q`, `sap`, `co`, `trang`, `loai`

### `GET /api/doi-tac/:id/hang-hoa`

- Ai dùng được: chu quan_ly thu_ngan ke_toan
- Tham số trên địa chỉ: `q`, `sap`, `co`, `trang`

### `GET /api/doi-tac/:id/dang-co`

- Ai dùng được: chu quan_ly thu_ngan ke_toan

### `GET /api/doi-tac/:id/voucher`

- Ai dùng được: chu quan_ly thu_ngan ke_toan

### `GET /api/dat-hang/:id/con-thieu`

- Ai dùng được: chu quan_ly

## server/routes/mau-luong.ts

### `GET /api/mau-luong`

- Ai dùng được: chu ke_toan

### `POST /api/mau-luong`

- Ai dùng được: chu ke_toan
- Thân: `z.object({ ten: chu(100).min(1, 'Chưa nhập tên mẫu lương'), ghi_chu: chu(300).default(''), muc: zMuc })`

### `PUT /api/mau-luong/:id`

- Ai dùng được: chu ke_toan
- Thân: `z.object({ ten: chu(100).min(1, 'Chưa nhập tên mẫu lương'), ghi_chu: chu(300).default(''), muc: zMuc })`

### `DELETE /api/mau-luong/:id`

- Ai dùng được: chu ke_toan

### `POST /api/mau-luong/:id/ap-lai`

- Ai dùng được: chu ke_toan

## server/routes/may.ts

### `GET /api/may`

- Ai dùng được: chu

### `GET /api/may/xin`

- Ai dùng được: chu

### `POST /api/may/go`

- Ai dùng được: chu
- Thân: `z.object({ nguoi: zId, thietBi: zId })`

### `POST /api/toi/zalo`

- Ai dùng được: chu
- Thân: `zMk.extend({ khoa_bot: z .string() .trim() .regex(/^[\\w-]+:[\\w-]{10,200}$/, 'Bot Token chưa đúng. Hãy chép cả dòng, có dấu hai chấm ở giữa')})`

### `POST /api/toi/zalo/kiem`

- Ai dùng được: chu

### `POST /api/toi/zalo/thu`

- Ai dùng được: chu

### `POST /api/toi/zalo/bo`

- Ai dùng được: chu
- Thân: `z.object({ mat_khau: z.string().max(200) })`

## server/routes/nguoi-dung.ts

### `GET /api/nguoi-dung/ten`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `GET /api/nguoi-dung`

- Ai dùng được: chu

### `POST /api/nguoi-dung`

- Ai dùng được: chu
- Thân: `z.object({ ten_dang_nhap: z .string() .trim() .toLowerCase() .regex(/^[a-z0-9._-]{3,40}$/, 'Tên đăng nhập gồm 3 đến 40 chữ không dấu, số'), ten: chu.min(1, 'Chưa nhập tên'), vai_tro: z.string(), chi_nhanh: z.array( z.union([zId.transform((id) => ({ id, vai_tro: null as string \| null })), z.object({ id: zId, vai_tro: z.string().nullable() })])), hoat_dong: z.boolean().default(true), mat_khau: z.string().max(200).nullish(), sdt: chu.default(''), email: chu.default(''), quyen_them: zQuyen, quyen_bot: zQuyen, gio_vao: z .record( z.string().regex(/^[0-6]$/), z.tuple([zGio, zGio]).refine(([a, b]) => a < b, 'Giờ kết thúc phải sau giờ bắt đầu')) .nullish(), tao_nhan_vien: z.boolean().default(false)})`

### `PUT /api/nguoi-dung/:id`

- Ai dùng được: chu
- Thân: `z.object({ ten_dang_nhap: z .string() .trim() .toLowerCase() .regex(/^[a-z0-9._-]{3,40}$/, 'Tên đăng nhập gồm 3 đến 40 chữ không dấu, số'), ten: chu.min(1, 'Chưa nhập tên'), vai_tro: z.string(), chi_nhanh: z.array( z.union([zId.transform((id) => ({ id, vai_tro: null as string \| null })), z.object({ id: zId, vai_tro: z.string().nullable() })])), hoat_dong: z.boolean().default(true), mat_khau: z.string().max(200).nullish(), sdt: chu.default(''), email: chu.default(''), quyen_them: zQuyen, quyen_bot: zQuyen, gio_vao: z .record( z.string().regex(/^[0-6]$/), z.tuple([zGio, zGio]).refine(([a, b]) => a < b, 'Giờ kết thúc phải sau giờ bắt đầu')) .nullish(), tao_nhan_vien: z.boolean().default(false)})`

### `POST /api/nguoi-dung/:id/ma-dat-lai`

- Ai dùng được: chu

### `POST /api/nguoi-dung/:id/bo-ma2`

- Ai dùng được: chu

### `DELETE /api/nguoi-dung/:id`

- Ai dùng được: chu

### `GET /api/vai-tro`

- Ai dùng được: chu

### `POST /api/vai-tro`

- Ai dùng được: chu
- Thân: `z.object({ ten: zTen, tu: z.string().nullish() })`

### `PUT /api/vai-tro/:ma`

- Ai dùng được: chu
- Thân: `z.object({ quyen: z.array(z.enum(MOI_QUYEN)).optional(), ten: zTen.optional() })`

### `DELETE /api/vai-tro/:ma`

- Ai dùng được: chu

## server/routes/nhan-vien.ts

### `GET /api/nhan-vien`

- Ai dùng được: chu quan_ly ke_toan

### `GET /api/nhan-vien/:id/anh`

- Ai dùng được: chu quan_ly ke_toan

### `POST /api/nhan-vien`

- Ai dùng được: chu quan_ly
- Thân: `zNv`

### `POST /api/nhan-vien/nhap-file`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ dong: z.array(zO).min(1, 'File không có dòng nào').max(1000, 'Mỗi lần nhập tối đa 1.000 dòng') })`

### `PUT /api/nhan-vien/:id{[0-9a-f-]{36}}`

- Ai dùng được: chu quan_ly
- Thân: `zNv.extend({ van_nghi: z.boolean().default(false) })`

### `DELETE /api/nhan-vien/:id`

- Ai dùng được: chu quan_ly

### `PUT /api/nhan-vien/:id/muc`

- Ai dùng được: chu ke_toan
- Thân: `zMuc.extend({ mau_luong_id: zId.nullable().optional() })`

### `GET /api/hoa-hong`

- Ai dùng được: chu ke_toan

### `GET /api/hoa-hong/gia`

- Ai dùng được: chu ke_toan

### `POST /api/hoa-hong`

- Ai dùng được: chu ke_toan
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên bảng').max(100), muc_chung: z.coerce.number().min(0).max(100), hoat_dong: z.boolean().default(true), dong: z .array( z .object({ nhom_id: zId.nullish(), hang_hoa_id: zId.nullish(), kieu: z.enum(['phan_tram', 'tien']), muc: z.coerce.number().min(0).max(1e10)}) .refine((d) => !d.nhom_id !== !d.hang_hoa_id, 'Mỗi dòng chọn một nhóm hoặc một hàng') .refine((d) => d.kieu === 'tien' \|\| d.muc <= 100, 'Hoa hồng nhiều nhất 100%')) .max(2000)})`

### `PUT /api/hoa-hong/:id`

- Ai dùng được: chu ke_toan
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên bảng').max(100), muc_chung: z.coerce.number().min(0).max(100), hoat_dong: z.boolean().default(true), dong: z .array( z .object({ nhom_id: zId.nullish(), hang_hoa_id: zId.nullish(), kieu: z.enum(['phan_tram', 'tien']), muc: z.coerce.number().min(0).max(1e10)}) .refine((d) => !d.nhom_id !== !d.hang_hoa_id, 'Mỗi dòng chọn một nhóm hoặc một hàng') .refine((d) => d.kieu === 'tien' \|\| d.muc <= 100, 'Hoa hồng nhiều nhất 100%')) .max(2000)})`

### `DELETE /api/hoa-hong/:id`

- Ai dùng được: chu ke_toan

### `GET /api/ca-truc`

- Ai dùng được: chu quan_ly ke_toan

### `POST /api/ca-truc`

- Ai dùng được: chu quan_ly
- Thân: `z .object({ ten: z.string().trim().min(1, 'Chưa nhập tên ca').max(60), bat_dau: zGio, ket_thuc: zGio, cong: z.coerce.number().positive('Số công phải lớn hơn 0').max(3), moi_chi_nhanh: z.boolean().default(true), hoat_dong: z.boolean().default(true)}) .refine((v) => v.bat_dau !== v.ket_thuc, 'Giờ bắt đầu và kết thúc phải khác nhau')`

### `PUT /api/ca-truc/:id`

- Ai dùng được: chu quan_ly
- Thân: `z .object({ ten: z.string().trim().min(1, 'Chưa nhập tên ca').max(60), bat_dau: zGio, ket_thuc: zGio, cong: z.coerce.number().positive('Số công phải lớn hơn 0').max(3), moi_chi_nhanh: z.boolean().default(true), hoat_dong: z.boolean().default(true)}) .refine((v) => v.bat_dau !== v.ket_thuc, 'Giờ bắt đầu và kết thúc phải khác nhau')`

### `DELETE /api/ca-truc/:id`

- Ai dùng được: chu quan_ly

### `GET /api/lich-lam`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`

### `GET /api/lich-lam/du-kien`

- Ai dùng được: chu ke_toan
- Tham số trên địa chỉ: `tu`, `den`

### `POST /api/lich-lam`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ nhan_vien: z.array(zId).min(1, 'Chưa chọn nhân viên').max(200), ca_id: zId, ngay: z.array(z.iso.date()).min(1, 'Chưa chọn ngày').max(31), lap_den: z.iso.date().nullish()})`

### `POST /api/lich-lam/xoa`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ nhan_vien_id: zId, ca_id: zId, ngay: z.iso.date(), ca_sau: z.boolean().default(false) })`

### `GET /api/nhan-vien/cham-cong`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `thang`

### `PUT /api/nhan-vien/cham-cong`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ nhan_vien_id: zId, ngay: z.iso.date(), ca_id: zId.nullish(), loai: z.enum(['lam', 'phep', 'nghi']).default('lam'), vao: zGio.nullish(), ra: zGio.nullish(), cong: z.coerce.number().min(0).max(3).nullish(), ghi_chu: chu, xoa: z.boolean().default(false), thay_the: z.boolean().default(false)})`

### `POST /api/nhan-vien/cham-hang-loat`

- Ai dùng được: chu quan_ly
- Thân: `z.object({ tu: z.iso.date(), den: z.iso.date() })`

### `POST /api/nhan-vien/:id/tam-ung`

- Ai dùng được: chu ke_toan
- Thân: `z.object({ khoa_lap: zId, so_tien: zTien.min(1, 'Chưa nhập số tiền'), phuong_thuc: zPt, tai_khoan_id: zId.nullish(), ghi_chu: chu, cho_quy_am: z.boolean().default(false)})`

### `GET /api/nhan-vien/:id/bang-luong`

- Ai dùng được: chu ke_toan

### `GET /api/nhan-vien/luong/ky`

- Ai dùng được: chu ke_toan
- Tham số trên địa chỉ: `thang`

### `GET /api/nhan-vien/luong`

- Ai dùng được: chu ke_toan
- Tham số trên địa chỉ: `thang`

### `POST /api/nhan-vien/:id/chot-luong`

- Ai dùng được: chu ke_toan
- Thân: `z.object({ thang: zThang, thuong: zTien.default(0), phat: zTien.default(0) })`

### `POST /api/nhan-vien/chot-het`

- Ai dùng được: chu ke_toan
- Thân: `z.object({ thang: zThang })`

### `POST /api/nhan-vien/:id/bo-chot`

- Ai dùng được: chu ke_toan
- Thân: `z.object({ thang: zThang })`

### `POST /api/nhan-vien/:id/tra-luong`

- Ai dùng được: chu ke_toan
- Thân: `z.object({ thang: zThang, phuong_thuc: zPt, tai_khoan_id: zId.nullish(), so_tien: zTien.min(1, 'Chưa nhập số tiền').optional(), khoa_lap: zId.optional(), cho_quy_am: z.boolean().default(false)})`

## server/routes/phan-tich.ts

### `GET /api/phan-tich/kinh-doanh`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`

### `GET /api/phan-tich/hang-hoa`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`

### `GET /api/phan-tich/khach-hang`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`

### `GET /api/phan-tich/khach-da-mua`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `nhom`, `ten`, `sap`, `co`, `trang`

## server/routes/phieu-hang.ts

### `POST /api/phieu/hang`

- Ai dùng được: chu quan_ly kho
- Thân: `z.object({ hang: z.array(zId).max(1000).default([]), ma: z.array(z.string().trim().min(1).max(100)).max(1000).default([]), chi_nhanh_den_id: zId.nullish(), ncc_id: zId.nullish()})`

## server/routes/quay.ts

### `POST /api/ban-hang/tra-ma`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ ma: z.array(z.string().trim().min(1).max(100)).max(1000, 'Mỗi lần tối đa 1.000 mã').default([]), hang: z.array(zId).max(1000).default([]), bang_gia_id: zId.nullish()})`

### `GET /api/ban-hang/no-qua-han/:id`

- Ai dùng được: chu quan_ly thu_ngan

## server/routes/so-quy.ts

### `GET /api/tai-khoan-quy`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Tham số trên địa chỉ: `tat_ca`

### `POST /api/tai-khoan-quy`

- Ai dùng được: chu
- Thân: `z.object({ loai: z.enum(['ngan_hang', 'vi']), ten: z.string().trim().min(1, 'Chưa nhập tên tài khoản').max(100), so_tai_khoan: z .string() .trim() .max(30) .regex(/^[0-9A-Za-z]*$/, 'Số tài khoản chỉ gồm chữ và số') .default(''), ngan_hang: z .string() .regex(/^(\\d{6})?$/, 'Mã ngân hàng gồm 6 số') .default(''), chu_tai_khoan: zChu, chi_nhanh_ids: z.array(zId).min(1, 'Chọn ít nhất một chi nhánh').max(200).nullish(), ghi_chu: z.string().trim().max(300).optional(), hoat_dong: z.boolean().default(true)})`

### `PUT /api/tai-khoan-quy/:id`

- Ai dùng được: chu
- Thân: `z.object({ loai: z.enum(['ngan_hang', 'vi']), ten: z.string().trim().min(1, 'Chưa nhập tên tài khoản').max(100), so_tai_khoan: z .string() .trim() .max(30) .regex(/^[0-9A-Za-z]*$/, 'Số tài khoản chỉ gồm chữ và số') .default(''), ngan_hang: z .string() .regex(/^(\\d{6})?$/, 'Mã ngân hàng gồm 6 số') .default(''), chu_tai_khoan: zChu, chi_nhanh_ids: z.array(zId).min(1, 'Chọn ít nhất một chi nhánh').max(200).nullish(), ghi_chu: z.string().trim().max(300).optional(), hoat_dong: z.boolean().default(true)})`

### `DELETE /api/tai-khoan-quy/:id`

- Ai dùng được: chu

### `GET /api/loai-thu-chi`

- Ai dùng được: chu quan_ly ke_toan kho
- Tham số trên địa chỉ: `tat_ca`

### `POST /api/loai-thu-chi`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ chieu: z.enum(['thu', 'chi']), ten: z.string().trim().min(1, 'Chưa nhập tên loại').max(100), hach_toan: z.boolean().default(true), ghi_chu: zChu})`

### `PUT /api/loai-thu-chi/:id`

- Ai dùng được: chu
- Thân: `zLoai.omit({ chieu: true }).extend({ hoat_dong: z.boolean().default(true) })`

### `DELETE /api/loai-thu-chi/:id`

- Ai dùng được: chu

### `GET /api/nhan-vien-thu-chi`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `q`

### `GET /api/nguoi-nop-nhan`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `trang_thai`, `q`, `sap`, `co`, `trang`

### `GET /api/nguoi-nop-nhan/:id`

- Ai dùng được: chu quan_ly ke_toan

### `POST /api/nguoi-nop-nhan`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên').max(200), sdt: z .string() .trim() .max(20) .regex(/^[0-9+ .-]*$/, 'Số điện thoại chỉ gồm số') .default('') .transform((s) => s.replace(/[ .-]/g, '')), dia_chi: zChu, ghi_chu: zChu})`

### `PUT /api/nguoi-nop-nhan/:id`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `zNop.extend({ hoat_dong: z.boolean().default(true) })`

### `GET /api/so-quy`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`, `q`, `sao`, `sap`, `co`, `trang`

### `GET /api/so-quy/:id`

- Ai dùng được: chu quan_ly ke_toan

### `POST /api/so-quy`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `zNguoi.extend({ khoa_lap: zId, chieu: z.enum(['thu', 'chi']), so_tien: zTien.min(1, 'Số tiền phải lớn hơn 0'), phuong_thuc: zPt, tai_khoan_id: zId.nullish(), dien_giai: z.string().trim().min(1, 'Chưa ghi nội dung thu chi').max(300), loai_thu_chi_id: zId.nullish(), ghi_chu: zChu, hach_toan: z.boolean().optional(), cho_quy_am: z.boolean().default(false)})`

### `POST /api/so-quy/chuyen`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ khoa_lap: zId, tu_id: zId, den_id: zId, so_tien: z.number().int().min(1, 'Số tiền phải lớn hơn 0').max(1e12), ghi_chu: zChu, nguoi_lam_id: zId.nullish(), cho_quy_am: z.boolean().default(false)})`

### `POST /api/so-quy/:id/huy`

- Ai dùng được: chu

## server/routes/thiet-lap.ts

### `PUT /api/thiet-lap`

- Ai dùng được: chu
- Thân: `z .object({ ten_cua_hang: chu.min(1, 'Chưa nhập tên cửa hàng'), dia_chi: chu, sdt: chu, loi_cam_on: chu, kho_in: z.enum(['K80', 'A5']), in_tu_dong: z.boolean(), cho_ban_am: z.boolean(), bat_ca: z.boolean(), diem_muc: zTien, diem_gia: zTien, xac_nhan_ban: z.boolean(), han_tra_ngay: z.number().int().min(0).max(3650), nhac_han_ngay: z.number().int().min(0).max(3650), in_qr: z.boolean(), kenh_ban: z .array(z.string().trim().min(1, 'Tên kênh bán đang trống').max(40)) .min(1, 'Cần ít nhất một kênh bán') .max(30) .refine((x) => new Set(x.map((k) => k.toLowerCase())).size === x.length, 'Tên kênh bán bị trùng'), khach_bat_buoc: z.array(z.enum(O_BAT_BUOC)).max(O_BAT_BUOC.length), no_canh_bao_ngay: z.number().int().min(0).max(3650), dat_het_ton: z.boolean(), dung_dat_hang: z.boolean(), dung_giao_hang: z.boolean(), dung_khuyen_mai: z.boolean(), dung_lo: z.boolean(), dung_serial: z.boolean(), dung_san_xuat: z.boolean(), dung_bao_hanh: z.boolean(), dung_nhan_vien: z.boolean(), dung_thue: z.boolean(), muon_tu: z.number().int().min(0).max(240), som_tu: z.number().int().min(0).max(240), them_tu: z.number().int().min(0).max(240), gio_chuan: z.number().min(1).max(24), cong_chuan: z.number().min(0).max(31), ngay_le: z.array(z.object({ ngay: z.iso.date(), ten: chu.min(1, 'Chưa nhập tên ngày lễ'), he_so: z.number().min(1).max(5) })).max(100)}) .partial() .strict()`

### `GET /api/chi-nhanh`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `POST /api/chi-nhanh`

- Ai dùng được: chu
- Thân: `z.object({ ten: chu.min(1, 'Chưa nhập tên chi nhánh'), dia_chi: chu.default(''), sdt: chu.default(''), hoat_dong: z.boolean().default(true)})`

### `PUT /api/chi-nhanh/:id`

- Ai dùng được: chu
- Thân: `z.object({ ten: chu.min(1, 'Chưa nhập tên chi nhánh'), dia_chi: chu.default(''), sdt: chu.default(''), hoat_dong: z.boolean().default(true)})`

### `DELETE /api/chi-nhanh/:id`

- Ai dùng được: chu

### `PUT /api/chi-nhanh/:id/khoa-so`

- Ai dùng được: chu
- Thân: `z.object({ den_ngay: z.iso.date().nullable() })`

### `GET /api/nhat-ky`

- Ai dùng được: chu
- Tham số trên địa chỉ: `tat_ca`, `viec`, `tu`, `den`, `q`, `nguoi`, `phieu`, `co`, `trang`

### `GET /api/mau-in`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `POST /api/mau-in`

- Ai dùng được: chu
- Thân: `z.object({ loai: z.enum(LOAI_MAU), ten: chu.min(1, 'Chưa nhập tên mẫu'), mac_dinh: z.boolean(), cau_hinh: zMauIn })`

### `PUT /api/mau-in/:id`

- Ai dùng được: chu
- Thân: `z.object({ loai: z.enum(LOAI_MAU), ten: chu.min(1, 'Chưa nhập tên mẫu'), mac_dinh: z.boolean(), cau_hinh: zMauIn })`

### `DELETE /api/mau-in/:id`

- Ai dùng được: chu

## server/routes/thue.ts

### `GET /api/thue/bang-ke`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`

### `GET /api/thue/mua-vao`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`

### `GET /api/thue/dieu-chinh`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `chua`

### `PUT /api/thue/hoa-don/:id`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ ky_hieu: z .string() .trim() .toUpperCase() .regex(/^[0-9A-Z/]{6,12}$/, 'Ký hiệu hóa đơn gồm 6 đến 12 chữ và số, ví dụ 1C26TAA'), so: z .string() .trim() .regex(/^\\d{1,8}$/, 'Số hóa đơn gồm 1 đến 8 chữ số'), ngay: z.iso.date(), sau_huy: z.boolean().default(false)})`

## server/routes/tien-ve.ts

### `POST /api/tien-ve/nhan`

- Ai dùng được: không cần đăng nhập
- Thân: `z.object({ tin: z.object({ nguoi_gui: z.string().max(100), noi_dung: z.string().max(1500), luc: z.iso.datetime().optional() }).optional(), loi: z.enum(['thieu_quyen', 'loi']).optional()})`

### `GET /api/tien-ve/dem`

- Ai dùng được: chu quan_ly ke_toan

### `GET /api/tien-ve`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tt`, `tu`, `den`, `q`, `co`, `trang`

### `GET /api/tien-ve/canh-bao`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tt`, `tu`, `den`, `q`, `co`, `trang`

### `POST /api/tien-ve/canh-bao/:id/da-xem`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ ly_do: z.string().trim().min(3, 'Hãy ghi lý do').max(200) })`

### `DELETE /api/tien-ve/canh-bao/:id/da-xem`

- Ai dùng được: chu quan_ly ke_toan

### `POST /api/tien-ve/dan`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ tin: z.string().trim().min(5, 'Chưa dán tin nhắn').max(1500, 'Tin quá dài. Mỗi lần dán một tin'), van_ghi: z.boolean().optional()})`

### `GET /api/tien-ve/:id/goi-y`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `q`

### `POST /api/tien-ve/:id/khop`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ phieu: z.array(zId).min(1, 'Chưa chọn phiếu thu').max(20) })`

### `POST /api/tien-ve/:id/go`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ ly_do: z.string().trim().min(3, 'Hãy ghi lý do').max(200) })`

### `POST /api/tien-ve/:id/bo-qua`

- Ai dùng được: chu quan_ly ke_toan
- Thân: `z.object({ ly_do: z.string().trim().min(3, 'Hãy ghi lý do').max(200) })`

### `POST /api/tien-ve/:id/mo-lai`

- Ai dùng được: chu quan_ly ke_toan

### `POST /api/tien-ve/:id/xoa-noi-dung`

- Ai dùng được: chu

### `GET /api/tien-ve/cau-hinh`

- Ai dùng được: chu

### `PUT /api/tien-ve/cau-hinh`

- Ai dùng được: chu
- Thân: `z.object({ kenh: z.enum(['tat', 'tay', 'sms']), nguoi_gui: z.array(z.string().trim().min(2, 'Tên người gửi quá ngắn').max(40)).max(10), khong_theo_doi: z.array(zId).max(50), cho_phut: z.number().int().min(1, 'Thời gian chờ từ 1 phút').max(1440, 'Thời gian chờ tối đa 1440 phút')})`

### `POST /api/tien-ve/cau-hinh/khoa`

- Ai dùng được: chu

## server/routes/van-hanh.ts

### `GET /api/phien-ban`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho

### `GET /api/an-ninh`

- Ai dùng được: chu
- Tham số trên địa chỉ: `nguoi`, `co`, `trang`

### `POST /api/an-ninh/da-xem`

- Ai dùng được: chu

### `POST /api/loi-man`

- Ai dùng được: chu quan_ly thu_ngan ke_toan kho
- Thân: `z.object({ man: z.string().max(200), loi: z.string().max(500), vet: z.string().max(1500) })`

### `GET /api/nhat-ky/kiem`

- Ai dùng được: chu

### `GET /api/do-luong`

- Ai dùng được: chu

### `GET /api/doi-soat`

- Ai dùng được: chu quan_ly ke_toan
- Tham số trên địa chỉ: `tu`, `den`

### `POST /api/doi-tac/:id/xoa-du-lieu`

- Ai dùng được: chu

### `GET /api/ban-luu/hang`

- Ai dùng được: chu quan_ly thu_ngan
- Tham số trên địa chỉ: `bang_gia`

### `GET /api/ban-luu/gia`

- Ai dùng được: chu quan_ly thu_ngan

### `GET /api/ban-luu/khach`

- Ai dùng được: chu quan_ly thu_ngan

## server/routes/voucher.ts

### `GET /api/voucher`

- Ai dùng được: chu quan_ly

### `GET /api/voucher/dot`

- Ai dùng được: chu quan_ly

### `GET /api/voucher/tra`

- Ai dùng được: chu quan_ly thu_ngan
- Tham số trên địa chỉ: `ma`, `khach`

### `POST /api/voucher`

- Ai dùng được: chu quan_ly
- Thân: `z .object({ dot: z.string().trim().max(100).default(''), so_luong: z.number().int().min(1).max(500), dau: zDau, giam: zTien.min(1, 'Chưa nhập số tiền giảm'), don_tu: zTien.default(0), den_ngay: z.iso.date(), kieu: z.enum(['tien', 'phan_tram']).default('tien'), giam_toi_da: zTien.default(0), so_lan: z.number().int().min(0).max(1_000_000).default(1), ma: z .string() .trim() .toUpperCase() .regex(/^[A-Z0-9]{0,30}$/, 'Mã chỉ gồm chữ không dấu và số') .default('')}) .refine((v) => v.kieu === 'tien' \|\| v.giam <= 100, 'Giảm nhiều nhất 100%') .refine((v) => !v.ma \|\| v.so_luong === 1, 'Tự đặt mã thì chỉ tạo một mã')`

### `POST /api/voucher/dot`

- Ai dùng được: chu quan_ly
- Thân: `zDotMoi`

### `PUT /api/voucher/dot/:id`

- Ai dùng được: chu quan_ly
- Thân: `zDotSua`

### `POST /api/voucher/dot/:id/them-ma`

- Ai dùng được: chu quan_ly
- Thân: `zThemMa`

### `POST /api/voucher/phat-hanh`

- Ai dùng được: chu quan_ly
- Thân: `zPhatHanh`

### `POST /api/voucher/:id/huy`

- Ai dùng được: chu quan_ly

## server/routes/zalo.ts

### `GET /api/zalo`

- Ai dùng được: chu

### `GET /api/zalo/tin`

- Ai dùng được: chu
- Tham số trên địa chỉ: `khach`, `co`, `trang`

### `PUT /api/zalo/ket-noi`

- Ai dùng được: chu
- Thân: `z.object({ ma_ung_dung: z .string() .trim() .regex(/^\\d{5,30}$/, 'ID ứng dụng chỉ gồm số'), khoa_ung_dung: zMa('Khóa bí mật'), ma_lam_moi: zMa('Refresh Token')})`

### `DELETE /api/zalo/ket-noi`

- Ai dùng được: chu

### `PUT /api/zalo/mau-tin`

- Ai dùng được: chu
- Thân: `z.object({ mau_tin: z .string() .trim() .regex(/^\\d{1,30}$/, 'Mã mẫu tin chỉ gồm số')})`

### `PUT /api/zalo/bat`

- Ai dùng được: chu
- Thân: `z.object({ bat: z.boolean(), moi_ngay: z.number().int().min(1, 'Mỗi ngày ít nhất 1 tin').max(5000, 'Mỗi ngày nhiều nhất 5.000 tin') })`

### `POST /api/zalo/gui-thu`

- Ai dùng được: chu
- Thân: `z.object({ sdt: z.string().trim().max(20) })`

### `GET /api/zalo/khach/:id`

- Ai dùng được: chu quan_ly thu_ngan

### `PUT /api/zalo/khach/:id/dong-y`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ dong_y: z.boolean() })`

### `POST /api/zalo/khach/:id/duong-dan`

- Ai dùng được: chu quan_ly thu_ngan
- Thân: `z.object({ doi: z.boolean().default(false) })`

## server/app.ts

### `GET /api/song`

- Ai dùng được: không cần đăng nhập

### `GET /api/san-sang`

- Ai dùng được: không cần đăng nhập

## Kiểu dùng chung

| Tên | Ở tệp | Nội dung |
|---|---|---|
| `zBan` | server/chung-tu.ts | `z.object({ khoa_lap: zId, khach_id: zId.nullish(), nguoi_ban_id: zId.nullish(), bang_gia_id: zId.nullish(), dong: nhieuDong(zDongBan), kenh: z.string().trim().max(40).default(''), diem_dung: z.number().int().min(0).max(1e9).default(0), giao: zGiao.nullish(), giam_gia: zTien.default(0), thu_khac: zTien.default(0), thanh_toan: z.array(zTra).max(10).default([]), ghi_chu: zChu, khoan_phu: zKhoanPhu, thay_cho_id: zId.nullish(), don_dat_id: zId.nullish(), voucher: z.string().trim().max(60).nullish(), voucher_them: z.array(z.string().trim().max(60)).max(10).default([]), mat_mang_luc: z.iso .datetime({ offset: true }) .transform((s) => (Date.parse(s) > Date.now() ? new Date().toISOString() : s)) .nullish()})` |
| `zDat` | server/chung-tu.ts | `z.object({ khoa_lap: zId, id: zId.nullish(), hoan_thanh: z.boolean().default(true), doi_tac_id: zId.nullish(), nguoi_ban_id: zId.nullish(), bang_gia_id: zId.nullish(), nguoi_lam_id: zId.nullish(), kenh: z.string().trim().max(40).default(''), giao_dat: zGiaoDat.nullish(), dong: nhieuDong(zDong.extend({ thue: zThue })), giam_gia: zTien.default(0), coc: zTien.default(0), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), hen_ngay: z.iso.date().nullish(), ghi_chu: zChu, cho_don_id: zId.nullish()})` |
| `zDoiHang` | server/chung-tu.ts | `z.object({ tra: zTraHang.omit({ phuong_thuc: true, tai_khoan_id: true }), ban: zBan.omit({ thanh_toan: true, thay_cho_id: true, don_dat_id: true, mat_mang_luc: true, khach_id: true }), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), ghi_no: zTien.default(0), chenh: z.number().int()})` |
| `zGiaoDat` | server/chung-tu.ts | `zGoiHang.partial().extend({ doi_tac_id: zId.nullish(), phi: zTien.optional(), ma_van_don: z.string().trim().max(60).optional(), nguoi_nhan: z.string().trim().max(200).default(''), sdt: z.string().trim().max(20).default(''), dia_chi: z.string().trim().max(500).default(''), khu_vuc: z.string().trim().max(100).default(''), phuong_xa: z.string().trim().max(100).default('')})` |
| `zNhap` | server/chung-tu.ts | `z.object({ khoa_lap: zId, id: zId.nullish(), hoan_thanh: z.boolean(), ncc_id: zId.nullish(), nguoi_lam_id: zId.nullish(), dong: nhieuDong(zDong.extend({ lo: zLoNhap, thue: zThue })), khoan_phu: zKhoanPhu, giam_gia: zTien.default(0), chi_phi: zTien.default(0), chi_phi_khac: zTien.default(0), da_tra: zTien.default(0), cho_quy_am: z.boolean().default(false), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), so_ngoai: zChu, ghi_chu: zChu, don_dat_id: zId.nullish()})` |
| `zThue` | server/chung-tu.ts | `z.enum(THUE).default('')` |
| `zTraHang` | server/chung-tu.ts | `z.object({ khoa_lap: zId, hoa_don_id: zId.nullish(), khach_id: zId.nullish(), nguoi_lam_id: zId.nullish(), phi_tra: zTien.default(0), thu_khac_hoan: zTien.default(0), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), ghi_chu: zChu, dong: nhieuDong( z.object({ dong_goc_id: zId.nullish(), don_vi_id: zId.nullish(), so_luong: zSl, don_gia: zTien.default(0), lo: zLoXuat, lo_moi: zLoNhap }))})` |
| `zTraNhap` | server/chung-tu.ts | `z.object({ khoa_lap: zId, phieu_nhap_id: zId, nguoi_lam_id: zId.nullish(), dong: nhieuDong(z.object({ dong_goc_id: zId, so_luong: zSl, lo: zLoXuat })), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), ghi_chu: zChu})` |
| `zDichVu` | server/dich-vu.ts | `z.object({ khoa_lap: zId, loai_thu_chi_id: z.uuid('Chưa chọn loại chi'), doi_tuong: z.enum(['ncc', 'khac']).default('ncc'), nguoi_id: zId.nullish(), nguoi: zChu, tong: zTien.min(1, 'Số tiền cần thanh toán phải lớn hơn 0'), da_tra: zTien, phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat'), tai_khoan_id: zId.nullish(), so_ngoai: zChu, ghi_chu: z.string().trim().max(500).default(''), nguoi_lam_id: zId.nullish(), cho_quy_am: z.boolean().default(false)})` |
| `zId` | server/dich-vu.ts | `z.uuid()` |
| `zCccd` | server/ho-so.ts | `chu(20) .transform((s) => s.replace(/[ .]/g, '')) .pipe(z.string().regex(/^(\\d{9}\|\\d{12})?$/, 'Số căn cước gồm 12 số, chứng minh thư cũ gồm 9 số'))` |
| `zHoSo` | server/ho-so.ts | `z.object({ loai: zLoai, ma: chu(40).default(''), ten: chu(200).min(1, 'Chưa nhập tên'), sdt: zSdt.default(''), dia_chi: o300, email: o300, ma_so_thue: o300, nhom: o300, ghi_chu: o300, no_toi_da: zTien.default(0), sdt2: zSdt.optional(), ngay_sinh: zNgaySinh.optional(), gioi_tinh: z.enum(['', 'nam', 'nu']).optional(), facebook: chu(300).optional(), khu_vuc: chu(100).optional(), phuong_xa: chu(100).optional(), loai_khach: z.enum(['ca_nhan', 'cong_ty']).optional(), ten_cong_ty: chu(300).optional(), cccd: zCccd.optional(), anh: zAnh.optional(), phu_trach_id: z.uuid().nullable().optional(), nhom_phu: z.array(chu(100).min(1, 'Tên nhóm đang trống')).max(20, 'Một khách thuộc tối đa 20 nhóm').optional(), xuat_hd: zXuatHd.optional(), dia_chi_khac: z.array(zNoiNhan).max(20, 'Mỗi khách ghi tối đa 20 nơi nhận hàng').optional()})` |
| `zLoai` | server/ho-so.ts | `z.enum(['khach', 'ncc', 'giao_hang'])` |
| `zNgaySinh` | server/ho-so.ts | `z.iso .date('Ngày sinh không đúng') .refine((s) => s >= '1900-01-01' && s <= homNayVN(), 'Ngày sinh phải từ năm 1900 đến hôm nay') .nullable()` |
| `zNoiNhan` | server/ho-so.ts | `z.strictObject({ ten: chu(200).default(''), sdt: zSdt.default(''), dia_chi: chu(300).min(1, 'Nơi nhận hàng chưa có địa chỉ'), khu_vuc: chu(100).default(''), phuong_xa: chu(100).default('')})` |
| `zSdt` | server/ho-so.ts | `chu(20) .regex(/^[0-9+ .-]*$/, 'Số điện thoại chỉ gồm số') .transform((s) => s.replace(/[ .-]/g, ''))` |
| `zXuatHd` | server/ho-so.ts | `z .strictObject({ ten_nguoi_mua: chu(200), ten_cong_ty: chu(300), ma_so_thue: chu(20).regex(/^[0-9-]*$/, 'Mã số thuế chỉ gồm số và dấu gạch'), dia_chi: chu(300), khu_vuc: chu(100), phuong_xa: chu(100), cccd: zCccd, ho_chieu: chu(20).regex(/^[0-9A-Za-z]*$/, 'Số hộ chiếu chỉ gồm chữ và số'), email: chu(200).regex(/^([^\\s@]+@[^\\s@]+)?$/, 'Email nhận hóa đơn chưa đúng'), sdt: zSdt, ngan_hang: chu(100), so_tai_khoan: chu(30).regex(/^[0-9A-Za-z]*$/, 'Số tài khoản chỉ gồm chữ và số')}) .partial() .transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as XuatHd)` |
| `zDieuKien` | server/loc-ho-so.ts | `z.strictObject({ nhom: z.string().trim().max(300).optional(), no_tu: tien, no_den: tien, ngay_no_tu: soNgay, ngay_no_den: soNgay, mua_tu: tien, mua_den: tien, mua_tu_ngay: ngay, mua_den_ngay: ngay, tao_tu: ngay, tao_den: ngay, gd_tu: ngay, gd_den: ngay, nguoi_tao: z.uuid().optional(), phu_trach: z.uuid().optional(), loai_khach: z.enum(['ca_nhan', 'cong_ty']).optional(), gioi_tinh: z.enum(['nam', 'nu', 'chua']).optional(), sinh_nhat: z.enum(['hom_nay', 'bay_ngay', 'thang', 'thang_sau']).optional(), khu_vuc: z.string().trim().max(100).optional(), mua_trong_ngay: nNgay, vang_ngay: nNgay, moi_trong_ngay: nNgay, zalo: z.enum(['co', 'khong']).optional()}) satisfies z.ZodType<DieuKienKhach>` |
| `zChu` | server/phieu-chung.ts | `z.string().trim().max(500).default('')` |
| `zDong` | server/phieu-chung.ts | `z.object({ dong_dat_id: zId.nullish(), don_vi_id: zId, so_luong: zSl, don_gia: zTien.default(0), giam_gia: zTien.default(0), ghi_chu: zChu})` |
| `zDongBan` | server/phieu-chung.ts | `zDong.extend({ lo: zLoXuat, bao_hanh: z.number().int().min(0).max(240).nullish(), qua_km_id: zId.nullish() })` |
| `zId` | server/phieu-chung.ts | `z.uuid()` |
| `zKhoanPhu` | server/phieu-chung.ts | `z .array( z.object({ ten: z.string().trim().min(1, 'Khoản thu, chi phí chưa có tên').max(100), so_tien: zTien, loai: z.enum(['thu_khac', 'chi_phi_ncc', 'chi_phi_khac'])})) .max(20) .default([])` |
| `zLoNhap` | server/phieu-chung.ts | `z .array(z.object({ so_lo: z.string().trim().min(1, 'Số lô đang trống').max(60), han_dung: z.iso.date().nullish(), so_luong: zSl })) .max(1000) .nullish()` |
| `zLoXuat` | server/phieu-chung.ts | `z .array(z.object({ id: zId, so_luong: zSl })) .max(1000) .nullish()` |
| `zSl` | server/phieu-chung.ts | `z.coerce.number().positive().max(1_000_000).refine(le3, 'tối đa 3 số lẻ')` |
| `zTien` | server/phieu-chung.ts | `z.number().int().min(0).max(TIEN_MAX)` |
| `zTra` | server/phieu-chung.ts | `z.object({ phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']), tai_khoan_id: zId.nullish(), so_tien: zTien })` |
| `zChuyen` | server/phieu-kho.ts | `zPhieuKho.extend({ chi_nhanh_den_id: zId, dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true }).extend({ lo: zLoXuat }))})` |
| `zKiem` | server/phieu-kho.ts | `zPhieuKho.extend({ dong: nhieuDong( z.object({ don_vi_id: zId, so_luong: z.coerce.number().min(0).max(1_000_000), ton_luc_dem: z.coerce.number<number>(), ton_xac_nhan: z.number().nullish(), ghi_chu: zChu, lo: zLoNhap}))})` |
| `zNhanHang` | server/phieu-kho.ts | `z.object({ dong: z .array(z.object({ id: zId, sl_nhan: z.number().min(0).max(1_000_000).refine(le3, 'tối đa 3 số lẻ'), lo: zLoXuat })) .max(1000) .default([])})` |
| `zPhieuKho` | server/phieu-kho.ts | `z.object({ khoa_lap: zId, id: zId.nullish(), hoan_thanh: z.boolean(), ghi_chu: zChu, nguoi_lam_id: zId.nullish() })` |
| `zSanXuat` | server/phieu-kho.ts | `zPhieuKho.extend({ dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true }).extend({ lo: zLoNhap })) })` |
| `zXuat` | server/phieu-kho.ts | `zPhieuKho.extend({ loai_xuat: z.enum(['', 'noi_bo']).default(''), nguoi_nhan: z.string().trim().max(200).default(''), sua_chua_id: zId.nullish(), ly_do: z.string().trim().min(1, 'Phải ghi lý do xuất').max(500), dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true }).extend({ lo: zLoXuat }))})` |
| `zCongThuc` | server/routes/bang-gia.ts | `z.object({ thu: z.boolean(), goc: z.enum(['chung', 'bang', 'von', 'nhap_cuoi']), kieu: z.enum(['phan_tram', 'tien']), muc: z.number().min(-1e9).max(1e9), tron: z.union([z.literal(1), z.literal(100), z.literal(500), z.literal(1000)]).default(1), loc: zLocGia}).refine((b) => (b.kieu === 'tien' ? Number.isInteger(b.muc) : b.muc >= -100 && b.muc <= 1000 && Math.abs(b.muc * 100 - Math.round(b.muc * 100)) < 1e-6), 'Mức đổi không hợp lệ: phần trăm từ -100 đến 1.000, tối đa 2 số lẻ; số tiền là số nguyên')` |
| `zLocGia` | server/routes/bang-gia.ts | `z.object({ q: z.string().max(200).default(''), nhom: zId.or(z.literal('')).default(''), ton: z.enum(['', 'con', 'het', 'duoi_min', 'vuot_max']).default(''), so_gia: zId.or(z.enum(['', 'chung'])).default(''), so_phep: z.enum(['', 'nho', 'nho_bang', 'bang', 'lon_bang', 'lon']).default(''), so_voi: z.enum(['von', 'nhap_cuoi']).default('von')})` |
| `zLocNo` | server/routes/bao-cao-nguon.ts | `z .object({ loai: z.enum(['chiet_khau', 'phi_giao', 'sua_chua']), doi_tuong: z.enum(['khach', 'ncc', 'giao_hang']), phia: z.enum(['tang', 'giam'])}) .partial()` |
| `zLocQuy` | server/routes/bao-cao.ts | `z.object({ loai: zLoaiQuy, bo_loai: zLoaiQuy, phia: z.enum(['thu', 'chi']), hach_toan: z.literal('1') }).partial()` |
| `zDoi` | server/routes/bao-hanh.ts | `z.object({ trang_thai: z.enum(['tiep_nhan', 'dang_sua', 'xong', 'da_tra', 'huy']), phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat'), tai_khoan_id: zId.nullish(), khach_tra: zTien.optional(), phi: zTien.optional()})` |
| `zSc` | server/routes/bao-hanh.ts | `z.object({ doi_tac_id: zId.nullish(), dong_id: zId.nullish(), ten_hang: z.string().trim().min(1, 'Chưa nhập tên máy, tên hàng').max(300), serial: chu, tinh_trang: z.string().trim().min(1, 'Chưa ghi tình trạng hỏng').max(1000), ket_qua: chu, trong_bao_hanh: z.boolean().default(false), ky_thuat_id: zId.nullish(), hen_tra: z.iso.date().nullish(), phi: zTien.default(0)})` |
| `zCo` | server/routes/chung-tu.ts | `z.enum(['co', 'khong'])` |
| `zId` | server/routes/chung.ts | `z.uuid()` |
| `zNgay` | server/routes/chung.ts | `z.iso.date()` |
| `zVuaDoi` | server/routes/chung.ts | `z.array(z.string().max(40)).max(60).optional()` |
| `zMayCho` | server/routes/dang-nhap.ts | `z.object({ nguoi_dung_id: zId, ma: z.string().trim().max(10), duy_tri: z.boolean().default(false) })` |
| `zVao` | server/routes/dang-nhap.ts | `z.object({ ten_dang_nhap: z.string().trim().toLowerCase().min(1, 'Chưa nhập tên đăng nhập').max(60), mat_khau: z.string().min(1, 'Chưa nhập mật khẩu').max(200), duy_tri: z.boolean().default(false), ma2: z.string().trim().max(20).nullish()})` |
| `zNhomDk` | server/routes/danh-ba.ts | `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), dieu_kien: zDieuKien, ghi_chu: chu })` |
| `zNhomNcc` | server/routes/danh-ba.ts | `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), ghi_chu: chu })` |
| `zNhom` | server/routes/danh-muc-hang.ts | `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), cha_id: zId.nullish()})` |
| `zLoc` | server/routes/dich-vu.ts | `z.object({ trang_thai: z.enum(['hoan_thanh', 'huy']).optional(), loai_chi: zId.optional(), doi_tuong: z.enum(['ncc', 'khac']).optional(), nguoi_id: zId.optional(), con_no: z.enum(['1', '0']).optional()})` |
| `zNhom` | server/routes/doi-tac.ts | `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100), giam: z.coerce.number().min(0).max(100).default(0), bang_gia_id: zId.nullish(), mua_tu: zTien.default(0), ghi_chu: chu})` |
| `zPt` | server/routes/doi-tac.ts | `z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat')` |
| `zLuc` | server/routes/giao-hang.ts | `z.iso.datetime({ offset: true, message: 'Thời gian giao không đúng' })` |
| `zSua` | server/routes/giao-hang.ts | `zGiao.omit({ thu_ho: true }).extend({ thu_ho: z.number().int().min(0).max(1e12), ...zGoiHang.partial().shape })` |
| `zTt` | server/routes/giao-hang.ts | `z.enum(['cho_giao', 'dang_giao', 'da_giao', 'dang_hoan', 'da_hoan'])` |
| `zGiaBang` | server/routes/hang-hoa.ts | `z .array(z.object({ bang_gia_id: zId, gia: zTien.nullable() })) .max(200) .nullish()` |
| `zHang` | server/routes/hang-hoa.ts | `z.object({ ma: z.string().trim().max(40).default(''), ten: z.string().trim().min(1, 'Chưa nhập tên hàng').max(300), loai: z.enum(['hang', 'dich_vu', 'combo']).default('hang'), nhom_id: zId.nullish(), thuong_hieu: chu, vi_tri: chu, mo_ta: z.string().trim().max(3000).default(''), ton_min: soLuong, ton_max: soLuong, don_vi: z.string().trim().min(1, 'Chưa nhập đơn vị').max(40), gia_ban: zTien, ma_vach: maVach, don_vi_phu: z .array( z.object({ id: zId.nullish(), ten: z.string().trim().min(1, 'Chưa nhập tên đơn vị phụ').max(40), quy_doi: z.coerce.number().gt(1, 'Quy đổi phải lớn hơn 1').max(100_000).refine(le3, 'Quy đổi chỉ được tối đa 3 số lẻ'), gia_ban: zTien, ma_vach: maVach, ban_truc_tiep: z.boolean().default(true), gia_bang: zGiaBang})) .max(10) .default([]), ton_dau: soLuong, gia_von_dau: zTien.default(0), theo_doi: z.enum(['khong', 'lo', 'serial']).default('khong'), san_xuat: z.boolean().default(false), bao_hanh: z.number().int().min(0).max(240).default(0), bao_tri: z.number().int().min(0).max(240).default(0), thue: z.enum(THUE).default(''), anh: zAnh.default(''), anh_phu: z.array(zAnh.min(1, 'Ảnh đang trống')).max(4, 'Mỗi hàng tối đa 5 ảnh').default([]), trong_luong: z.coerce.number().min(0).max(100_000_000).refine(le3, 'Trọng lượng chỉ được tối đa 3 số lẻ').default(0), ban_truc_tiep: z.boolean().default(true), goc_truc_tiep: z.boolean().default(true), tich_diem: z.boolean().default(true), mau_ghi_chu: z.string().trim().max(500, 'Mẫu ghi chú tối đa 500 chữ').default(''), thuoc_tinh: zThuocTinh.default([]), chi_nhanh_ids: z.array(zId).min(1, 'Chọn ít nhất một chi nhánh được bán').max(500).nullish(), gia_bang: zGiaBang, cung_loai: zId.nullish(), thanh_phan: z .array( z.object({ hang_hoa_id: zId, so_luong: z.coerce .number() .positive('Số lượng thành phần phải lớn hơn 0') .max(1_000_000) .refine(le3, 'Số lượng thành phần chỉ được tối đa 3 số lẻ')})) .max(100) .default([])})` |
| `zNhieu` | server/routes/hang-hoa.ts | `z.object({ hang: z.array(zId).min(1, 'Chưa chọn hàng nào').max(1000, 'Mỗi lần làm tối đa 1.000 hàng'), viec: z.enum(['nhom', 'ngung', 'mo', 'bat_truc_tiep', 'tat_truc_tiep', 'bat_diem', 'tat_diem', 'xoa']), nhom_id: zId.nullish()})` |
| `zO` | server/routes/hang-hoa.ts | `z.object({ ma: chuO(40), ten: chuO(300).pipe(z.string().min(1, 'đang trống')), nhom: chuO(100), don_vi: chuO(40), gia_ban: so(1e11), gia_von: so(1e11, null), ton: so(1e6, 3), ma_vach: chuO(60).pipe(z.string().regex(/^[\\x21-\\x7e]*$/, 'chỉ gồm chữ không dấu và số')), thuong_hieu: chuO(300), vi_tri: chuO(300), loai: chuO(40), ton_min: so(1e6, 3), ton_max: so(1e6, 3), trong_luong: so(1e8, 3), thuoc_tinh: oThuocTinh, ban_truc_tiep: coKhong, tich_diem: coKhong, chi_nhanh: chuO(3000), mau_ghi_chu: chuO(500), mo_ta: chuO(3000)})` |
| `zThuocTinh` | server/routes/hang-hoa.ts | `z .array( z.object({ ten: z .string() .trim() .min(1, 'Chưa nhập tên thuộc tính') .max(50, 'Tên thuộc tính tối đa 50 chữ') .regex(/^[^:;]*$/, 'Tên thuộc tính không dùng dấu hai chấm, chấm phẩy'), gia_tri: z .string() .trim() .min(1, 'Chưa nhập giá trị của thuộc tính') .max(200, 'Giá trị thuộc tính tối đa 200 chữ') .regex(/^[^;]*$/, 'Giá trị thuộc tính không dùng dấu chấm phẩy')})) .max(10, 'Mỗi hàng tối đa 10 thuộc tính') .refine((ds) => new Set(ds.map((d) => d.ten.toLowerCase())).size === ds.length, 'Một thuộc tính bị nhập hai lần')` |
| `zKhoan` | server/routes/khoan-phu.ts | `z .object({ loai: zLoai, ma: z.string().trim().max(30).default(''), ten: z.string().trim().min(1, 'Chưa nhập tên khoản').max(100), kieu: z.enum(['tien', 'phan_tram']).default('tien'), muc: z.number().min(0).max(1_000_000_000_000).multipleOf(0.01, 'Mức chỉ được tối đa 2 số lẻ').default(0), tu_dong: z.boolean().default(false), hoat_dong: z.boolean().default(true)}) .refine((k) => k.kieu !== 'phan_tram' \|\| k.muc <= 100, 'Phần trăm không được quá 100') .refine((k) => k.kieu !== 'tien' \|\| Number.isInteger(k.muc), 'Số tiền phải là số nguyên')` |
| `zLoai` | server/routes/khoan-phu.ts | `z.enum(['thu_khac', 'chi_phi_ncc', 'chi_phi_khac'])` |
| `zBac` | server/routes/khuyen-mai.ts | `z.object({ tien_tu: zTien.default(0), sl_tu: z.coerce.number().min(0).max(1_000_000).default(0), kieu: z.enum(['phan_tram', 'tien']).default('phan_tram'), muc: zMuc.default(0), qua: z.array(zId).max(50, 'Mỗi mức chọn nhiều nhất 50 món').default([]), so_luong: z.coerce.number().positive('Số lượng phải lớn hơn 0').max(10_000).refine(le3, 'Số lượng tối đa 3 số lẻ').default(1), lap: z.boolean().default(false), dot_id: zId.nullish()})` |
| `zGio` | server/routes/khuyen-mai.ts | `z .string() .regex(/^([01]\\d\|2[0-3]):[0-5]\\d$/, 'Giờ phải ghi như 08:30') .nullish()` |
| `zKm` | server/routes/khuyen-mai.ts | `z .object({ ma: z .string() .trim() .toUpperCase() .regex(/^[A-Z0-9_.-]{0,30}$/, 'Mã chỉ gồm chữ không dấu, số và dấu gạch') .default(''), ten: z.string().trim().min(1, 'Chưa nhập tên chương trình').max(200), pham_vi: z.enum(['hoa_don', 'nhom', 'hang']), nhom_id: zId.nullish(), hang_hoa_id: zId.nullish(), tien_tu: zTien.default(0), sl_tu: z.coerce.number().min(0).max(1_000_000).default(0), kieu: z.enum(['phan_tram', 'tien']).default('phan_tram'), muc: zMuc.default(0), tu_ngay: z.iso.date(), den_ngay: z.iso.date(), chi_nhanh_id: zId.nullish(), hoat_dong: z.boolean().default(true), hinh_thuc: z.enum(['giam', 'tang_hang', 'giam_hang', 'tang_voucher']).default('giam'), bac: z.array(zBac).max(10, 'Nhiều nhất 10 mức').default([]), kem_tien_tu: zTien.default(0), thang: zSo(1, 12), ngay: zSo(1, 31), thu: zSo(0, 6), gio_tu: zGio, gio_den: zGio, sinh_nhat: z.enum(['', 'ngay', 'tuan', 'thang']).default(''), so_lan_khach: z.number().int().min(0).max(1000).default(0), nhom_khach: z.array(z.string().trim().min(1).max(100)).max(100).default([]), nguoi_ban_ids: z.array(zId).max(200).default([]), ghi_chu: z.string().trim().max(500).default('')}) .refine((b) => b.den_ngay >= b.tu_ngay, 'Ngày kết thúc phải sau ngày bắt đầu') .refine((b) => b.kieu !== 'phan_tram' \|\| b.muc <= 100, 'Giảm nhiều nhất 100%') .refine((b) => b.pham_vi !== 'nhom' \|\| b.nhom_id, 'Chưa chọn nhóm hàng') .refine((b) => b.pham_vi !== 'hang' \|\| b.hang_hoa_id, 'Chưa chọn hàng') .refine((b) => !!b.gio_tu === !!b.gio_den, 'Khung giờ phải có cả giờ bắt đầu và giờ kết thúc') .refine((b) => b.hinh_thuc === 'giam' \|\| b.bac.length, 'Chưa nhập điều kiện và phần được hưởng') .refine((b) => b.hinh_thuc !== 'giam' \|\| b.bac.length \|\| b.muc > 0, 'Mức giảm phải lớn hơn 0')` |
| `zMuc` | server/routes/khuyen-mai.ts | `z.coerce.number().min(0, 'Mức giảm phải lớn hơn 0').max(1e11)` |
| `zSo` | server/routes/khuyen-mai.ts | `(tu: number, den: number) => z .array(z.number().int().min(tu).max(den)) .max(den - tu + 1) .default([])` |
| `zMau` | server/routes/mau-luong.ts | `z.object({ ten: chu(100).min(1, 'Chưa nhập tên mẫu lương'), ghi_chu: chu(300).default(''), muc: zMuc })` |
| `zMk` | server/routes/may.ts | `z.object({ mat_khau: z.string().max(200) })` |
| `zGio` | server/routes/nguoi-dung.ts | `z.string().regex(/^([01]\\d\|2[0-3]):[0-5]\\d$/, 'Giờ chưa đúng')` |
| `zNd` | server/routes/nguoi-dung.ts | `z.object({ ten_dang_nhap: z .string() .trim() .toLowerCase() .regex(/^[a-z0-9._-]{3,40}$/, 'Tên đăng nhập gồm 3 đến 40 chữ không dấu, số'), ten: chu.min(1, 'Chưa nhập tên'), vai_tro: z.string(), chi_nhanh: z.array( z.union([zId.transform((id) => ({ id, vai_tro: null as string \| null })), z.object({ id: zId, vai_tro: z.string().nullable() })])), hoat_dong: z.boolean().default(true), mat_khau: z.string().max(200).nullish(), sdt: chu.default(''), email: chu.default(''), quyen_them: zQuyen, quyen_bot: zQuyen, gio_vao: z .record( z.string().regex(/^[0-6]$/), z.tuple([zGio, zGio]).refine(([a, b]) => a < b, 'Giờ kết thúc phải sau giờ bắt đầu')) .nullish(), tao_nhan_vien: z.boolean().default(false)})` |
| `zQuyen` | server/routes/nguoi-dung.ts | `z.array(z.enum(MOI_QUYEN)).default([])` |
| `zTen` | server/routes/nguoi-dung.ts | `z.string().trim().min(1, 'Chưa nhập tên vai trò').max(60)` |
| `zCham` | server/routes/nhan-vien.ts | `z.object({ nhan_vien_id: zId, ngay: z.iso.date(), ca_id: zId.nullish(), loai: z.enum(['lam', 'phep', 'nghi']).default('lam'), vao: zGio.nullish(), ra: zGio.nullish(), cong: z.coerce.number().min(0).max(3).nullish(), ghi_chu: chu, xoa: z.boolean().default(false), thay_the: z.boolean().default(false)})` |
| `zGio` | server/routes/nhan-vien.ts | `z .string() .regex(/^([01]\\d\|2[0-3]):[0-5]\\d(:00)?$/, 'Giờ chưa đúng') .transform((s) => s.slice(0, 5))` |
| `zO` | server/routes/nhan-vien.ts | `zNv.pick({ ma: true, ten: true, sdt: true, phong_ban: true, chuc_danh: true, email: true })` |
| `zPt` | server/routes/nhan-vien.ts | `z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat')` |
| `zThang` | server/routes/nhan-vien.ts | `z .string() .regex(/^\\d{4}-(0[1-9]\|1[0-2])$/, 'Tháng chưa đúng') .transform((s) => '${s}-01')` |
| `zTraCuu` | server/routes/phieu-hang.ts | `z.object({ hang: z.array(zId).max(1000).default([]), ma: z.array(z.string().trim().min(1).max(100)).max(1000).default([]), chi_nhanh_den_id: zId.nullish(), ncc_id: zId.nullish()})` |
| `zTraMa` | server/routes/quay.ts | `z.object({ ma: z.array(z.string().trim().min(1).max(100)).max(1000, 'Mỗi lần tối đa 1.000 mã').default([]), hang: z.array(zId).max(1000).default([]), bang_gia_id: zId.nullish()})` |
| `zLoai` | server/routes/so-quy.ts | `z.object({ chieu: z.enum(['thu', 'chi']), ten: z.string().trim().min(1, 'Chưa nhập tên loại').max(100), hach_toan: z.boolean().default(true), ghi_chu: zChu})` |
| `zLoc` | server/routes/so-quy.ts | `z.object({ quy: z.enum(['tat_ca', 'tien_mat', 'ngan_hang', 'vi']).optional(), tai_khoan: zId.optional(), chieu: z.enum(['thu', 'chi']).optional(), loai: zLoaiQuy.optional(), trang_thai: z.enum(['con', 'da_huy', 'phieu_huy']).optional(), hach_toan: z.enum(['1', '0']).optional(), nguoi_tao: zId.optional(), nhan_vien: zId.optional(), doi_tac: zId.optional(), nguoi_nop: zId.optional(), ho_so_nv: zId.optional(), ca: zId.optional(), doi_tuong: z.enum(DOI_TUONG).optional(), cong_no: z.enum(['1', '0']).optional()})` |
| `zNop` | server/routes/so-quy.ts | `z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên').max(200), sdt: z .string() .trim() .max(20) .regex(/^[0-9+ .-]*$/, 'Số điện thoại chỉ gồm số') .default('') .transform((s) => s.replace(/[ .-]/g, '')), dia_chi: zChu, ghi_chu: zChu})` |
| `zPhieu` | server/routes/so-quy.ts | `zNguoi.extend({ khoa_lap: zId, chieu: z.enum(['thu', 'chi']), so_tien: zTien.min(1, 'Số tiền phải lớn hơn 0'), phuong_thuc: zPt, tai_khoan_id: zId.nullish(), dien_giai: z.string().trim().min(1, 'Chưa ghi nội dung thu chi').max(300), loai_thu_chi_id: zId.nullish(), ghi_chu: zChu, hach_toan: z.boolean().optional(), cho_quy_am: z.boolean().default(false)})` |
| `zPt` | server/routes/so-quy.ts | `z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat')` |
| `zTk` | server/routes/so-quy.ts | `z.object({ loai: z.enum(['ngan_hang', 'vi']), ten: z.string().trim().min(1, 'Chưa nhập tên tài khoản').max(100), so_tai_khoan: z .string() .trim() .max(30) .regex(/^[0-9A-Za-z]*$/, 'Số tài khoản chỉ gồm chữ và số') .default(''), ngan_hang: z .string() .regex(/^(\\d{6})?$/, 'Mã ngân hàng gồm 6 số') .default(''), chu_tai_khoan: zChu, chi_nhanh_ids: z.array(zId).min(1, 'Chọn ít nhất một chi nhánh').max(200).nullish(), ghi_chu: z.string().trim().max(300).optional(), hoat_dong: z.boolean().default(true)})` |
| `zCn` | server/routes/thiet-lap.ts | `z.object({ ten: chu.min(1, 'Chưa nhập tên chi nhánh'), dia_chi: chu.default(''), sdt: chu.default(''), hoat_dong: z.boolean().default(true)})` |
| `zMauIn` | server/routes/thiet-lap.ts | `z.object({ kho: z.enum(['K80', 'K58', 'A5', 'A4']), co_chu: z.number().int().min(9).max(18), tieu_de: z.string().trim().max(100), dau: z.string().trim().max(600), cuoi: z.string().trim().max(600), hien: z.array(z.enum(Object.keys(HIEN) as [Hien, ...Hien[]]))})` |
| `zThietLap` | server/routes/thiet-lap.ts | `z .object({ ten_cua_hang: chu.min(1, 'Chưa nhập tên cửa hàng'), dia_chi: chu, sdt: chu, loi_cam_on: chu, kho_in: z.enum(['K80', 'A5']), in_tu_dong: z.boolean(), cho_ban_am: z.boolean(), bat_ca: z.boolean(), diem_muc: zTien, diem_gia: zTien, xac_nhan_ban: z.boolean(), han_tra_ngay: z.number().int().min(0).max(3650), nhac_han_ngay: z.number().int().min(0).max(3650), in_qr: z.boolean(), kenh_ban: z .array(z.string().trim().min(1, 'Tên kênh bán đang trống').max(40)) .min(1, 'Cần ít nhất một kênh bán') .max(30) .refine((x) => new Set(x.map((k) => k.toLowerCase())).size === x.length, 'Tên kênh bán bị trùng'), khach_bat_buoc: z.array(z.enum(O_BAT_BUOC)).max(O_BAT_BUOC.length), no_canh_bao_ngay: z.number().int().min(0).max(3650), dat_het_ton: z.boolean(), dung_dat_hang: z.boolean(), dung_giao_hang: z.boolean(), dung_khuyen_mai: z.boolean(), dung_lo: z.boolean(), dung_serial: z.boolean(), dung_san_xuat: z.boolean(), dung_bao_hanh: z.boolean(), dung_nhan_vien: z.boolean(), dung_thue: z.boolean(), muon_tu: z.number().int().min(0).max(240), som_tu: z.number().int().min(0).max(240), them_tu: z.number().int().min(0).max(240), gio_chuan: z.number().min(1).max(24), cong_chuan: z.number().min(0).max(31), ngay_le: z.array(z.object({ ngay: z.iso.date(), ten: chu.min(1, 'Chưa nhập tên ngày lễ'), he_so: z.number().min(1).max(5) })).max(100)}) .partial() .strict()` |
| `zCauHinh` | server/routes/tien-ve.ts | `z.object({ kenh: z.enum(['tat', 'tay', 'sms']), nguoi_gui: z.array(z.string().trim().min(2, 'Tên người gửi quá ngắn').max(40)).max(10), khong_theo_doi: z.array(zId).max(50), cho_phut: z.number().int().min(1, 'Thời gian chờ từ 1 phút').max(1440, 'Thời gian chờ tối đa 1440 phút')})` |
| `zDan` | server/routes/tien-ve.ts | `z.object({ tin: z.string().trim().min(5, 'Chưa dán tin nhắn').max(1500, 'Tin quá dài. Mỗi lần dán một tin'), van_ghi: z.boolean().optional()})` |
| `zLyDo` | server/routes/tien-ve.ts | `z.object({ ly_do: z.string().trim().min(3, 'Hãy ghi lý do').max(200) })` |
| `zTin` | server/routes/tien-ve.ts | `z.object({ tin: z.object({ nguoi_gui: z.string().max(100), noi_dung: z.string().max(1500), luc: z.iso.datetime().optional() }).optional(), loi: z.enum(['thieu_quyen', 'loi']).optional()})` |
| `zMa` | server/routes/zalo.ts | `(ten: string) => z .string() .trim() .min(1, 'Chưa nhập ${ten}') .max(3000) .regex(/^[\\w.~+/=-]+$/, '${ten} chỉ gồm chữ, số, không có khoảng trắng')` |
| `zChu` | server/thu-chi.ts | `z.string().trim().max(300).default('')` |
| `zChuyenQuy` | server/thu-chi.ts | `z.object({ khoa_lap: zId, tu_id: zId, den_id: zId, so_tien: z.number().int().min(1, 'Số tiền phải lớn hơn 0').max(1e12), ghi_chu: zChu, nguoi_lam_id: zId.nullish(), cho_quy_am: z.boolean().default(false)})` |
| `zId` | server/thu-chi.ts | `z.uuid()` |
| `zLoaiQuy` | server/thu-chi.ts | `z.string().regex(/^([a-z][a-z_]{0,19}\|tu:[0-9a-f-]{36})$/)` |
| `zNguoi` | server/thu-chi.ts | `z.object({ doi_tuong: z.enum(['', ...DOI_TUONG]).default(''), nguoi_id: zId.nullish(), nguoi: zChu, nguoi_lam_id: zId.nullish()})` |
