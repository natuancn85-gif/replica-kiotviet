// Luật khuyến mại tính bằng tay, không cần cơ sở dữ liệu: cũng là bài thử cho phép thử đột biến shared/khuyen-mai.ts.
import { describe, expect, it } from 'vitest';
import {
  chiaVoucher,
  type DongKM,
  dungLich,
  dungSinhNhat,
  duocMuaKem,
  duocTang,
  giamTheoDong,
  giamTheoHoaDon,
  type KhuyenMai,
  locKm,
} from '../shared/khuyen-mai.ts';

const km = (o: Partial<KhuyenMai>): KhuyenMai => ({ id: '1', ten: 'KM', pham_vi: 'hoa_don', nhom_id: null, hang_hoa_id: null, tien_tu: 0, sl_tu: 0, kieu: 'phan_tram', muc: 5, ...o }); // biome-ignore format: gọn
const dong = (hang: string, soLuong: number, donGia: number, o: Partial<DongKM> = {}): DongKM => ({
  hang,
  dv: hang,
  soLuong,
  quyDoi: 1,
  donGia,
  ...o,
});
const luc = (s: string) => new Date(`${s}+07:00`);

describe('phép tính khuyến mại', () => {
  it('nhiều mức: lấy mức cao nhất đã đạt, dưới mức đầu thì không có', () => {
    const k = [km({ bac: [{ tien_tu: 100, sl_tu: 0, kieu: 'phan_tram', muc: 5 }, { tien_tu: 1000, sl_tu: 0, kieu: 'tien', muc: 80 }] })]; // biome-ignore format: gọn
    expect([99, 100, 999, 1000, 5000].map((t) => giamTheoHoaDon(t, k).giam)).toEqual([0, 5, 50, 80, 80]);
    const h = [km({ pham_vi: 'hang', hang_hoa_id: 'a', bac: [{ tien_tu: 0, sl_tu: 2, kieu: 'tien', muc: 10 }, { tien_tu: 0, sl_tu: 5, kieu: 'phan_tram', muc: 50 }] })]; // biome-ignore format: gọn
    expect([1, 2, 4, 5].map((n) => giamTheoDong([dong('a', n, 100)], h)[0]!.giam)).toEqual([0, 20, 40, 250]);
  });
  it('theo hàng mà hóa đơn cũng phải đủ tiền: tính trên tiền hàng chưa trừ giảm giá, không kể hàng tặng', () => {
    const k = [km({ pham_vi: 'hang', hang_hoa_id: 'a', muc: 10, kem_tien_tu: 1000 })];
    expect(giamTheoDong([dong('a', 1, 400), dong('b', 1, 599)], k)[0]!.giam).toBe(0);
    expect(giamTheoDong([dong('a', 1, 400), dong('b', 1, 600)], k)[0]!.giam).toBe(40);
    expect(giamTheoDong([dong('a', 1, 400), dong('b', 1, 600, { qua: true })], k)[0]!.giam).toBe(0);
  });
  it('mua hàng này giảm hàng kia: chỉ giảm đúng số lượng trong suất', () => {
    const k = [km({ hinh_thuc: 'giam_hang', pham_vi: 'hang', hang_hoa_id: 'a', bac: [{ tien_tu: 0, sl_tu: 2, kieu: 'phan_tram', muc: 50, qua: ['b'], so_luong: 1, lap: true }] })]; // biome-ignore format: gọn
    const g = (a: number, b: number) => giamTheoDong([dong('a', a, 100), dong('b', b, 60)], k).map((x) => x.giam);
    expect([g(1, 1), g(2, 1), g(2, 3), g(4, 3), g(5, 1)]).toEqual([[0, 0], [0, 30], [0, 30], [0, 60], [0, 30]]); // biome-ignore format: gọn
    // Hai dòng cùng món được giảm thì vẫn chỉ một suất.
    expect(giamTheoDong([dong('a', 2, 100), dong('b', 1, 60), dong('b', 1, 60)], k).map((x) => x.giam)).toEqual([0, 30, 0]);
  });
  it('mua 2 cái giảm nửa giá cái thứ 3 của chính hàng đó', () => {
    const k = [km({ hinh_thuc: 'giam_hang', pham_vi: 'hang', hang_hoa_id: 'a', bac: [{ tien_tu: 0, sl_tu: 2, kieu: 'phan_tram', muc: 50, qua: ['a'], so_luong: 1, lap: true }] })]; // biome-ignore format: gọn
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => giamTheoDong([dong('a', n, 100)], k)[0]!.giam)).toEqual([0, 0, 50, 50, 50, 100, 100]);
  });
  it('tặng hàng: đủ điều kiện mới có suất, hàng tặng không góp vào điều kiện', () => {
    const k = [km({ hinh_thuc: 'tang_hang', pham_vi: 'hang', hang_hoa_id: 'a', bac: [{ tien_tu: 0, sl_tu: 3, qua: ['a', 'b'], so_luong: 1, lap: true }] })]; // biome-ignore format: gọn
    const so = (ds: DongKM[]) => duocTang('tang_hang', k, ds, 0)[0]?.so ?? 0;
    expect([so([dong('a', 2, 1)]), so([dong('a', 3, 1)]), so([dong('a', 7, 1)]), so([dong('a', 2, 1), dong('a', 1, 1, { qua: true })])]).toEqual([0, 1, 2, 0]); // biome-ignore format: gọn
    const hd = [km({ hinh_thuc: 'tang_hang', bac: [{ tien_tu: 500, sl_tu: 0, qua: ['b'], so_luong: 2 }, { tien_tu: 900, sl_tu: 0, qua: ['c'], so_luong: 1 }] })]; // biome-ignore format: gọn
    expect([499, 500, 900].map((t) => duocTang('tang_hang', hd, [], t).map((x) => [x.bac.qua, x.so])[0])).toEqual([undefined, [['b'], 2], [['c'], 1]]); // biome-ignore format: gọn
    // Chương trình tặng hàng không bao giờ thành tiền giảm.
    expect(giamTheoHoaDon(1000, hd)).toEqual({ giam: 0, ten: '' });
  });
  it('lịch: tháng, ngày, thứ, giờ Việt Nam; khung giờ qua nửa đêm thuộc ngày bắt đầu', () => {
    const l = (o: Partial<KhuyenMai>, s: string) => dungLich(km(o), luc(s));
    expect(l({ thang: [12] }, '2026-12-23T00:30')).toBe(true); // còn là 22/12 giờ quốc tế
    expect(l({ thang: [11] }, '2026-12-01T00:30')).toBe(false);
    expect([l({ ngay: [1, 15] }, '2026-12-15T09:00'), l({ ngay: [1, 15] }, '2026-12-16T09:00')]).toEqual([true, false]);
    expect([l({ thu: [0] }, '2026-12-27T09:00'), l({ thu: [0] }, '2026-12-28T00:00')]).toEqual([true, false]);
    const sang = { gio_tu: '08:00', gio_den: '10:00' };
    expect(['07:59', '08:00', '10:00', '10:01'].map((g) => l(sang, `2026-12-23T${g}`))).toEqual([false, true, true, false]);
    const dem = { gio_tu: '22:00', gio_den: '02:00', thu: [6], tu_ngay: '2026-12-26', den_ngay: '2026-12-26' };
    expect(['2026-12-26T21:59', '2026-12-26T22:00', '2026-12-27T01:30', '2026-12-27T02:01', '2026-12-26T01:30', '2026-12-27T22:30'].map((s) => l(dem, s))).toEqual([false, true, true, false, false, false]); // biome-ignore format: gọn
  });
  it('sinh nhật: ngày, tuần, tháng; sinh 29/02 thì năm thường tính 28/02; không có ngày sinh thì không', () => {
    const s = (k: string, sinh: string | null, nay: string) => dungSinhNhat(k, sinh, nay);
    expect([s('ngay', '1990-12-23', '2026-12-23'), s('ngay', '1990-12-23', '2026-12-24'), s('ngay', null, '2026-12-23')]).toEqual([
      true,
      false,
      false,
    ]);
    expect([s('ngay', '2000-02-29', '2027-02-28'), s('ngay', '2000-02-29', '2028-02-28'), s('ngay', '2000-02-29', '2028-02-29')]).toEqual([true, false, true]); // biome-ignore format: gọn
    // Tuần 28/12/2026 (thứ hai) đến 03/01/2027 (chủ nhật).
    expect(['1990-01-02', '1990-12-28', '1990-12-27', '1990-01-04'].map((n) => s('tuan', n, '2026-12-30'))).toEqual([true, true, false, false]);
    expect([s('thang', '1990-02-29', '2027-02-01'), s('thang', '1990-03-01', '2027-02-28'), s('', null, '2027-01-01')]).toEqual([true, false, true]);
  });
  it('lọc theo người bán và theo khách; nhiều voucher trừ lần lượt, không quá tiền còn lại', () => {
    const o = { luc: Date.now(), nguoiBan: 'an', duoc: new Set(['2']) };
    const ds = [km({ id: '1', nguoi_ban_ids: ['binh'] }), km({ id: '2', can_khach: true }), km({ id: '3', can_khach: true }), km({ id: '4', nguoi_ban_ids: ['an'] })]; // biome-ignore format: gọn
    expect(locKm(ds, o).map((k) => k.id)).toEqual(['2', '4']);
    const v = (giam: number) => ({ kieu: 'tien', giam, giam_toi_da: 0 });
    expect(chiaVoucher([v(50), v(80)], 100, 100)).toEqual([50, 50]);
  });
  it('không có chương trình nào hợp thì giảm 0, tên trống', () => {
    expect(giamTheoDong([dong('a', 1, 100)], [])).toEqual([{ giam: 0, ten: '' }]);
    expect(giamTheoHoaDon(100, [])).toEqual({ giam: 0, ten: '' });
  });
  it('tặng hàng: chưa đủ, giỏ trống hay sai loại chương trình thì không có tên trong danh sách được tặng', () => {
    const k = (o: Partial<KhuyenMai>, b: object) => [km({ hinh_thuc: 'tang_hang', pham_vi: 'hang', hang_hoa_id: 'a', bac: [{ tien_tu: 0, sl_tu: 3, qua: ['b'], ...b }], ...o })]; // biome-ignore format: gọn
    const so = (kms: KhuyenMai[], ds: DongKM[], tien = 0) => duocTang('tang_hang', kms, ds, tien).map((x) => x.so);
    expect([so(k({}, {}), [dong('a', 2.999, 1)]), so(k({}, {}), [dong('a', 3, 1)])]).toEqual([[], [1]]);
    // Không đặt số lượng: có mua là được một suất, không mua thì không.
    expect([so(k({}, { sl_tu: 0 }), []), so(k({}, { sl_tu: 0, lap: true }), [dong('a', 9, 1)])]).toEqual([[], [1]]);
    // Hóa đơn cũng phải đủ tiền: đúng bằng mức là đủ.
    expect([199, 200].map((g) => so(k({ kem_tien_tu: 600 }, {}), [dong('a', 3, g)]))).toEqual([[], [1]]);
    const hd = (b: object) => k({ pham_vi: 'hoa_don', hang_hoa_id: null }, { sl_tu: 0, ...b });
    expect([499, 500, 1499, 1500].map((t) => so(hd({ tien_tu: 500, lap: true, so_luong: 2 }), [], t))).toEqual([[], [2], [4], [6]]);
    expect([0, 1, 700].map((t) => so(hd({ lap: true }), [], t))).toEqual([[], [1], [1]]);
    expect(duocTang('tang_voucher', k({}, {}), [dong('a', 3, 1)], 0)).toEqual([]);
  });
  it('hóa đơn đủ tiền thì giảm hàng kèm: tính trên tiền hàng trước giảm giá, giảm theo tiền không quá giá món đó', () => {
    const k = (muc: number, o: object = {}) => [km({ hinh_thuc: 'giam_hang', bac: [{ tien_tu: 500, sl_tu: 0, kieu: 'tien', muc, qua: ['b'], so_luong: 2, lap: true, ...o }] })]; // biome-ignore format: gọn
    const g = (kms: KhuyenMai[], ds: DongKM[]) => giamTheoDong(ds, kms).map((x) => x.giam);
    expect(g(k(30), [dong('a', 1, 399), dong('b', 1, 100)])).toEqual([0, 0]);
    expect(g(k(30), [dong('a', 1, 400), dong('b', 1, 100)])).toEqual([0, 30]);
    expect(g(k(30), [dong('a', 1, 400), dong('b', 4, 50)])).toEqual([0, 60]); // 600 đồng: một suất, hai món
    expect(g(k(30), [dong('a', 1, 1000), dong('b', 3, 50)])).toEqual([0, 90]);
    expect(g(k(200), [dong('a', 1, 1000), dong('b', 1, 50)])).toEqual([0, 50]);
    expect(g(k(30), [dong('b', 1, 1000, { qua: true })])).toEqual([0]);
  });
  it('mua lẻ giảm cho thùng của chính hàng đó: phần phải mua đủ giá trừ theo đơn vị nhỏ nhất', () => {
    const k = [km({ hinh_thuc: 'giam_hang', pham_vi: 'hang', hang_hoa_id: 'a', bac: [{ tien_tu: 0, sl_tu: 12, kieu: 'phan_tram', muc: 50, qua: ['thung'], so_luong: 1 }] })]; // biome-ignore format: gọn
    const thung = (n: number) => dong('a', n, 1000, { dv: 'thung', quyDoi: 12 });
    const g = (...ds: DongKM[]) => giamTheoDong(ds, k).map((x) => x.giam);
    expect([g(thung(1)), g(thung(2)), g(thung(1), dong('a', 6, 100)), g(thung(1), dong('a', 12, 100))]).toEqual([[0], [500], [250, 0], [500, 0]]); // biome-ignore format: gọn
    // Suất còn dư nhưng số mua đủ giá đã hết: dòng sau không được giảm.
    const ba = [km({ hinh_thuc: 'giam_hang', pham_vi: 'hang', hang_hoa_id: 'a', bac: [{ tien_tu: 0, sl_tu: 2, kieu: 'phan_tram', muc: 50, qua: ['a'], so_luong: 3 }] })]; // biome-ignore format: gọn
    expect(giamTheoDong([dong('a', 2, 100), dong('a', 2, 100)], ba).map((x) => x.giam)).toEqual([100, 0]);
  });
  it('hai chương trình cùng giảm một món: lấy cái lợi nhất dù đứng trước hay sau, bằng nhau thì lấy cái trước', () => {
    const k = (ten: string, muc: number) => km({ id: ten, ten, hinh_thuc: 'giam_hang', pham_vi: 'hang', hang_hoa_id: 'a', bac: [{ tien_tu: 0, sl_tu: 1, kieu: 'phan_tram', muc, qua: ['b'] }] }); // biome-ignore format: gọn
    const ds = [dong('a', 1, 100), dong('b', 1, 100)];
    expect([[k('it', 10), k('nhieu', 50)], [k('nhieu', 50), k('it', 10)], [k('truoc', 10), k('sau', 10)]].map((x) => giamTheoDong(ds, x)[1])).toEqual([{ giam: 50, ten: 'nhieu' }, { giam: 50, ten: 'nhieu' }, { giam: 10, ten: 'truoc' }]); // biome-ignore format: gọn
  });
  it('gợi ý món được mua thêm với giá giảm: chỉ khi đủ điều kiện và món đó chưa có trong giỏ', () => {
    const k = km({ hinh_thuc: 'giam_hang', pham_vi: 'hang', hang_hoa_id: 'a', bac: [{ tien_tu: 0, sl_tu: 2, kieu: 'phan_tram', muc: 50, qua: ['b', 'c'], so_luong: 1, lap: true }] }); // biome-ignore format: gọn
    const goi = (ds: DongKM[], kms = [k]) => duocMuaKem(kms, ds).map((x) => [x.km.id, x.bac.qua, x.so]);
    const co = [['1', ['b', 'c'], 2]];
    expect(goi([dong('a', 4, 100)])).toEqual(co);
    expect(goi([dong('a', 1, 100)])).toEqual([]);
    expect(goi([dong('a', 4, 100), dong('c', 1, 60)])).toEqual([]);
    expect(goi([dong('a', 4, 100), dong('c', 1, 60, { qua: true })])).toEqual(co); // đang là hàng tặng thì vẫn gợi ý
    expect(goi([dong('a', 4, 100), dong('la', 1, 60, { dv: undefined })])).toEqual(co);
    expect(goi([dong('a', 4, 100)], [{ ...k, hinh_thuc: 'tang_hang' }])).toEqual([]);
  });
  it('khung giờ và khoảng ngày: đúng phút đầu, phút cuối, ngày đầu, ngày cuối; thiếu một đầu giờ thì coi như cả ngày', () => {
    const l = (o: Partial<KhuyenMai>, s: string) => dungLich(km(o), luc(s));
    const ky = { gio_tu: '08:00:00', gio_den: '10:00:00', tu_ngay: '2026-12-25', den_ngay: '2026-12-26' };
    expect(['24', '25', '26', '27'].map((n) => l(ky, `2026-12-${n}T09:00`))).toEqual([false, true, true, false]);
    expect(['07:59', '08:00', '10:00', '10:01'].map((g) => l(ky, `2026-12-25T${g}`))).toEqual([false, true, true, false]);
    expect(['09:00', '10:00'].map((g) => l({ gio_tu: '09:00', gio_den: '09:00' }, `2026-12-25T${g}`))).toEqual([true, false]);
    const dem = { gio_tu: '22:00', gio_den: '02:00', ngay: [26] };
    expect(['2026-12-27T02:00', '2026-12-26T02:00', '2026-12-26T22:00'].map((s) => l(dem, s))).toEqual([true, false, true]);
    expect([l({ gio_tu: '22:00', gio_den: null }, '2026-12-25T09:00'), l({ gio_tu: null, gio_den: '02:00' }, '2026-12-25T09:00')]).toEqual([
      true,
      true,
    ]);
    // Chương trình cả ngày: máy quầy mở từ hôm trước vẫn giữ danh sách cũ, nên ngày phải so ở đây.
    const caNgay = { tu_ngay: '2026-12-25', den_ngay: '2026-12-26' };
    expect(['24T23:59', '25T00:00', '26T23:59', '27T00:00'].map((s) => l(caNgay, `2026-12-${s}`))).toEqual([false, true, true, false]);
    expect([l({ tu_ngay: '2026-12-25' }, '2026-12-24T09:00'), l({ den_ngay: '2026-12-25' }, '2026-12-26T09:00')]).toEqual([false, false]);
  });
});
