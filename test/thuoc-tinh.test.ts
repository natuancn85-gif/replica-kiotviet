// Tính chất phải luôn đúng, mỗi tính chất thử 2.000 bộ số ngẫu nhiên trên đúng hàm máy chủ đang dùng (2.18).
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { giamTheoDong, giamTheoHoaDon, giamVoucher, type KhuyenMai } from '../shared/khuyen-mai.ts';
import {
  buocKho,
  chiaTron,
  docThapPhan,
  ghiThapPhan,
  nghin,
  phanBo,
  phanTram,
  THUE,
  type Ton,
  thueTrong,
  tienDong,
  tinhHoaDon,
  tinhThanhToan,
  veDong,
} from '../shared/tinh.ts';

const LAN = { numRuns: 2000 };
const tien = fc.integer({ min: 0, max: 1_000_000_000 });
/** Số lượng 3 số lẻ, đủ cả hàng cân ký. */
const sl = fc.integer({ min: 1, max: 5_000_000 }).map((n) => n / 1000);
/** Mức giảm: một tỉ lệ bất kỳ, hoặc gần hết tiền hàng (chỗ làm tròn dễ dồn quá tay vào dòng cuối). */
const giamBao = fc.oneof(
  fc.double({ min: 0, max: 1, noNaN: true }).map((r) => (t: number) => Math.floor(t * r)),
  fc.integer({ min: 0, max: 30 }).map((n) => (t: number) => Math.max(0, t - n)),
);
// Bản 5 của fast-check chạy bất đồng bộ: phải chờ, không thì sai mà vẫn xanh.
const luon = (ten: string, tinh: unknown) => it(ten, async () => void (await fc.assert(tinh as never, LAN)));
const cong = (a: number[]) => a.reduce((x, y) => x + y, 0);
const triTuyet = (n: bigint) => (n < 0n ? -n : n);

describe('tách tiền', () => {
  luon(
    'phân bổ giảm giá: cộng lại đúng từng đồng, không âm, không vượt dòng',
    fc.property(fc.array(fc.oneof(tien, fc.integer({ min: 0, max: 200 })), { minLength: 1, maxLength: 30 }), giamBao, (trong, g) => {
      const tong = g(cong(trong));
      const kq = phanBo(tong, trong);
      expect(cong(kq)).toBe(tong);
      kq.forEach((x, i) => {
        expect(Number.isSafeInteger(x) && x >= 0).toBe(true);
        expect(x).toBeLessThanOrEqual(trong[i]!);
      });
    }),
  );
  luon(
    'trả nhiều cách: khách đưa = thực thu + tiền thừa, chỉ tiền mặt được thừa',
    fc.property(
      tien,
      fc.array(fc.record({ phuongThuc: fc.constantFrom('tien_mat', 'chuyen_khoan', 'the', 'vi'), soTien: tien }), { maxLength: 6 }),
      (tong, tra) => {
        const mem = cong(tra.filter((t) => t.phuongThuc !== 'tien_mat').map((t) => t.soTien));
        const dua = cong(tra.map((t) => t.soTien));
        const mat = dua - mem;
        if (dua - tong > mat) return void expect(() => tinhThanhToan(tong, tra)).toThrow(/không được lớn hơn/);
        const k = tinhThanhToan(tong, tra);
        expect(k.khachDua).toBe(dua);
        expect(k.daTra + k.thua).toBe(dua);
        expect(k.daTra).toBe(Math.min(tong, dua));
        expect(cong(k.thuc.map((t) => t.soTien))).toBe(k.daTra);
        expect(k.thuc.every((t) => t.soTien > 0)).toBe(true);
        expect(cong(k.thuc.filter((t) => t.phuongThuc !== 'tien_mat').map((t) => t.soTien))).toBe(mem);
      },
    ),
  );
});

describe('thuế và làm tròn', () => {
  luon(
    'thuế nằm trong giá: tính ngược từ tiền chưa thuế lệch không quá nửa đồng',
    fc.property(tien, fc.constantFrom(...THUE), (t, ma) => {
      const thue = thueTrong(t, ma);
      const r = /^\d+$/.test(ma) ? Number(ma) : 0;
      expect(Number.isSafeInteger(thue) && thue >= 0 && thue <= t).toBe(true);
      // |thuế × (100 + r) − t × r| ≤ nửa mẫu số
      expect(Math.abs(thue * (100 + r) - t * r) * 2).toBeLessThanOrEqual(100 + r);
      if (!r) expect(thue).toBe(0);
    }),
  );
  luon(
    'phần trăm: sai số không quá nửa đồng, 0% là 0, 100% là đủ',
    fc.property(tien, fc.integer({ min: 0, max: 10_000 }), (t, pt) => {
      const x = phanTram(t, pt / 100);
      expect(Math.abs(x * 10_000 - t * pt) * 2).toBeLessThanOrEqual(10_000);
      expect(phanTram(t, 0)).toBe(0);
      expect(phanTram(t, 100)).toBe(t);
    }),
  );
  luon(
    'chia làm tròn: sai số không quá nửa đơn vị và đối xứng quanh số 0',
    fc.property(fc.bigInt({ min: -(10n ** 20n), max: 10n ** 20n }), fc.bigInt({ min: 1n, max: 10n ** 9n }), (a, b) => {
      const q = chiaTron(a, b);
      expect(triTuyet(q * b - a) * 2n <= b).toBe(true);
      expect(chiaTron(-a, b)).toBe(-q);
      expect(chiaTron(a, -b)).toBe(-q);
    }),
  );
  luon(
    'đọc rồi ghi số thập phân của cơ sở dữ liệu không mất chữ số nào; đổi về đồng lệch không quá nửa đồng',
    fc.property(fc.bigInt({ min: -(10n ** 17n), max: 10n ** 17n }), (n) => {
      const s = ghiThapPhan(n, 4);
      expect(docThapPhan(s, 4)).toBe(n);
      expect(triTuyet(BigInt(veDong(s)) * 10_000n - n) * 2n <= 10_000n).toBe(true);
    }),
  );
});

describe('đổi đơn vị', () => {
  luon(
    'số lượng lẻ nhân quy đổi ra đơn vị cơ bản: thùng nguyên thì đúng tuyệt đối, lẻ thì lệch không quá nửa phần nghìn',
    fc.property(fc.integer({ min: 1, max: 5_000_000 }), fc.integer({ min: 1, max: 1_000_000 }), (a, q) => {
      const goc = chiaTron(nghin(a / 1000) * docThapPhan(ghiThapPhan(BigInt(q), 3), 3), 1000n);
      expect(nghin(a / 1000)).toBe(BigInt(a));
      expect(triTuyet(goc * 1000n - BigInt(a) * BigInt(q)) * 2n <= 1000n).toBe(true);
      if (a % 1000 === 0) expect(goc).toBe((BigInt(a) / 1000n) * BigInt(q));
    }),
  );
  luon(
    'thành tiền của một thùng bằng thành tiền của số cái trong thùng khi giá thùng = giá cái × quy đổi',
    fc.property(fc.integer({ min: 1, max: 2000 }), fc.integer({ min: 1, max: 200 }), fc.integer({ min: 0, max: 5_000_000 }), (n, q, gia) => {
      expect(tienDong(n, gia * q)).toBe(tienDong(n * q, gia));
    }),
  );
});

describe('hóa đơn: Nợ = Có', () => {
  const dong = fc.array(fc.record({ soLuong: sl, donGia: fc.integer({ min: 0, max: 50_000_000 }), r: fc.double({ min: 0, max: 1, noNaN: true }) }), {
    minLength: 1,
    maxLength: 20,
  });
  luon(
    'khách phải trả = tiền thu + còn nợ; doanh thu các dòng + thu khác = tổng; thuế + chưa thuế = doanh thu',
    fc.property(dong, fc.double({ min: 0, max: 1, noNaN: true }), tien, tien, fc.constantFrom(...THUE), (ds, rGiam, phu, dua, ma) => {
      const vao = ds.map((d) => ({ soLuong: d.soLuong, donGia: d.donGia, giamGia: Math.floor(tienDong(d.soLuong, d.donGia) * d.r) }));
      const giam = Math.floor(tinhHoaDon(vao).tienHang * rGiam);
      const k = tinhHoaDon(vao, giam, phu);
      const tt = tinhThanhToan(k.tong, [{ phuongThuc: 'tien_mat', soTien: dua }]);
      const conNo = k.tong - tt.daTra;
      expect(conNo).toBeGreaterThanOrEqual(0);
      // Bên Nợ: tiền thu và phải thu. Bên Có: doanh thu chưa thuế, thuế đầu ra, thu khác.
      const thu = k.dong.map((d) => d.thanhTien - d.giamPhanBo);
      const thue = thu.map((t) => thueTrong(t, ma));
      const chua = thu.map((t, i) => t - thue[i]!);
      expect(tt.daTra + conNo).toBe(cong(chua) + cong(thue) + phu);
      expect(cong(k.dong.map((d) => d.giamPhanBo))).toBe(giam);
      expect(k.tong).toBe(k.tienHang - giam + phu);
    }),
  );
  luon(
    'giảm quá số tiền thì luôn bị từ chối',
    fc.property(dong, fc.integer({ min: 1, max: 1_000_000 }), (ds, them) => {
      const vao = ds.map((d) => ({ soLuong: d.soLuong, donGia: d.donGia }));
      expect(() => tinhHoaDon(vao, tinhHoaDon(vao).tienHang + them)).toThrow(/Giảm giá/);
      expect(() => tinhHoaDon([{ ...vao[0]!, giamGia: tienDong(vao[0]!.soLuong, vao[0]!.donGia) + them }])).toThrow(/Giảm giá/);
    }),
  );
  luon(
    'trả hàng nhiều lần: tổng tiền hoàn đúng bằng tiền đã mua',
    fc.property(tien, fc.array(fc.integer({ min: 1, max: 1_000_000 }), { minLength: 1, maxLength: 12 }), (thu, cac) => {
      const mua = cac.reduce((a, x) => a + BigInt(x), 0n);
      let daTra = 0;
      let con = mua;
      for (const x of cac.map(BigInt)) {
        const t = x === con ? thu - daTra : Math.min(Number(chiaTron(BigInt(thu) * x, mua)), thu - daTra);
        expect(t).toBeGreaterThanOrEqual(0);
        daTra += t;
        con -= x;
      }
      expect(daTra).toBe(thu);
    }),
  );
});

describe('giá vốn bình quân', () => {
  const buoc = fc.array(fc.record({ vao: fc.boolean(), sl: fc.bigInt({ min: 1n, max: 10n ** 7n }), gia: fc.bigInt({ min: 0n, max: 10n ** 11n }) }), {
    minLength: 1,
    maxLength: 25,
  });
  luon(
    'giá trị kho = tổng vào − tổng ra + điều chỉnh; hết hàng thì giá trị bằng 0; còn hàng thì không âm',
    fc.property(buoc, (ds) => {
      let t: Ton = { sl: 0n, giaTri: 0n, giaVon: 0n };
      let soCong = 0n;
      for (const d of ds) {
        const b = d.vao ? buocKho(t, d.sl, chiaTron(d.gia * d.sl, 1000n)) : buocKho(t, -d.sl);
        soCong += (d.vao ? b.giaTri : -b.giaTri) + b.dieuChinh;
        expect(b.moi.sl).toBe(t.sl + (d.vao ? d.sl : -d.sl));
        expect(b.moi.giaTri).toBe(soCong);
        if (b.moi.sl === 0n) expect(b.moi.giaTri).toBe(0n);
        if (b.moi.sl > 0n) expect(b.moi.giaTri >= 0n).toBe(true);
        t = b.moi;
      }
    }),
  );
});

describe('khuyến mại', () => {
  const km = fc.record({
    id: fc.constant('k'),
    ten: fc.string({ minLength: 1 }),
    pham_vi: fc.constantFrom('hoa_don', 'nhom', 'hang'),
    nhom_id: fc.constantFrom('n1', 'n2'),
    hang_hoa_id: fc.constantFrom('h1', 'h2', 'h3'),
    tien_tu: tien,
    sl_tu: fc.integer({ min: 0, max: 50 }),
    kieu: fc.constant('phan_tram' as const),
    muc: fc.integer({ min: 0, max: 100 }),
  }) as fc.Arbitrary<KhuyenMai>;
  const kms = fc.array(
    fc.oneof(
      km,
      fc.tuple(km, tien).map(([k, m]) => ({ ...k, kieu: 'tien' as const, muc: m })),
    ),
    { maxLength: 6 },
  );
  luon(
    'mức giảm không âm, không vượt tiền của dòng, của hóa đơn; thêm khuyến mại thì khách không bao giờ thiệt',
    fc.property(
      kms,
      fc.array(fc.record({ hang: fc.constantFrom('h1', 'h2', 'h3'), nhom: fc.constantFrom('n1', 'n2'), soLuong: sl, quyDoi: fc.integer({ min: 1, max: 24 }), donGia: fc.integer({ min: 0, max: 10_000_000 }) }), { minLength: 1, maxLength: 8 }), // biome-ignore format: gọn
      fc.record({ kieu: fc.constantFrom('tien', 'phan_tram'), giam: fc.integer({ min: 1, max: 100 }), giam_toi_da: tien }),
      (ds, dong, v) => {
        const g = giamTheoDong(dong, ds);
        const bot = giamTheoDong(dong, ds.slice(1));
        g.forEach((x, i) => {
          expect(x.giam).toBeGreaterThanOrEqual(bot[i]!.giam);
          expect(x.giam).toBeLessThanOrEqual(tienDong(dong[i]!.soLuong, dong[i]!.donGia));
        });
        const con = cong(dong.map((d, i) => tienDong(d.soLuong, d.donGia) - g[i]!.giam));
        const h = giamTheoHoaDon(con, ds).giam;
        expect(h >= 0 && h <= con).toBe(true);
        const vc = giamVoucher(v, con);
        expect(vc >= 0 && vc <= con).toBe(true);
      },
    ),
  );
});
