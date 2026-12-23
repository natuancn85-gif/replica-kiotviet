// Khuyến mại nhiều hình thức và đợt voucher: từng ô lưu lại được, từng luật tính bằng tay, hủy và sửa thì sổ vẫn khớp.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import {
  chiaVoucher,
  type DongKM,
  dungLich,
  dungSinhNhat,
  duocTang,
  giamTheoDong,
  giamTheoHoaDon,
  type KhuyenMai,
  locKm,
} from '../shared/khuyen-mai.ts';
import { dung, HUY, homNay, khoa, kiemSo, type May, type Nguoi, taoHang, tm, ton } from './giup.ts';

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
});

let m: May;
let chu: Nguoi;
let thuNgan: Nguoi;
let chuB: Nguoi;
const cho = <T>(ds: T[], hop: (x: T) => boolean) => ds.find(hop)!;
const xem = (id: string) => chu.get(`/api/chung-tu/${id}`);
const no = async (id: string) => (await chu.get(`/api/doi-tac/${id}/so-no`)).doi_tac.no as number;
const hd = (d: object[], o: object = {}) => ({ khoa_lap: khoa(), dong: d, ...o });
const d1 = (h: { dv: string }, so_luong: number, don_gia: number, o: object = {}) => ({ don_vi_id: h.dv, so_luong, don_gia, ...o });
const qua = (h: { dv: string }, so_luong: number, gia: number, id: string) => d1(h, so_luong, gia, { giam_gia: so_luong * gia, qua_km_id: id });
const taoKm = (o: object) => chu.post('/api/khuyen-mai', { ten: 'Thử', pham_vi: 'hoa_don', tu_ngay: homNay(), den_ngay: homNay(), ...o });
const dung1 = async (id: string) => {
  const k = cho<Record<string, unknown>>((await chu.get('/api/khuyen-mai')).dong, (x) => x.id === id);
  await chu.put(`/api/khuyen-mai/${id}`, { ...k, muc: Number(k.muc), sl_tu: Number(k.sl_tu), hoat_dong: false });
};
const taoDot = (o: object = {}) => chu.post('/api/voucher/dot', { ten: 'Đợt thử', giam: 10_000, den_ngay: homNay(), so_luong: 3, ...o });
const khachMoi = (ten: string, o: object = {}) => chu.post('/api/doi-tac', { loai: 'khach', ten, ...o }).then((r) => r.id as string);
const vc = async (ma: string) => (await m.db.q('select *, den_ngay::text from voucher where ma = $1', [ma]))[0]!;
const lai = async () => {
  const r = await chu.get(`/api/bao-cao/tai-chinh?tu=${homNay()}&den=${homNay()}`);
  return { thuKhac: r.thu_khac ?? r.tong?.thu_khac, r };
};

describe('chạy thật qua máy chủ', () => {
  let a: Awaited<ReturnType<typeof taoHang>>;
  let b: Awaited<ReturnType<typeof taoHang>>;
  beforeAll(async () => {
    m = await dung();
    await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'chu'`, [m.b]);
    [chu, thuNgan, chuB] = [await m.vao('chu'), await m.vao('thungan'), await m.vao('chu', m.b)];
    a = await taoHang(chu, 'Dầu gội', { gia_ban: 100_000, ton_dau: 1000, gia_von_dau: 60_000 });
    b = await taoHang(chu, 'Khăn mặt', { gia_ban: 20_000, ton_dau: 1000, gia_von_dau: 8_000 });
  });
  afterAll(async () => {
    await kiemSo(m.db);
    expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
    await m.don();
  });

  it('mọi ô của chương trình lưu lại được, mã tự đặt hoặc tự tăng, có người tạo', async () => {
    await chu.post('/api/nhom-khach', { ten: 'Thân thiết' });
    const [tn] = await m.db.q(`select id from nguoi_dung where ten_dang_nhap = 'thungan'`);
    const o = { ma: 'tet-01', ghi_chu: 'In trên tờ rơi', pham_vi: 'hang', hang_hoa_id: a.id, hinh_thuc: 'tang_hang', bac: [{ sl_tu: 2, qua: [b.dv], so_luong: 1, lap: false }, { sl_tu: 5, qua: [b.dv, a.dv], so_luong: 2, lap: true }], kem_tien_tu: 50_000, thang: [1, 12], ngay: [1, 31], thu: [0, 6], gio_tu: '22:00', gio_den: '02:00', sinh_nhat: 'tuan', so_lan_khach: 2, nhom_khach: ['Thân thiết'], nguoi_ban_ids: [tn!.id] }; // biome-ignore format: gọn
    const { id } = await taoKm(o);
    const k = cho<any>((await chu.get('/api/khuyen-mai')).dong, (x) => x.id === id);
    expect(k).toMatchObject({ ...o, ma: 'TET-01', nguoi_tao: 'chu', bac: [{ sl_tu: 2, tien_tu: 0, qua: [b.dv] }, { sl_tu: 5, so_luong: 2, lap: true }] }); // biome-ignore format: gọn
    expect(k.mon.map((x: { ten: string }) => x.ten)).toEqual(['Dầu gội', 'Khăn mặt']);
    expect(k.nguoi_ban).toEqual([{ id: tn!.id, ten: 'thungan' }]);
    expect((await chu.thu('POST', '/api/khuyen-mai', { ten: 'Trùng', pham_vi: 'hoa_don', muc: 5, tu_ngay: homNay(), den_ngay: homNay(), ma: 'TET-01' })).status).toBe(409); // biome-ignore format: gọn
    const { id: id2 } = await taoKm({ muc: 1, tien_tu: 1e11 });
    expect(cho<any>((await chu.get('/api/khuyen-mai')).dong, (x) => x.id === id2)).toMatchObject({ hinh_thuc: 'giam', bac: [], ma: expect.stringMatching(/^KM\d{6}$/) }); // biome-ignore format: gọn
    // Đổi tên nhóm khách thì chương trình đi theo; xóa nhóm thì không ai lọt vào thêm.
    const [n] = await m.db.q(`select id from nhom_khach where ten = 'Thân thiết'`);
    await chu.put(`/api/nhom-khach/${n!.id}`, { ten: 'Khách quen', giam: 0 });
    expect(cho<any>((await chu.get('/api/khuyen-mai')).dong, (x) => x.id === id).nhom_khach).toEqual(['Khách quen']);
    await dung1(id);
    await dung1(id2);
  });
  it('ô sai thì báo rõ, không lỗi máy chủ', async () => {
    const thu = async (o: object) => {
      const r = await chu.thu('POST', '/api/khuyen-mai', { ten: 'Sai', pham_vi: 'hoa_don', tu_ngay: homNay(), den_ngay: homNay(), ...o });
      return [r.status, r.body.loi];
    };
    const mon = { hinh_thuc: 'tang_hang', bac: [{ tien_tu: 1, qua: [khoa()] }] };
    expect(await thu({ muc: 0 })).toEqual([400, 'Mức giảm phải lớn hơn 0']);
    expect(await thu({ hinh_thuc: 'tang_hang' })).toEqual([400, 'Chưa nhập điều kiện và phần được hưởng']);
    expect(
      await thu({
        bac: [
          { tien_tu: 5, muc: 1 },
          { tien_tu: 5, muc: 2 },
        ],
      }),
    ).toEqual([400, 'Mức 2: điều kiện phải cao hơn mức trước']);
    expect(await thu({ hinh_thuc: 'tang_hang', bac: [{ tien_tu: 5 }] })).toEqual([400, 'Chưa chọn hàng được tặng']);
    expect(await thu({ hinh_thuc: 'tang_voucher', bac: [{ tien_tu: 5 }] })).toEqual([400, 'Chưa chọn đợt voucher để tặng']);
    expect((await thu(mon))[0]).toBe(400);
    expect((await thu({ muc: 5, gio_tu: '09:00' }))[0]).toBe(400);
    expect((await thu({ muc: 5, thu: [7] }))[0]).toBe(400);
    expect((await thu({ muc: 5, nhom_khach: ['Không có'] }))[0]).toBe(400);
  });

  it('tặng hàng: dòng 0 đồng, trừ kho theo giá vốn, thu ngân nhận được, tặng quá hay sai món thì chặn', async () => {
    const { id } = await taoKm({ ten: 'Mua 2 tặng khăn', pham_vi: 'hang', hang_hoa_id: a.id, hinh_thuc: 'tang_hang', bac: [{ sl_tu: 2, qua: [b.dv], so_luong: 1 }] }); // biome-ignore format: gọn
    const truoc = await ton(chu, b.id);
    const x = await thuNgan.post('/api/ban-hang', hd([d1(a, 2, 100_000), qua(b, 1, 20_000, id)], { thanh_toan: tm(200_000) }));
    const p = await xem(x.id);
    expect([p.tong, p.tien_hang, p.khuyen_mai]).toEqual([200_000, 200_000, 'Mua 2 tặng khăn']);
    expect(p.dong[1]).toMatchObject({ thanh_tien: 0, giam_gia: 20_000, giam_phan_bo: 0, qua_km_id: id, gia_tri_von: '8000.0000' });
    expect((await ton(chu, b.id))[0]).toBe(truoc[0]! - 1);
    expect(await m.db.q('select khuyen_mai_id, giam from chung_tu_khuyen_mai where chung_tu_id = $1', [x.id])).toEqual([{ khuyen_mai_id: id, giam: 20_000 }]); // biome-ignore format: gọn
    const sai = async (d: object[], tong: number) => (await thuNgan.thu('POST', '/api/ban-hang', hd(d, { thanh_toan: tm(tong) }))).status;
    expect(await sai([d1(a, 1, 100_000), qua(b, 1, 20_000, id)], 100_000)).toBe(409); // chưa đủ điều kiện
    expect(await sai([d1(a, 2, 100_000), qua(b, 2, 20_000, id)], 200_000)).toBe(409); // quá số được tặng
    expect(await sai([d1(a, 2, 100_000), qua(b, 1, 20_000, id), qua(b, 1, 20_000, id)], 200_000)).toBe(409);
    expect(await sai([d1(a, 2, 100_000), qua(a, 1, 100_000, id)], 200_000)).toBe(409); // sai món
    expect(await sai([d1(a, 2, 100_000), qua(b, 1, 20_000, khoa())], 200_000)).toBe(409); // chương trình lạ
    expect(await sai([d1(a, 2, 100_000), { ...qua(b, 1, 20_000, id), giam_gia: 19_000 }], 201_000)).toBe(400);
    expect(await sai([d1(a, 2, 100_000), d1(b, 1, 20_000, { giam_gia: 20_000 })], 200_000)).toBe(403); // không ghi là hàng tặng thì là giảm giá

    // Trả món tặng: không hoàn đồng nào, kho cộng lại đúng giá vốn.
    const t = await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: x.id, dong: [{ dong_goc_id: p.dong[1].id, so_luong: 1 }] });
    expect([(await xem(t.id)).tong, await ton(chu, b.id)]).toEqual([0, truoc]);

    // Hết chương trình: hóa đơn mới không tặng được, hóa đơn cũ sửa vẫn giữ quà nếu còn đủ điều kiện.
    const y = await chu.post('/api/ban-hang', hd([d1(a, 2, 100_000), qua(b, 1, 20_000, id)], { thanh_toan: tm(200_000) }));
    await dung1(id);
    expect(await sai([d1(a, 2, 100_000), qua(b, 1, 20_000, id)], 200_000)).toBe(409);
    expect((await chu.get(`/api/khuyen-mai/cua-khach?sua=${y.id}`)).giu.map((k: { id: string }) => k.id)).toEqual([id]);
    const sua = (d: object[], tong: number, cu: string) => chu.thu('POST', '/api/ban-hang', hd(d, { thay_cho_id: cu, thanh_toan: tm(tong) }));
    expect((await sua([d1(a, 1, 100_000), qua(b, 1, 20_000, id)], 100_000, y.id)).status).toBe(409);
    const z = await sua([d1(a, 3, 100_000), qua(b, 1, 20_000, id)], 300_000, y.id);
    expect(z.status).toBe(200);
    await chu.post(`/api/chung-tu/${z.body.id}/huy`, HUY);
    expect(await ton(chu, b.id)).toEqual(truoc);
  });

  it('bán lúc mất mạng: quà đúng chương trình thì nhận, không đúng nữa thì phải người có quyền giảm giá gửi', async () => {
    const { id } = await taoKm({ ten: 'Tặng lúc mất mạng', hinh_thuc: 'tang_hang', bac: [{ tien_tu: 100_000, qua: [b.dv] }] });
    const gui = (n: Nguoi) => n.thu('POST', '/api/ban-hang', hd([d1(a, 1, 100_000), qua(b, 1, 20_000, id)], { thanh_toan: tm(100_000), mat_mang_luc: new Date().toISOString() })); // biome-ignore format: gọn
    expect((await gui(thuNgan)).status).toBe(200);
    await dung1(id);
    expect([(await gui(thuNgan)).status, (await gui(chu)).status]).toEqual([403, 200]);
  });

  it('giảm hàng kèm và hóa đơn cùng lúc đủ tiền: thu ngân bán đúng mức thì được, quá mức thì chặn', async () => {
    const { id } = await taoKm({ ten: 'Kèm khăn nửa giá', pham_vi: 'hang', hang_hoa_id: a.id, hinh_thuc: 'giam_hang', kem_tien_tu: 240_000, bac: [{ sl_tu: 2, kieu: 'phan_tram', muc: 50, qua: [b.dv], so_luong: 1 }] }); // biome-ignore format: gọn
    const ban = (sl: number, giam: number) => thuNgan.thu('POST', '/api/ban-hang', hd([d1(a, 2, 100_000), d1(b, sl, 20_000, { giam_gia: giam })], { thanh_toan: tm(200_000 + sl * 20_000 - giam) })); // biome-ignore format: gọn
    expect([(await ban(1, 10_000)).status, (await ban(2, 10_001)).status, (await ban(2, 10_000)).status]).toEqual([403, 403, 200]);
    await dung1(id);
  });

  it('chỉ dành cho nhóm khách, ngày sinh, người bán, số lần mỗi khách', async () => {
    await chu.post('/api/nhom-khach', { ten: 'Vàng' });
    const [vang, thuong] = [await khachMoi('Khách vàng', { nhom: 'Khách quen', nhom_phu: ['Vàng'], ngay_sinh: `1990-${homNay().slice(5)}` }), await khachMoi('Khách thường')]; // biome-ignore format: gọn
    const ban = async (khach: string | null, giam: number, o: object = {}) =>
      thuNgan.thu('POST', '/api/ban-hang', hd([d1(a, 1, 100_000)], { khach_id: khach, giam_gia: giam, thanh_toan: tm(100_000 - giam), ...o }));
    for (const dk of [{ nhom_khach: ['Vàng'] }, { sinh_nhat: 'ngay' }, { sinh_nhat: 'tuan' }, { sinh_nhat: 'thang' }]) {
      const { id } = await taoKm({ ten: 'Riêng', muc: 10, ...dk });
      expect((await chu.get(`/api/khuyen-mai/cua-khach?khach=${vang}`)).duoc, JSON.stringify(dk)).toEqual([id]);
      expect((await chu.get(`/api/khuyen-mai/cua-khach?khach=${thuong}`)).duoc).toEqual([]);
      expect([(await ban(vang, 10_000)).status, (await ban(thuong, 10_000)).status, (await ban(null, 10_000)).status]).toEqual([200, 403, 403]);
      await dung1(id);
    }
    expect(JSON.stringify(await thuNgan.get(`/api/khuyen-mai/cua-khach?khach=${vang}`))).not.toContain('1990');
    const [tn2] = await m.db.q(`select id from nguoi_dung where ten_dang_nhap = 'thungan2'`);
    const rieng = await taoKm({ ten: 'Của thungan2', muc: 10, nguoi_ban_ids: [tn2!.id] });
    expect([(await ban(null, 10_000)).status, (await ban(null, 10_000, { nguoi_ban_id: tn2!.id })).status]).toEqual([403, 200]);
    await dung1(rieng.id);

    const lan = await taoKm({ ten: 'Hai lần', muc: 10, so_lan_khach: 2 });
    const x = await ban(thuong, 10_000);
    expect([x.status, (await ban(thuong, 10_000)).status, (await ban(thuong, 10_000)).status]).toEqual([200, 200, 403]);
    // Sửa hóa đơn đã dùng lượt thì không tính thêm lượt; hủy thì trả lại lượt.
    expect((await chu.get(`/api/khuyen-mai/cua-khach?khach=${thuong}&sua=${x.body.id}`)).duoc).toEqual([lan.id]);
    await chu.post(`/api/chung-tu/${x.body.id}/huy`, HUY);
    expect((await ban(thuong, 10_000)).status).toBe(200);
    expect((await ban(null, 10_000)).status).toBe(403);
    await dung1(lan.id);
    // Khách của chi nhánh khác thì không tra được.
    await taoKm({ ten: 'Có điều kiện khách', muc: 1, tien_tu: 1e11, nhom_khach: ['Vàng'] });
    expect((await chuB.thu('GET', `/api/khuyen-mai/cua-khach?khach=${vang}`)).status).toBe(404);
  });

  it('khung giờ: ngoài giờ thì máy chủ không cho áp', async () => {
    const gio = (lech: number) => new Date(Date.now() + 7 * 3600_000 + lech * 60_000).toISOString().slice(11, 16);
    const { id } = await taoKm({ ten: 'Giờ vàng', muc: 10, gio_tu: gio(60), gio_den: gio(120), tu_ngay: '2020-01-01', den_ngay: '2099-01-01' });
    const ban = () => thuNgan.thu('POST', '/api/ban-hang', hd([d1(a, 1, 100_000)], { giam_gia: 10_000, thanh_toan: tm(90_000) }));
    expect((await ban()).status).toBe(403);
    const k = cho<any>((await chu.get('/api/khuyen-mai')).dong, (x) => x.id === id);
    await chu.put(`/api/khuyen-mai/${id}`, { ...k, gio_tu: gio(-60), gio_den: gio(60) });
    expect((await ban()).status).toBe(200);
    await dung1(id);
  });

  it('đợt voucher: mọi ô lưu lại được, đếm đúng số mã, sửa đợt không đổi mã đã phát', async () => {
    const o = { ma: 'V-TET', ten: 'Tết', kieu: 'phan_tram', giam: 10, giam_toi_da: 50_000, don_tu: 100_000, tu_ngay: homNay(), den_ngay: homNay(), nhom_ids: [], hang_ids: [a.id], nhom_khach: ['Vàng'], chi_nhanh_ids: [m.a], gop: true, ghi_chu: 'Phát ở quầy' }; // biome-ignore format: gọn
    const r = await taoDot({ ...o, dau: 'TET', so_luong: 4 });
    expect(r.ma).toHaveLength(4);
    const dot = async () => (await chu.get('/api/voucher/dot?q=v-tet')).dong[0];
    expect(await dot()).toMatchObject({
      ...o,
      so_luong: 4,
      da_phat: 0,
      da_dung: 0,
      con_lai: 4,
      nguoi_tao: 'chu',
      hang: [{ id: a.id, ten: 'Dầu gội' }],
    });
    const vang = (await chu.get('/api/doi-tac?loai=khach&q=vàng')).dong[0].id;
    const thuong = (await chu.get('/api/doi-tac?loai=khach&q=thường')).dong[0].id;
    expect((await chu.thu('POST', '/api/voucher/phat-hanh', { dot_id: r.id, khach_id: thuong })).body.loi).toContain('Vàng');
    const p = await chu.post('/api/voucher/phat-hanh', { dot_id: r.id, khach_id: vang });
    await chu.post(`/api/voucher/dot/${r.id}/them-ma`, { so_luong: 2 });
    expect(await dot()).toMatchObject({ so_luong: 6, da_phat: 1, con_lai: 5 });
    await chu.put(`/api/voucher/dot/${r.id}`, { ...o, giam: 20, ghi_chu: 'Sửa' });
    expect([(await vc(p.dong[0].ma)).giam, (await vc(r.ma.find((x: string) => x !== p.dong[0].ma))).giam]).toEqual([10, 20]);
    const ds = await chu.get(`/api/voucher?dot=${r.id}&trang_thai=da_phat`);
    expect(ds.dong).toEqual([expect.objectContaining({ ma: p.dong[0].ma, ma_dot: 'V-TET', nguoi_mua: 'Khách vàng', nguoi_tao: 'chu', ghi_chu: 'Sửa', tu_ngay: homNay(), dot_chay: true, gia_ban: 0, phat_hanh_luc: expect.any(String), dung_luc: null })]); // biome-ignore format: gọn
    expect((await chu.get(`/api/voucher?dot=${r.id}&trang_thai=chua_phat`)).tong_so).toBe(5);
    // Chi nhánh khác thấy mã đã phát, không thấy phát cho ai.
    expect((await chuB.get(`/api/voucher?dot=${r.id}&trang_thai=da_phat`)).dong[0]).toMatchObject({ nguoi_mua: null, co_khach: true });
    expect((await thuNgan.thu('GET', '/api/voucher/dot')).status).toBe(403);

    // Điều kiện lúc dùng.
    const ma = p.dong[0].ma;
    const tra = (n: Nguoi, k?: string) => n.thu('GET', `/api/voucher/tra?ma=${ma}${k ? `&khach=${k}` : ''}`);
    expect((await tra(thuNgan, vang)).body).toMatchObject({ ma, gop: true, dot: 'Tết', hang_ids: [a.id], nhom_ids: [] });
    expect([(await tra(thuNgan, thuong)).status, (await tra(thuNgan)).status, (await tra(chuB, vang)).status]).toEqual([409, 409, 409]);
    const ban = (d: object[], o2: object) => chu.thu('POST', '/api/ban-hang', hd(d, { voucher: ma, khach_id: vang, ...o2 }));
    expect((await ban([d1(b, 10, 20_000)], { giam_gia: 20_000, thanh_toan: tm(180_000) })).body.loi).toContain('hàng được chọn');
    const x = await ban([d1(a, 1, 100_000), d1(b, 5, 20_000)], { giam_gia: 20_000, thanh_toan: tm(180_000) });
    expect(x.status).toBe(200);
    expect((await xem(x.body.id)).voucher_ds).toEqual([expect.objectContaining({ ma, giam_that: 20_000 })]);
    expect((await chu.get(`/api/voucher?q=${ma}`)).dong[0]).toMatchObject({ dung_luc: expect.any(String), ma_hoa_don: x.body.ma, da_het: true });
    // Ngừng đợt: hóa đơn cũ sửa vẫn giữ voucher, mã khác không dùng được.
    await chu.put(`/api/voucher/dot/${r.id}`, { ...o, hoat_dong: false });
    const y = await ban([d1(a, 2, 100_000)], { giam_gia: 20_000, thanh_toan: tm(180_000), thay_cho_id: x.body.id });
    expect(y.status).toBe(200);
    const khac = r.ma.find((v: string) => v !== ma);
    expect((await chu.thu('GET', `/api/voucher/tra?ma=${khac}&khach=${vang}`)).body.loi).toContain('đã ngừng');
    await chu.post(`/api/chung-tu/${y.body.id}/huy`, HUY);
    expect((await vc(ma)).chung_tu_id).toBeNull();
  });

  it('nhóm hàng của đợt tính cả nhóm con; hạn tính theo ngày phát hành', async () => {
    const cha = await chu.post('/api/nhom-hang', { ten: 'Mỹ phẩm' });
    const con = await chu.post('/api/nhom-hang', { ten: 'Son', cha_id: cha.id });
    const son = await taoHang(chu, 'Son môi', { gia_ban: 50_000, ton_dau: 50, gia_von_dau: 20_000, nhom_id: con.id });
    const r = await taoDot({ ten: 'Bảy ngày', den_ngay: null, hieu_luc_ngay: 7, nhom_ids: [cha.id], so_luong: 1 });
    expect((await chu.get(`/api/voucher?dot=${r.id}`)).dong[0]).toMatchObject({ den_ngay: null, hieu_luc_ngay: 7 });
    expect((await chu.thu('GET', `/api/voucher/tra?ma=${r.ma[0]}`)).body.loi).toContain('chưa phát hành');
    const k = await khachMoi('Khách son');
    const p = await chu.post('/api/voucher/phat-hanh', { dot_id: r.id, khach_id: k });
    expect(p.dong[0].den_ngay).toBe(new Date(Date.now() + 7 * 3600_000 + 7 * 86400_000).toISOString().slice(0, 10));
    const ban = (h: { dv: string }, gia: number) => chu.thu('POST', '/api/ban-hang', hd([d1(h, 1, gia)], { voucher: p.dong[0].ma, giam_gia: 10_000, thanh_toan: tm(gia - 10_000) })); // biome-ignore format: gọn
    expect([(await ban(a, 100_000)).status, (await ban(son, 50_000)).status]).toEqual([409, 200]);
    expect((await chu.thu('POST', '/api/voucher/phat-hanh', { dot_id: r.id, khach_id: k })).body.loi).toContain('chỉ còn 0 mã');
  });

  it('bán voucher: tiền vào quỹ và thu nhập khác, dùng thì doanh thu giảm, hủy thì trả tiền; lợi nhuận chỉ tính một lần', async () => {
    const quy = async () => (await chu.get(`/api/so-quy?tu=${homNay()}&den=${homNay()}`)).tong.ton as number;
    const k = await khachMoi('Người mua voucher');
    const r = await taoDot({ ten: 'Bán lẻ', giam: 100_000, so_luong: 5 });
    const [q0, l0] = [await quy(), await lai()];
    const p = await chu.post('/api/voucher/phat-hanh', { dot_id: r.id, so_luong: 2, khach_id: k, gia_ban: 80_000 });
    expect((await quy()) - q0).toBe(160_000);
    const l1 = await lai();
    expect(l1.thuKhac - l0.thuKhac).toBe(160_000);
    const [ph] = (await chu.get('/api/so-quy?loai=ban_voucher')).dong;
    expect(ph).toMatchObject({ ma: p.phieu, so_tien: 160_000, chieu: 'thu' });
    expect((await chu.thu('POST', `/api/so-quy/${ph.id}/huy`, HUY)).body.loi).toContain('Voucher');
    const id = async (ma: string) => (await vc(ma)).id as string;

    // Hủy cả lần bán: tiền về như cũ, mã không dùng được nữa.
    await chu.post(`/api/voucher/${await id(p.dong[0].ma)}/huy`);
    expect([await quy(), (await lai()).thuKhac]).toEqual([q0, l0.thuKhac]);
    expect((await chu.thu('GET', `/api/voucher/tra?ma=${p.dong[1].ma}`)).status).toBe(404);
    expect((await chu.get(`/api/voucher?dot=${r.id}`)).tong.gia_ban).toBe(0);

    // Bán 80.000, khách dùng trả hết hóa đơn 100.000 giá vốn 60.000: cửa hàng lãi đúng 20.000.
    const p2 = await chu.post('/api/voucher/phat-hanh', { dot_id: r.id, so_luong: 1, khach_id: k, gia_ban: 80_000 });
    const x = await chu.post('/api/ban-hang', hd([d1(a, 1, 100_000)], { voucher: p2.dong[0].ma, giam_gia: 100_000 }));
    const l2 = await lai();
    const loi = (l: typeof l0) => l.r.loi_nhuan ?? l.r.tong?.loi_nhuan ?? l.r.loi_nhuan_rong;
    expect(loi(l2) - loi(l0)).toBe(20_000);
    expect((await quy()) - q0).toBe(80_000);
    expect((await chu.thu('POST', `/api/voucher/${await id(p2.dong[0].ma)}/huy`)).status).toBe(409);
    await chu.post(`/api/chung-tu/${x.id}/huy`, HUY);
    await chu.post(`/api/voucher/${await id(p2.dong[0].ma)}/huy`);
    expect(await quy()).toBe(q0);
    // Tặng không chọn khách thì không được; khách lẻ thì mua được.
    expect((await chu.thu('POST', '/api/voucher/phat-hanh', { dot_id: r.id })).status).toBe(409);
    expect((await chu.post('/api/voucher/phat-hanh', { dot_id: r.id, gia_ban: 1000 })).phieu).toMatch(/^PT/);
  });

  it('gộp nhiều voucher: chỉ khi mọi đợt cho gộp, không quá tiền phải trả, hủy thì nhả hết', async () => {
    const [g, r] = [await taoDot({ ten: 'Gộp', giam: 60_000, gop: true, so_luong: 3 }), await taoDot({ ten: 'Riêng', giam: 5_000, so_luong: 1 })];
    await chu.post('/api/voucher', { so_luong: 1, giam: 5_000, den_ngay: homNay(), ma: 'CUKHONGDOT' });
    const ban = (ds: string[], giam: number, o: object = {}) => thuNgan.thu('POST', '/api/ban-hang', hd([d1(a, 1, 100_000)], { voucher: ds[0], voucher_them: ds.slice(1), giam_gia: giam, thanh_toan: tm(100_000 - giam), ...o })); // biome-ignore format: gọn
    expect((await ban([g.ma[0], r.ma[0]], 65_000)).body.loi).toContain('không dùng chung');
    expect((await ban([g.ma[0], 'CUKHONGDOT'], 65_000)).body.loi).toContain('không dùng chung');
    const x = await ban([g.ma[0], g.ma[1]], 100_000);
    expect(x.status).toBe(200);
    const p = await xem(x.body.id);
    expect([p.tong, p.voucher, p.voucher_ds.map((v: { giam_that: number }) => v.giam_that)]).toEqual([0, null, [60_000, 40_000]]);
    expect((await ban([g.ma[1]], 60_000)).status).toBe(409);
    const y = await chu.post('/api/ban-hang', hd([d1(a, 2, 100_000)], { voucher: g.ma[1], voucher_them: [g.ma[0]], giam_gia: 120_000, thanh_toan: tm(80_000), thay_cho_id: x.body.id })); // biome-ignore format: gọn
    await chu.post(`/api/chung-tu/${y.id}/huy`, HUY);
    expect([(await vc(g.ma[0])).chung_tu_id, (await vc(g.ma[1])).chung_tu_id]).toEqual([null, null]);
    // Nhập một mã hai lần thì chỉ tính một.
    expect((await ban([g.ma[2], g.ma[2].toLowerCase()], 60_001)).status).toBe(403);
    const mot = await ban([g.ma[2]], 60_000);
    expect((await xem(mot.body.id)).voucher).toMatchObject({ ma: g.ma[2] });
  });

  it('tặng voucher kèm hóa đơn: phát cho khách, sửa giữ mã, hủy thì ngừng, đã dùng thì không hủy được', async () => {
    const dot = await taoDot({ ten: 'Quà lần sau', giam: 30_000, so_luong: 2 });
    const { id } = await taoKm({ ten: 'Mua 200 tặng voucher', hinh_thuc: 'tang_voucher', bac: [{ tien_tu: 200_000, dot_id: dot.id }] });
    expect(cho<any>(await chu.get('/api/khuyen-mai/dang-chay'), (x) => x.id === id).dot).toEqual([{ id: dot.id, ten: 'Quà lần sau' }]);
    const k = await khachMoi('Khách được tặng');
    const ban = (sl: number, o: object = {}) =>
      chu.thu('POST', '/api/ban-hang', hd([d1(a, sl, 100_000)], { khach_id: k, thanh_toan: tm(sl * 100_000), ...o }));
    expect((await ban(1)).body.voucher_tang).toBeUndefined();
    expect((await ban(2, { khach_id: null })).body.voucher_tang).toBeUndefined();
    const x = (await ban(2)).body;
    const ma = x.voucher_tang[0].ma as string;
    expect(x.voucher_tang).toEqual([{ ma, ten: 'Quà lần sau', den_ngay: homNay() }]);
    const p = await xem(x.id);
    expect([p.khuyen_mai, p.voucher_tang[0]]).toEqual([`Tặng voucher ${ma}`, expect.objectContaining({ ma, da_dung: false, hoat_dong: true })]);
    expect((await chu.get(`/api/voucher?khach=${k}`)).dong[0]).toMatchObject({ ma, nguoi_mua: 'Khách được tặng', tang_kem: x.ma });
    // Sửa mà vẫn đủ điều kiện: đúng mã cũ.
    const y = (await ban(3, { thay_cho_id: x.id })).body;
    expect(y.voucher_tang[0].ma).toBe(ma);
    // Khách dùng mã ở hóa đơn khác.
    const z = await ban(1, { voucher: ma, giam_gia: 30_000, thanh_toan: tm(70_000) });
    expect(z.status).toBe(200);
    expect((await chu.thu('POST', `/api/chung-tu/${y.id}/huy`, HUY)).body.loi).toContain(z.body.ma);
    expect((await ban(1, { thay_cho_id: y.id })).body.loi).toContain(ma);
    expect((await ban(2, { thay_cho_id: y.id })).status).toBe(200); // còn đủ điều kiện thì sửa được
    await chu.post(`/api/chung-tu/${z.body.id}/huy`, HUY);
    const [cuoi] = await m.db.q('select tang_cho_id as id from voucher where ma = $1', [ma]);
    await chu.post(`/api/chung-tu/${cuoi!.id}/huy`, HUY);
    expect((await vc(ma)).hoat_dong).toBe(false);
    // Hết mã thì vẫn bán, có báo.
    expect((await ban(2)).body.voucher_tang).toHaveLength(1);
    expect((await ban(2)).body).toMatchObject({ voucher_tang: [], dot_het: ['Quà lần sau'] });
    await dung1(id);
  });

  it('hàng tặng và voucher không làm sai nợ và điểm', async () => {
    await chu.put('/api/thiet-lap', { diem_muc: 1000 });
    const k = await khachMoi('Khách tích điểm');
    const { id } = await taoKm({ ten: 'Tặng khăn', hinh_thuc: 'tang_hang', bac: [{ tien_tu: 100_000, qua: [b.dv] }] });
    await chu.post('/api/ban-hang', hd([d1(a, 1, 100_000), qua(b, 1, 20_000, id)], { khach_id: k, thanh_toan: tm(40_000) }));
    const [d] = await m.db.q('select diem from doi_tac where id = $1', [k]);
    expect([await no(k), d!.diem]).toEqual([60_000, 100]);
    await dung1(id);
  });
});
