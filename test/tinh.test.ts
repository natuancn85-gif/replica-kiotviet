import { describe, expect, it } from 'vitest';
import { boDau, buocKho, docThapPhan, ghiThapPhan, phanBo, phanTram, type Ton, tienDong, tinhHoaDon, tinhThanhToan } from '../shared/tinh.ts';

const ton = (sl: number, gv: number): Ton => ({ sl: BigInt(sl * 1000), giaTri: BigInt(sl * gv) * 10000n, giaVon: BigInt(gv) * 10000n });

describe('golden: phép tính trong thẻ (from-spec)', () => {
  it('G-R01 thành tiền dòng làm tròn nửa đồng lên', () => {
    expect(tienDong(1.5, 12333)).toBe(18500);
    expect(phanTram(18500, 10)).toBe(1850);
    expect(tienDong(0, 12333)).toBe(0);
    expect(tienDong('0.001', 500)).toBe(1);
    expect(tienDong('0.001', 499)).toBe(0);
  });
  it('G-R02 tổng hóa đơn', () => {
    const kq = tinhHoaDon(
      [
        { soLuong: 3, donGia: 12500 },
        { soLuong: 1, donGia: 7300 },
      ],
      phanTram(44800, 5),
    );
    expect(kq.tienHang).toBe(44800);
    expect(kq.tong).toBe(42560);
    expect(() => tinhHoaDon([{ soLuong: 1, donGia: 100, giamGia: 101 }])).toThrow();
    expect(() => tinhHoaDon([{ soLuong: 1, donGia: 100 }], 101)).toThrow();
    expect(tinhHoaDon([{ soLuong: 1, donGia: 100 }], 100, 30).tong).toBe(30);
  });
  it('G-R03 phân bổ giảm giá, tổng luôn khớp', () => {
    expect(phanBo(10001, [100000, 50000, 50000])).toEqual([5001, 2500, 2500]);
    expect(phanBo(100, [0, 0])).toEqual([0, 0]);
    expect(phanBo(7, [1, 0, 1, 0])).toEqual([4, 0, 3, 0]);
    expect(phanBo(900_000_000_000, [900_000_000_000, 1]).reduce((a, b) => a + b)).toBe(900_000_000_000);
    for (let i = 0; i < 500; i++) {
      const w = Array.from({ length: 1 + (i % 9) }, (_, k) => ((i * 7919 + k * 104729) % 97) * (k % 3));
      const s = w.reduce((a, b) => a + b, 0);
      if (!s) continue;
      const t = (i * 31) % (s + 1);
      const p = phanBo(t, w);
      expect(p.reduce((a, b) => a + b, 0)).toBe(t);
      expect(p.every((x) => x >= 0)).toBe(true);
    }
  });
  it('G-R04 tiền thừa chỉ từ tiền mặt', () => {
    expect(tinhThanhToan(42560, [{ phuongThuc: 'tien_mat', soTien: 50000 }])).toMatchObject({ thua: 7440, daTra: 42560 });
    const chia = tinhThanhToan(42560, [
      { phuongThuc: 'chuyen_khoan', soTien: 40000 },
      { phuongThuc: 'tien_mat', soTien: 5000 },
    ]);
    expect(chia.thuc.map((t) => t.soTien)).toEqual([40000, 2560]);
    expect(() => tinhThanhToan(42560, [{ phuongThuc: 'the', soTien: 50000 }])).toThrow();
    expect(tinhThanhToan(42560, []).daTra).toBe(0);
  });
  it('G-R07 giá vốn bình quân di động', () => {
    expect(buocKho(ton(10, 9000), 5000n, 60000n * 10000n).moi).toEqual(ton(15, 10000));
    const ban = buocKho(ton(10, 9000), -3000n);
    expect(ban.giaTri).toBe(27000n * 10000n);
    expect(ban.moi).toEqual(ton(7, 9000));
  });
  it('G-R07b tồn âm rồi nhập: lấy giá nhập, chênh vào điều chỉnh', () => {
    const am = buocKho(ton(1, 9000), -3000n).moi;
    expect(am).toEqual(ton(-2, 9000));
    const nhap = buocKho(am, 5000n, 60000n * 10000n);
    expect(nhap.moi).toEqual(ton(3, 12000));
    expect(am.giaTri + 60000n * 10000n + nhap.dieuChinh).toBe(nhap.moi.giaTri);
  });
  it('G-R07c bán hết thì giá trị về đúng 0', () => {
    const le: Ton = { sl: 3000n, giaTri: 100000n, giaVon: 33333n };
    expect(buocKho(le, -3000n)).toMatchObject({ moi: { sl: 0n, giaTri: 0n }, dieuChinh: 0n });
  });
  it('G-R20 bỏ dấu', () => {
    expect(boDau('  Phân  Urê ĐẠM ')).toBe('phan ure dam');
  });
  it('số thập phân đi và về', () => {
    expect(docThapPhan('-12.5', 3)).toBe(-12500n);
    expect(ghiThapPhan(-5n, 4)).toBe('-0.0005');
    expect(ghiThapPhan(docThapPhan('90000.1234', 4), 4)).toBe('90000.1234');
  });
});
