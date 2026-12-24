// 7.11: từng nhánh, từng mốc của luật tiền, kho, khuyến mại. Số trong bài tính tay, không lấy từ mã.
import { describe, expect, it } from 'vitest';
import { type DongKM, diemCua, giamTheoDong, giamTheoHoaDon, giamVoucher, type KhuyenMai } from '../shared/khuyen-mai.ts';
import {
  beHon, buocKho, chiaTron, diemToiDa, docThapPhan, ghiThapPhan, giaCongThuc, giaMotDonVi, giamLanNhan, giamTheoSl, giaTriVon, locTen, menhGia, nghin, noHanMuc, phanBo, phanTramCua, THUE, themThue, thueTraDong, thueTrong, tienThuHo, tienTraDong, tinhHoaDon, tinhThanhToan, trungBinh, veDong,
} from '../shared/tinh.ts'; // biome-ignore format: gọn

describe('làm tròn', () => {
  it('nửa đơn vị ra xa số 0, cả hai dấu, cả khi mẫu âm', () => {
    const ds: [bigint, bigint, bigint][] = [[5n, 2n, 3n], [-5n, 2n, -3n], [5n, -2n, -3n], [-5n, -2n, 3n], [4n, 3n, 1n], [-4n, 3n, -1n], [5n, 3n, 2n], [0n, 7n, 0n], [1n, 2n, 1n], [-1n, 2n, -1n], [1n, 3n, 0n]]; // biome-ignore format: gọn
    for (const [a, b, kq] of ds) expect(chiaTron(a, b), `${a}/${b}`).toBe(kq);
  });
  it('giá vốn 4 số lẻ về đồng', () => {
    const ds: [number | string, number][] = [['12.4999', 12], ['12.5', 13], ['-12.5', -13], ['100', 100], [12.5, 13], [0.1 + 0.2, 0], [1234567.5, 1234568], [-0.4, 0], [1e15, 1e15], [1e-7, 0], [1e21, 1e21]]; // biome-ignore format: gọn
    for (const [s, kq] of ds) expect(veDong(s) + 0, String(s)).toBe(kq);
  });
  it('số thập phân dạng chữ', () => {
    expect(docThapPhan('1.23456', 4)).toBe(12345n);
    expect(docThapPhan('7', 2)).toBe(700n);
    expect(docThapPhan('-0.5', 1)).toBe(-5n);
    expect(ghiThapPhan(0n, 3)).toBe('0.000');
    expect(ghiThapPhan(12345n, 3)).toBe('12.345');
    expect(ghiThapPhan(-12345n, 3)).toBe('-12.345');
    expect([beHon(1n, 2n), beHon(3n, 2n), beHon(2n, 2n)]).toEqual([1n, 2n, 2n]);
    expect(nghin('1.0005')).toBe(1001n);
  });
});

describe('thuế, phần trăm', () => {
  it('cộng thuế vào giá chưa thuế, từng mức', () => {
    const ds: [number, string, number][] = [[100_000, '10', 110_000], [100_000, '8', 108_000], [333, '8', 360], [5, '10', 6], [100_000, '0', 100_000], [100_000, 'khong_chiu', 100_000], [100_000, 'x10', 100_000], [100_000, '10x', 100_000]]; // biome-ignore format: gọn
    for (const [gia, ma, kq] of ds) expect(themThue(gia, ma), `${gia} ${ma}`).toBe(kq);
  });
  it('đổi giá hàng loạt: cộng, trừ theo phần trăm hoặc số tiền, rồi mới làm tròn', () => {
    const ds: [string | number, 'phan_tram' | 'tien', number, number, number][] = [['100000', 'phan_tram', 10, 1000, 110_000], ['101234.5', 'phan_tram', 0, 1000, 101_000], [100, 'phan_tram', -12.5, 1, 88], [1000, 'phan_tram', 5, 500, 1000], [12_345, 'tien', 155, 100, 12_500], [99_500, 'tien', -500, 1000, 99_000]]; // biome-ignore format: gọn
    for (const [goc, kieu, muc, tron, kq] of ds) expect(giaCongThuc(goc, kieu, muc, tron), `${goc} ${kieu} ${muc}`).toBe(kq);
  });
  it('giá trị theo giá vốn: số lượng × quy đổi × giá vốn lẻ, làm tròn một lần ở cuối', () => {
    expect([giaTriVon(2, 12, '1000.5'), giaTriVon('0.5', 1, '333.3333'), giaTriVon(0, 12, 1000)]).toEqual([24_012, 167, 0]);
  });
  it('ô tìm tên không phân biệt dấu, chưa tải xong thì chưa có gì để lọc', () => {
    const ds = [{ ten: 'Nguyễn Mẫu' }, { ten: 'Trần Thử' }];
    expect([locTen(ds, 'nguyen'), locTen(ds, ''), locTen(ds, 'lê'), locTen(undefined, 'a')]).toEqual([[ds[0]], ds, [], undefined]);
  });
  it('thuế nằm trong giá, từng mức', () => {
    expect([...THUE]).toEqual(['', 'KCT', '0', '5', '8', '10']);
    expect(THUE.map((m) => thueTrong(108_000, m))).toEqual([0, 0, 0, 5143, 8000, 9818]);
    expect([thueTrong(0, '10'), thueTrong(1, '10'), thueTrong(6, '10'), thueTrong(-108_000, '8')]).toEqual([0, 0, 1, -8000]);
    // Mã lạ không được đoán thành thuế suất.
    expect([thueTrong(110, 'a10'), thueTrong(110, '10a')]).toEqual([0, 0]);
  });
  it('tỉ lệ và trung bình', () => {
    expect([phanTramCua(1, 3), phanTramCua(1, 3, 1), phanTramCua(2, 3), phanTramCua(5, 0), phanTramCua(0, 5)]).toEqual([33, 33.3, 67, 0, 0]);
    expect([trungBinh(100, 3), trungBinh(101, 2), trungBinh(100, 0)]).toEqual([33, 51, 0]);
    expect([giaMotDonVi(100, 3), giaMotDonVi(18_500, 1.5), giaMotDonVi(100, 0)]).toEqual([33, 12_333, 0]);
  });
  it('mệnh giá khách hay đưa', () => {
    expect(menhGia(42_560)).toEqual([42_560, 43_000, 45_000, 50_000, 60_000, 100_000]);
    expect(menhGia(500_000)).toEqual([500_000, 600_000]);
    expect(menhGia(0)).toEqual([]);
  });
});

describe('chia tiền xuống dòng', () => {
  it('không dòng nào nhận quá tiền của chính nó, phần dư dồn ngược lên', () => {
    expect(phanBo(5, [2, 2, 2])).toEqual([2, 2, 1]);
    expect(phanBo(4, [1, 1, 1, 1, 1])).toEqual([1, 1, 1, 1, 0]);
    // Tỉ lệ 0,4: mọi dòng làm tròn xuống 0, dòng cuối ôm 2 đồng trong khi chỉ có 1 đồng.
    expect(phanBo(2, [1, 1, 1, 1, 1])).toEqual([0, 0, 0, 1, 1]);
    expect(phanBo(6, [6])).toEqual([6]);
    expect(phanBo(6, [3, 3, 0])).toEqual([3, 3, 0]);
    expect(phanBo(1, [0, 5, 0])).toEqual([0, 1, 0]);
  });
  it('phí được lớn hơn tiền hàng: vẫn đủ tổng', () => {
    expect(phanBo(30, [1, 1])).toEqual([15, 15]);
    expect(phanBo(31, [1, 1])).toEqual([16, 15]);
    expect(phanBo(5, [1, 1, 0])).toEqual([3, 2, 0]);
  });
  it('0 đồng hoặc không có dòng nào có tiền thì không chia', () => {
    expect([phanBo(0, [5, 5]), phanBo(9, []), phanBo(9, [0])]).toEqual([[0, 0], [], [0]]);
  });
});

describe('hóa đơn và thanh toán', () => {
  it('báo đúng lỗi', () => {
    expect(() => tinhHoaDon([{ soLuong: 1, donGia: 100, giamGia: 101 }])).toThrow('Giảm giá dòng lớn hơn thành tiền');
    expect(() => tinhHoaDon([{ soLuong: 1, donGia: 100 }], 101)).toThrow('Giảm giá lớn hơn tổng tiền hàng');
    // Dòng âm phải bị chặn cả khi tổng vẫn đủ lớn.
    expect(() => tinhHoaDon([{ soLuong: 1, donGia: 100, giamGia: 200 }, { soLuong: 1, donGia: 900 }])).toThrow('dòng'); // biome-ignore format: gọn
    expect(tinhHoaDon([{ soLuong: 1, donGia: 100, giamGia: 100 }])).toEqual({ dong: [{ thanhTien: 0, giamPhanBo: 0 }], tienHang: 0, tong: 0 });
    expect(() => tinhThanhToan(100, [{ phuongThuc: 'the', soTien: 101 }])).toThrow('Tiền chuyển khoản, thẻ, ví không được lớn hơn số phải trả');
  });
  it('giảm và phí', () => {
    expect(tinhHoaDon([{ soLuong: 2, donGia: 50, giamGia: 10 }, { soLuong: 1, donGia: 10 }], 10, 7)).toEqual({ dong: [{ thanhTien: 90, giamPhanBo: 9 }, { thanhTien: 10, giamPhanBo: 1 }], tienHang: 100, tong: 97 }); // biome-ignore format: gọn
  });
  it('tiền thừa bớt lần lượt vào các dòng tiền mặt, dòng về 0 thì bỏ', () => {
    const tm = (soTien: number) => ({ phuongThuc: 'tien_mat', soTien });
    const ck = (soTien: number) => ({ phuongThuc: 'chuyen_khoan', soTien });
    expect(tinhThanhToan(100, [tm(30), ck(90), tm(20)])).toEqual({ khachDua: 140, thua: 40, daTra: 100, thuc: [ck(90), tm(10)] });
    expect(tinhThanhToan(100, [tm(100)])).toEqual({ khachDua: 100, thua: 0, daTra: 100, thuc: [tm(100)] });
    expect(tinhThanhToan(100, [tm(40)])).toEqual({ khachDua: 40, thua: 0, daTra: 40, thuc: [tm(40)] });
    expect(tinhThanhToan(50, [ck(50), tm(50)]).thuc).toEqual([ck(50)]);
  });
  it('thuế của phần trả lại: từng lần theo thuế suất, lần cuối lấy đúng phần còn lại, không lần nào vượt', () => {
    // Dòng 100.000 đồng đã gồm thuế 10%: thuế 9.091. Trả 3 lần bằng nhau.
    const g = { thue: 9091, ma: '10' };
    const lan1 = thueTraDong({ ...g, daThue: 0 }, 33_333, false);
    const lan2 = thueTraDong({ ...g, daThue: lan1 }, 33_333, false);
    const lan3 = thueTraDong({ ...g, daThue: lan1 + lan2 }, 33_334, true);
    expect([lan1, lan2, lan3]).toEqual([3030, 3030, 3031]);
    // Làm tròn lên nhiều lần thì lần sau chỉ được lấy phần thuế còn lại.
    expect(thueTraDong({ thue: 1, daThue: 1, ma: '10' }, 6, false)).toBe(0);
    expect(thueTraDong({ thue: 5, daThue: 2, ma: '10' }, 1000, false)).toBe(3);
    // Hàng không ghi thuế suất thì phần trả lại cũng không có thuế.
    expect(thueTraDong({ thue: 0, daThue: 0, ma: '' }, 50_000, false)).toBe(0);
  });
  it('trả hàng: theo tỉ lệ, lần cuối lấy hết phần còn lại, không bao giờ quá phần còn lại', () => {
    const d = { thu: 100, daTra: 0, mua: 3, con: 3 };
    expect([tienTraDong(d, 1), tienTraDong(d, 2), tienTraDong(d, 3), tienTraDong(d, 0), tienTraDong(d, -1)]).toEqual([33, 67, 100, 0, 0]);
    expect(tienTraDong({ ...d, daTra: 33, con: 2 }, 2)).toBe(67);
    expect(tienTraDong({ thu: 1, daTra: 1, mua: 3, con: 2 }, 1)).toBe(0);
    expect(tienTraDong({ thu: 2, daTra: 2, mua: '4.000', con: '1.000' }, '0.900')).toBe(0);
    // Lần trả cuối lấy hết phần lẻ còn lại (34), không lấy 33 theo tỉ lệ. Đã trả hết hàng thì trả thêm 0 cái không hoàn đồng nào.
    expect(tienTraDong({ ...d, daTra: 66, con: 1 }, 1)).toBe(34);
    expect(tienTraDong({ ...d, daTra: 90, con: 0 }, 0)).toBe(0);
    expect([giamTheoSl(100, 1, 3), giamTheoSl(100, 3, 3), giamTheoSl(100, 1, 0)]).toEqual([33, 100, 0]);
    // Đơn đặt 3 cái giảm 100, nhận từng cái một: 33, 33, 34, cộng lại đúng 100.
    expect([0, 1, 2].map((da) => giamLanNhan({ giam: 100, da, mua: 3 }, 1))).toEqual([33, 33, 34]);
    expect([diemToiDa(999, 100), diemToiDa(1000, 100), diemToiDa(-5, 100), diemToiDa(500, 0)]).toEqual([9, 10, 0, 0]);
  });
});

describe('giá vốn bình quân, từng nhánh', () => {
  const D = 10_000n;
  const t = (sl: bigint, giaTri: bigint, giaVon: bigint) => ({ sl: sl * 1000n, giaTri: giaTri * D, giaVon: giaVon * D });
  it('nhập khi kho trống: giá trị nhập đúng bằng tiền, không làm tròn qua đơn giá', () => {
    // 3 cái giá 100 đồng: giá vốn 33,3333 nhưng giá trị tồn vẫn đủ 100.
    expect(buocKho(t(0n, 0n, 0n), 3000n, 100n * D)).toEqual({ moi: { sl: 3000n, giaTri: 100n * D, giaVon: 333_333n }, giaTri: 100n * D, giaVon: 333_333n, dieuChinh: 0n }); // biome-ignore format: gọn
  });
  it('nhập bù kho âm: phần chênh ghi vào điều chỉnh', () => {
    expect(buocKho(t(-2n, -20n, 10n), 5000n, 100n * D)).toEqual({ moi: t(3n, 60n, 20n), giaTri: 100n * D, giaVon: 20n * D, dieuChinh: -20n * D });
  });
  it('nhập chưa đủ bù: vẫn âm, tính theo giá mới; vừa đủ bù: về 0 mà giữ giá mới', () => {
    expect(buocKho(t(-5n, -50n, 10n), 2000n, 40n * D).moi).toEqual(t(-3n, -60n, 20n));
    expect(buocKho(t(-2n, -20n, 10n), 2000n, 40n * D)).toEqual({ moi: t(0n, 0n, 20n), giaTri: 40n * D, giaVon: 20n * D, dieuChinh: -20n * D });
  });
  it('bán âm giữ giá vốn cũ; bán hết lấy đúng giá trị còn lại', () => {
    expect(buocKho(t(1n, 10n, 10n), -3000n).moi).toEqual(t(-2n, -20n, 10n));
    expect(buocKho({ sl: 3000n, giaTri: 1_000_001n, giaVon: 333_334n }, -3000n)).toEqual({ moi: { sl: 0n, giaTri: 0n, giaVon: 333_334n }, giaTri: 1_000_001n, giaVon: 333_334n, dieuChinh: 0n }); // biome-ignore format: gọn
  });
  it('nhập đúng bằng số đang có mà không ghi giá: tính theo giá vốn, không lấy nhầm giá trị tồn', () => {
    expect(buocKho({ sl: 3000n, giaTri: 1_000_001n, giaVon: 333_334n }, 3000n).giaTri).toBe(1_000_002n);
  });
  it('xuất trả nhà cung cấp theo giá riêng: bình quân tính lại; xuất quá giá trị thì không để giá trị âm', () => {
    expect(buocKho(t(10n, 100n, 10n), -5000n, 80n * D).moi).toEqual(t(5n, 20n, 4n));
    expect(buocKho(t(10n, 100n, 10n), -5000n, 130n * D)).toEqual({ moi: t(5n, 50n, 10n), giaTri: 130n * D, giaVon: 26n * D, dieuChinh: 80n * D });
    expect(buocKho(t(10n, 100n, 10n), -5000n, 100n * D).moi).toEqual(t(5n, 0n, 0n));
  });
  it('chỉ đổi số lượng, không đổi giá thì giá vốn giữ nguyên dù giá trị tồn lẻ', () => {
    expect(buocKho({ sl: 3000n, giaTri: 1_000_000n, giaVon: 333_333n }, -1000n).moi).toEqual({ sl: 2000n, giaTri: 666_667n, giaVon: 333_333n });
  });
  it('bước 0: không đổi gì', () => {
    expect(buocKho(t(5n, 50n, 10n), 0n)).toEqual({ moi: t(5n, 50n, 10n), giaTri: 0n, giaVon: 10n * D, dieuChinh: 0n });
    expect(buocKho(t(0n, 0n, 7n), 0n).moi).toEqual(t(0n, 0n, 7n));
    // Điều chỉnh giá trị mà không đổi số lượng: cộng vào giá trị tồn.
    expect(buocKho(t(5n, 50n, 10n), 0n, 10n * D).moi).toEqual(t(5n, 60n, 12n));
  });
});

describe('khuyến mại', () => {
  const km = (o: Partial<KhuyenMai>): KhuyenMai => ({
    id: 'x',
    ten: 'KM',
    pham_vi: 'hang',
    nhom_id: null,
    hang_hoa_id: 'A',
    tien_tu: 0,
    sl_tu: 0,
    kieu: 'phan_tram',
    muc: 10,
    ...o,
  });
  const d = (o: Partial<DongKM> = {}): DongKM => ({ hang: 'A', nhom: 'N', soLuong: 2, quyDoi: 1, donGia: 1000, ...o });
  it('đúng hàng, đúng nhóm mới được giảm', () => {
    expect(giamTheoDong([d(), d({ hang: 'B' })], [km({})])).toEqual([{ giam: 200, ten: 'KM' }, { giam: 0, ten: '' }]); // biome-ignore format: gọn
    expect(
      giamTheoDong([d(), d({ nhom: 'M' }), d({ nhom: null })], [km({ pham_vi: 'nhom', nhom_id: 'N', hang_hoa_id: null })]).map((x) => x.giam),
    ).toEqual([200, 0, 0]);
    expect(giamTheoDong([d({ nhom: null })], [km({ pham_vi: 'nhom', nhom_id: null, hang_hoa_id: null })])[0]!.giam).toBe(0);
    expect(giamTheoDong([d()], [km({ pham_vi: 'hoa_don', hang_hoa_id: 'A' })])[0]!.giam).toBe(0);
    expect(giamTheoDong([d()], [km({ pham_vi: 'hoa_don', nhom_id: 'N' })])[0]!.giam).toBe(0);
  });
  it('đủ số lượng tính theo đơn vị nhỏ nhất, cộng các dòng cùng hàng', () => {
    const k = [km({ sl_tu: 12 })];
    expect(giamTheoDong([d({ soLuong: 1, quyDoi: 12 })], k)[0]!.giam).toBe(100);
    expect(giamTheoDong([d({ soLuong: 11 })], k)[0]!.giam).toBe(0);
    expect(giamTheoDong([d({ soLuong: 11 }), d({ soLuong: 1 })], k).map((x) => x.giam)).toEqual([1100, 100]);
    expect(giamTheoDong([d({ soLuong: 11 }), d({ hang: 'B', soLuong: 9 })], k).map((x) => x.giam)).toEqual([0, 0]);
  });
  it('giảm theo tiền nhân số lượng quy đổi, không quá tiền dòng', () => {
    const k = [km({ kieu: 'tien', muc: 50 })];
    expect(giamTheoDong([d({ soLuong: 3 })], k)[0]!.giam).toBe(150);
    expect(giamTheoDong([d({ soLuong: 1, quyDoi: 12, donGia: 9000 })], k)[0]!.giam).toBe(600);
    expect(giamTheoDong([d({ soLuong: 1, donGia: 30 })], k)[0]!.giam).toBe(30);
  });
  it('nhiều khuyến mại: lấy mức lợi nhất, bằng nhau giữ cái đầu; dòng giảm tay thì thôi', () => {
    const k = [km({ ten: 'nhỏ', muc: 5 }), km({ ten: 'to', muc: 20 }), km({ ten: 'bằng', muc: 20 }), km({ ten: 'vừa', muc: 10 })];
    expect(giamTheoDong([d()], k)[0]).toEqual({ giam: 400, ten: 'to' });
    expect(giamTheoDong([d({ giamTay: 1 })], k)[0]).toEqual({ giam: 0, ten: '' });
    expect(giamTheoDong([d({ donGia: 0 })], k)[0]).toEqual({ giam: 0, ten: '' });
  });
  it('cả hóa đơn: đủ mức tiền, chỉ loại hóa đơn, không quá tiền hàng', () => {
    const k = [km({ pham_vi: 'hoa_don', ten: 'phần trăm', tien_tu: 1000 }), km({ pham_vi: 'hoa_don', ten: 'tiền', kieu: 'tien', muc: 150, tien_tu: 1000 }), km({ pham_vi: 'hang', ten: 'sai loại', muc: 90 })]; // biome-ignore format: gọn
    expect(giamTheoHoaDon(999, k)).toEqual({ giam: 0, ten: '' });
    expect(giamTheoHoaDon(1000, k)).toEqual({ giam: 150, ten: 'tiền' });
    expect(giamTheoHoaDon(1500, k)).toEqual({ giam: 150, ten: 'phần trăm' });
    expect(giamTheoHoaDon(2000, k)).toEqual({ giam: 200, ten: 'phần trăm' });
    expect(giamTheoHoaDon(100, [km({ pham_vi: 'hoa_don', kieu: 'tien', muc: 150 })]).giam).toBe(100);
  });
  it('thu hộ và hạn mức nợ', () => {
    // Khách trả trước 50 thì bên giao chỉ thu phần còn thiếu; trả trước hết thì không thu.
    expect([tienThuHo(200, 0), tienThuHo(200, 100), tienThuHo(200, -50), tienThuHo(200, -300)]).toEqual([200, 200, 150, 0]);
    // Bỏ phần nhờ thu ra, nhưng không quá số đang nợ; khách đang có tiền trả trước thì giữ nguyên.
    expect([noHanMuc(500, 200), noHanMuc(500, 0), noHanMuc(100, 200), noHanMuc(0, 200), noHanMuc(-80, 200)]).toEqual([300, 500, 0, 0, -80]);
  });
  it('voucher và điểm', () => {
    const v = (kieu: string, giam: number, giam_toi_da = 0) => ({ kieu, giam, giam_toi_da });
    expect([giamVoucher(v('tien', 50), 1000), giamVoucher(v('tien', 5000), 1000)]).toEqual([50, 1000]);
    expect([giamVoucher(v('phan_tram', 10), 1000), giamVoucher(v('phan_tram', 10, 60), 1000), giamVoucher(v('phan_tram', 10, 200), 1000)]).toEqual([
      100, 60, 100,
    ]);
    expect([diemCua(99, 100), diemCua(100, 100), diemCua(-100, 100), diemCua(500, 0)]).toEqual([0, 1, 0, 0]);
  });
});
