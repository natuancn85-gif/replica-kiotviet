// Các báo cáo mới: số ở báo cáo này phải bằng số ở báo cáo kia trong cùng kỳ, kể cả khi có hủy, trả, sửa, bán âm, combo, hàng tặng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cacKy } from '../server/bao-cao.ts';
import { doiSoat } from '../server/doi-soat.ts';
import { chiaKhach, xepKhach } from '../server/phan-tich-khach.ts';
import { LOAI_NHAP, LOAI_XUAT } from '../shared/kieu.ts';
import { dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm } from './giup.ts';

let m: May;
let chu: Nguoi;
let thuNgan: Nguoi;
let ketoan: Nguoi;
const NAY = homNay();
const lui = (n: number) => new Date(Date.parse(NAY) - n * 86_400_000).toISOString().slice(0, 10);
const TRUOC = lui(10);
const KY = `tu=${NAY}&den=${NAY}`;
const KY_CU = `tu=${lui(20)}&den=${lui(1)}`;
const MOI_KY = `tu=${lui(20)}&den=${NAY}`;
type Hang = Awaited<ReturnType<typeof taoHang>>;
const h = {} as Record<'a' | 'xanh' | 'b' | 'combo' | 'tang' | 'sx' | 'dv', Hang>;
const n = {} as Record<'k1' | 'k2' | 'k3' | 'n1' | 'n2' | 'bg' | 'cha' | 'con' | 'thungan' | 'chu', string>;
const p = {} as Record<string, string>;
const goc = async (id: string, i = 0) => (await chu.get(`/api/chung-tu/${id}`)).dong[i].id as string;
const bc = (duong: string, q = '', ky = KY, ai = chu) => ai.get(`/api/bao-cao/${duong}?${ky}&${q}`);
const cong = (ds: any[], o: string) => ds.reduce((s, d) => s + Number(d[o]), 0);
const ten = (r: { dong: { ten: string }[] }) => r.dong.map((d) => d.ten).sort();
const d = (g: Hang, so_luong: number, don_gia = 0, o: object = {}) => ({ don_vi_id: g.dv, so_luong, don_gia, ...o });
const ban = async (o: object, ai = chu) => (await ai.post('/api/ban-hang', { khoa_lap: khoa(), ...o })).id as string;
const huy = (id: string) => chu.post(`/api/chung-tu/${id}/huy`, HUY);
/** Giao một thùng của đơn đặt `p.dat`. */
const giaoMotThung = async () =>
  ban({ khach_id: n.k1, don_dat_id: p.dat, dong: [d(h.a, 0, 0, { don_vi_id: h.a.phu[0]!.id, so_luong: 1, don_gia: 110_000, dong_dat_id: await goc(p.dat!) })] }); // biome-ignore format: gọn
/** Đưa một chứng từ đã lập về mười ngày trước. */
const veTruoc = async (id: string) => {
  const luc = `${TRUOC} 10:00+07`;
  await luiNgay(m.db, 'update chung_tu set thoi_gian = $2 where id = $1', [id, luc]);
  for (const b of ['the_kho', 'so_no', 'phieu_quy']) await luiNgay(m.db, `update ${b} set thoi_gian = $2 where chung_tu_id = $1`, [id, luc]);
};

beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  thuNgan = await m.vao('thungan');
  ketoan = await m.vao('ketoan');
  await chu.put('/api/thiet-lap', { cho_ban_am: true });
  for (const [ten, id] of (await m.db.q<{ ten: string; id: string }>('select ten, id from nguoi_dung')).map((r) => [r.ten, r.id])) if (ten === 'chu' || ten === 'thungan') n[ten] = id!; // biome-ignore format: gọn
  n.cha = (await chu.post('/api/nhom-hang', { ten: 'Phân bón' })).id;
  n.con = (await chu.post('/api/nhom-hang', { ten: 'Phân lá', cha_id: n.cha })).id;
  h.a = await taoHang(chu, 'Lân đỏ', { gia_ban: 10_000, nhom_id: n.con, thuong_hieu: 'Sao', thuoc_tinh: [{ ten: 'Màu', gia_tri: 'Đỏ' }], don_vi_phu: [{ ten: 'Thùng', quy_doi: 12, gia_ban: 110_000 }] }); // biome-ignore format: gọn
  h.xanh = await taoHang(chu, 'Lân xanh', { gia_ban: 11_000, nhom_id: n.con, thuoc_tinh: [{ ten: 'Màu', gia_tri: 'Xanh' }], cung_loai: h.a.id, ton_dau: 40, gia_von_dau: 5000 }); // biome-ignore format: gọn
  h.b = await taoHang(chu, 'Bơm tay', { gia_ban: 50_000, thuong_hieu: 'Trăng' });
  h.tang = await taoHang(chu, 'Móc khóa', { ton_dau: 30, gia_von_dau: 700 });
  h.combo = await taoHang(chu, 'Bộ đôi', { loai: 'combo', gia_ban: 65_000, thanh_phan: [{ hang_hoa_id: h.a.id, so_luong: 2 }, { hang_hoa_id: h.b.id, so_luong: 1 }] }); // biome-ignore format: gọn
  h.sx = await taoHang(chu, 'Gói pha sẵn', { gia_ban: 9000, san_xuat: true, thanh_phan: [{ hang_hoa_id: h.a.id, so_luong: 2 }] });
  h.dv = await taoHang(chu, 'Công phun', { loai: 'dich_vu', gia_ban: 20_000 });
  for (const t of ['Sỉ', 'Quen']) await chu.post('/api/nhom-khach', { ten: t });
  await chu.post('/api/nhom-ncc', { ten: 'Nhà máy' });
  const dt = async (o: object) => (await chu.post('/api/doi-tac', o)).id as string;
  n.k1 = await dt({ loai: 'khach', ten: 'Bà Hoa', nhom: 'Sỉ', nhom_phu: ['Quen'], ngay_sinh: '1990-01-01', gioi_tinh: 'nu', khu_vuc: 'Vĩnh Long' });
  n.k2 = await dt({ loai: 'khach', ten: 'Ông Tám' });
  n.k3 = await dt({ loai: 'khach', ten: 'Cô Ba' });
  n.n1 = await dt({ loai: 'ncc', ten: 'Kho sông', nhom: 'Nhà máy' });
  n.n2 = await dt({ loai: 'ncc', ten: 'Kho núi' });
  n.bg = (await chu.post('/api/bang-gia', { ten: 'Giá sỉ' })).id;
  await chu.put(`/api/bang-gia/${n.bg}/gia`, { don_vi_id: h.a.dv, gia: 9000 });
  const nhap = async (o: object) => (await chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ...o })).id as string;

  // Mười ngày trước: một phiếu nhập, một hóa đơn còn nguyên, một hóa đơn và một phiếu nhập sẽ bị hủy hôm nay.
  p.nhapCu = await nhap({ ncc_id: n.n1, giam_gia: 1000, chi_phi: 500, dong: [d(h.a, 200, 6000)] });
  p.nhapHuy = await nhap({ ncc_id: n.n2, dong: [d(h.tang, 5, 900)] });
  p.cu = await ban({ khach_id: n.k1, bang_gia_id: n.bg, dong: [d(h.a, 5, 9000)] });
  p.cuHuy = await ban({ khach_id: n.k2, dong: [d(h.a, 7, 10_000), d(h.dv, 1, 20_000)], giam_gia: 3333, thanh_toan: tm(50_000) });
  p.noCu = await ban({ khach_id: n.k3, dong: [d(h.dv, 1, 20_000)] });
  for (const id of [p.nhapCu, p.nhapHuy, p.cu, p.cuHuy, p.noCu]) await veTruoc(id);

  // Hôm nay.
  await huy(p.cuHuy);
  await huy(p.nhapHuy);
  const thung = { don_vi_id: h.a.phu[0]!.id, so_luong: 2, don_gia: 110_000, giam_gia: 777 };
  p.lon = await ban({ khach_id: n.k1, bang_gia_id: n.bg, kenh: 'Zalo', giam_gia: 1111, thu_khac: 500, dong: [thung, d(h.tang, 3), d(h.xanh, 2, 11_000)], giao: { nguoi_nhan: 'A', dia_chi: 'B', phi: 0 } }); // biome-ignore format: gọn
  p.am = await ban({ dong: [d(h.b, 3, 50_000)], thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: 150_000 }] });
  p.combo = await ban({ khach_id: n.k2, dong: [d(h.combo, 1, 65_000), d(h.dv, 2, 20_000)], thanh_toan: tm(105_000) }, thuNgan);
  p.huy = await ban({ khach_id: n.k2, dong: [d(h.a, 9, 10_000)], giam_gia: 999 });
  await huy(p.huy);
  const cu = await ban({ khach_id: n.k2, dong: [d(h.a, 4, 10_000)] });
  p.sua = await ban({ khach_id: n.k2, thay_cho_id: cu, giam_gia: 2000, dong: [d(h.a, 6, 10_000)] });
  await nhap({ ncc_id: n.n2, chi_phi: 250, giam_gia: 1000, dong: [d(h.b, 10, 31_000), d(h.a, 7, 6100)] });
  p.nhap = await nhap({ ncc_id: n.n1, dong: [{ don_vi_id: h.a.phu[0]!.id, so_luong: 1, don_gia: 70_000 }] });
  await chu.post('/api/tra-nhap', { khoa_lap: khoa(), phieu_nhap_id: p.nhapCu, dong: [{ dong_goc_id: await goc(p.nhapCu), so_luong: 3 }] });
  await huy((await chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: false, ncc_id: n.n1, dong: [d(h.b, 99, 1000)] })).id);
  const tra = async (o: object) => (await chu.post('/api/tra-hang', { khoa_lap: khoa(), ...o })).id as string;
  p.tra = await tra({ hoa_don_id: p.lon, phi_tra: 300, dong: [{ dong_goc_id: await goc(p.lon), so_luong: 1 }] });
  p.traCu = await tra({ hoa_don_id: p.cu, dong: [{ dong_goc_id: await goc(p.cu), so_luong: 1 }] });
  p.traNhanh = await tra({ dong: [d(h.tang, 1, 1500)] });
  await huy(await tra({ khach_id: n.k1, dong: [d(h.a, 2, 8000)] }));
  const xuat = async (o: object) => (await chu.post('/api/xuat-huy', { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'Vỡ', ...o })).id as string;
  await xuat({ dong: [d(h.a, 4), d(h.tang, 1)] });
  await xuat({ loai_xuat: 'noi_bo', dong: [d(h.xanh, 3)] });
  await huy(await xuat({ dong: [d(h.a, 8)] }));
  for (const [g, lech] of [
    [h.tang, 2],
    [h.xanh, -1],
  ] as const) {
    const ton = Number((await chu.get(`/api/hang-hoa/${g.id}`)).ton);
    await chu.post('/api/kiem-kho', { khoa_lap: khoa(), hoan_thanh: true, dong: [d(g, ton + lech, 0, { ton_luc_dem: ton })] });
  }
  await chu.post('/api/san-xuat', { khoa_lap: khoa(), hoan_thanh: true, dong: [d(h.sx, 3)] });
  const kia = await m.vao('chu', m.b);
  const chuyen = async (ai: Nguoi, den: string, so: number) => (await ai.post('/api/chuyen-hang', { khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: den, dong: [d(h.a, so)] })).id; // biome-ignore format: gọn
  await kia.post(`/api/chuyen-hang/${await chuyen(chu, m.b, 20)}/nhan`);
  await chu.post(`/api/chuyen-hang/${await chuyen(kia, m.a, 6)}/nhan`);
  await kia.post('/api/ban-hang', { khoa_lap: khoa(), dong: [d(h.a, 1, 10_000)], thanh_toan: tm(10_000) });

  // Đơn đặt: giao dần, giao xong phần còn lại thì thôi, hủy, đơn tạm.
  const dat = async (o: object) => (await chu.post('/api/dat-hang', { khoa_lap: khoa(), ...o })).id as string;
  p.dat = await dat({ doi_tac_id: n.k1, giam_gia: 1000, dong: [{ don_vi_id: h.a.phu[0]!.id, so_luong: 2, don_gia: 110_000 }, d(h.b, 1, 50_000)] });
  p.giao1 = await giaoMotThung();
  p.datThoi = await dat({ doi_tac_id: n.k2, giao_dat: { nguoi_nhan: 'Tám', dia_chi: 'Ấp 1' }, dong: [d(h.xanh, 5, 11_000)] });
  await chu.post(`/api/chung-tu/${p.datThoi}/ket-thuc`);
  p.datHuy = await dat({ doi_tac_id: n.k2, dong: [d(h.b, 4, 50_000)] });
  await huy(p.datHuy);
  await dat({ doi_tac_id: n.k2, hoan_thanh: false, dong: [d(h.b, 77, 50_000)] });
});
afterAll(async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).filter((x) => x.lech.length)).toEqual([]);
  await m.don();
});

describe.each([
  ['trong ngày', KY],
  ['kỳ trước', KY_CU],
  ['cả hai kỳ', MOI_KY],
])('số khớp nhau: %s', (_t, ky) => {
  const O = ['doanh_thu', 'tien_ban', 'tien_tra', 'gia_von', 'loi_nhuan'];
  it('theo hàng = theo khách từng hàng = theo người bán từng hàng = doanh thu', async () => {
    const goc = await bc('ban-hang', 'theo=ngay', ky);
    const hang = await bc('ban-hang', 'theo=hang', ky);
    for (const theo of ['khach', 'nhan_vien'])
      for (const xep of ['hang', 'nguoi'])
        for (const gop of ['', '&gop=1']) {
          const r = await bc('hang-ban', `theo=${theo}&xep=${xep}${gop}`, ky);
          expect(r.tong_so).toBe(r.dong.length);
          for (const o of O) {
            expect(r.tong[o], `${theo} ${o}`).toBe(hang.tong[o]);
            // Giá vốn làm tròn ở từng dòng nên cộng lại lệch không quá nửa đồng mỗi dòng.
            expect(Math.abs(cong(r.dong, o) - r.tong[o])).toBeLessThanOrEqual(/von|nhuan/.test(o) ? r.dong.length / 2 : 0);
          }
          expect(cong(r.dong, 'so_luong')).toBeCloseTo(Number(hang.tong.so_luong), 3);
          expect(r.tong.doanh_thu + r.thu_khac).toBe(goc.tong.doanh_thu);
        }
    const theoNguoi = (await bc('hang-ban', 'theo=nhan_vien&xep=nguoi', ky)).dong;
    for (const u of (await bc('ban-hang', 'theo=nhan_vien', ky)).dong) {
      const khac = u.ten === 'chu' ? (await bc('hang-ban', '', ky)).thu_khac : 0;
      expect(cong(theoNguoi.filter((x: { nguoi: string }) => x.nguoi === u.ten), 'doanh_thu') + khac).toBe(u.doanh_thu); // biome-ignore format: gọn
    }
  });
  it('danh sách hóa đơn, phiếu trả cộng lại bằng tiền bán, tiền trả', async () => {
    const { tong } = await bc('ban-hang', 'theo=ngay', ky);
    for (const [loai, o] of [
      ['HD', 'tien_ban'],
      ['TH', 'tien_tra'],
    ] as const) {
      const r = await bc('phieu-ban', `loai=${loai}`, ky);
      expect(r.tong.tong, loai).toBe(tong[o]);
      expect(r.dong.reduce((s: number, x: { dau: number; tong: number }) => s + x.dau * x.tong, 0)).toBe(tong[o]);
    }
    expect((await bc('phieu-ban', 'loai=HD', ky)).tong.so_phieu).toBeGreaterThanOrEqual(tong.so_hoa_don);
  });
  it('xuất nhập tồn theo loại phiếu: đầu + nhập - xuất = cuối, và bằng báo cáo xuất nhập tồn', async () => {
    const [r, cu] = [await bc('kho-chi-tiet', '', ky), await bc('kho', '', ky)];
    expect(r.dong.length).toBe(cu.dong.length);
    for (const x of [...r.dong, r.tong]) {
      const y = x === r.tong ? cu.tong : cu.dong.find((z: { id: string }) => z.id === x.id);
      const nhap = LOAI_NHAP.reduce((s, k) => s + Number(x[k]), 0);
      const xuat = LOAI_XUAT.reduce((s, k) => s + Number(x[k]), 0);
      expect(Number(x.dau) + nhap - xuat, x.ten).toBeCloseTo(Number(x.cuoi), 3);
      expect([Number(x.dau), nhap, xuat, Number(x.cuoi)]).toEqual([y.dau, y.nhap, y.xuat, y.cuoi].map(Number));
      const gn = LOAI_NHAP.reduce((s, k) => s + Number(x[`gt_${k}`]), 0);
      const gx = LOAI_XUAT.reduce((s, k) => s + Number(x[`gt_${k}`]), 0);
      expect(Number(x.gt_dau) + gn - gx + Number(x.gt_dieu_chinh), x.ten).toBeCloseTo(Number(x.gt_cuoi), 2);
      expect(gn).toBeCloseTo(Number(y.gt_nhap), 2);
      expect(gx).toBeCloseTo(Number(y.gt_xuat), 2);
      expect(Number(x.gt_cuoi)).toBeCloseTo(Number(y.gt_cuoi), 2);
    }
  });
  it('giá trị kho cuối kỳ bằng tồn cuối của xuất nhập tồn', async () => {
    const den = ky.split('den=')[1];
    const r = await chu.get(`/api/bao-cao/gia-tri-kho?den=${den}`);
    const kho = await bc('kho', '', ky);
    expect(Number(r.tong.so_luong)).toBeCloseTo(Number(kho.tong.cuoi), 3);
    expect(Number(r.tong.gt_kho)).toBeCloseTo(Number(kho.tong.gt_cuoi), 2);
  });
  it('xuất hủy, xuất dùng bằng dòng chi phí ở kết quả kinh doanh và bằng tab hàng hóa cuối ngày', async () => {
    const [x, t, ng] = [await bc('xuat-huy', '', ky), await bc('tai-chinh', '', ky), await bc('hang-trong-ngay', '', ky)];
    expect(Math.round(Number(x.tong.gt_huy) + Number(x.tong.gt_dung))).toBe(t.xuat_huy);
    expect(Math.round(Number(x.tong.gt_dung))).toBe(t.xuat_noi_bo);
    expect([ng.tong.huy, ng.tong.dung].map(Number)).toEqual([x.tong.huy, x.tong.dung].map(Number));
    const hang = await bc('ban-hang', 'theo=hang', ky);
    expect(ng.tong.doanh_thu).toBe(hang.tong.doanh_thu);
    expect(Number(ng.tong.ban) - Number(ng.tong.tra)).toBeCloseTo(Number(hang.tong.so_luong), 3);
  });
  it('nhập hàng: từng nhà cung cấp, từng hàng và công nợ cùng một số', async () => {
    const [a, b, no] = [await bc('nhap-hang', '', ky), await bc('hang-nhap', '', ky), await bc('cong-no', 'loai=ncc', ky)];
    for (const o of ['nhap', 'tra', 'thuan', 'tien_hang', 'giam_gia', 'chi_phi']) expect(cong(a.dong, o)).toBe(a.tong[o]);
    expect(a.tong.nhap).toBe(a.tong.tien_hang - a.tong.giam_gia + a.tong.chi_phi);
    expect(a.tong.thuan).toBe(a.tong.nhap - a.tong.tra);
    // Chi phí nhập nằm trên cả phiếu nên không chia vào hàng.
    expect(b.tong.thuan).toBe(a.tong.thuan - a.tong.chi_phi);
    for (const o of ['nhap', 'tra', 'thuan', 'sl_nhap', 'sl_tra']) expect(cong(b.dong, o)).toBe(Number(b.tong[o]));
    // Bài này không trả tiền nhà cung cấp lần nào, nên nợ tăng đúng bằng tiền nhập thuần.
    expect(no.tong.tang - no.tong.giam).toBe(a.tong.thuan);
  });
  it('thu chi: cộng từng phiếu bằng bảng thu chi cuối ngày', async () => {
    const [r, cn] = [await bc('thu-chi', '', ky), await bc('cuoi-ngay', '', ky)];
    expect([r.tong.thu, r.tong.chi]).toEqual([cong(cn.quy, 'thu'), cong(cn.quy, 'chi')]);
    expect(r.quy).toEqual(cn.so_quy);
    expect(r.dong.reduce((s: number, x: { chieu: string; so_tien: number }) => s + (x.chieu === 'thu' ? x.so_tien : -x.so_tien), r.quy.dau)).toBe(r.quy.ton); // biome-ignore format: gọn
  });
});

it('giá trị kho hiện tại bằng sổ tồn, cũng bằng cách tính lùi tới hết hôm nay', async () => {
  const so = (await m.db.q('select sum(so_luong) sl, sum(gia_tri) gt from ton_kho where chi_nhanh_id = $1', [m.a]))[0]!;
  for (const q of ['', `den=${NAY}`, 'gop=1']) {
    const r = await chu.get(`/api/bao-cao/gia-tri-kho?${q}`);
    expect([Number(r.tong.so_luong), Number(r.tong.gt_kho)], q).toEqual([Number(so.sl), Number(so.gt)]);
    for (const o of ['so_luong', 'gt_kho', 'tien_ban']) expect(cong(r.dong, o)).toBeCloseTo(Number(r.tong[o]), 2);
    for (const x of r.dong) if (Number(x.so_luong) > 0) expect(Number(x.so_luong) * Number(x.gia_von)).toBeCloseTo(Number(x.gt_kho), 1);
  }
  const si = (await chu.get(`/api/bao-cao/gia-tri-kho?bang_gia=${n.bg}`)).dong;
  expect(si.find((x: { id: string }) => x.id === h.a.id).gia_ban).toBe(9000);
  expect(si.find((x: { id: string }) => x.id === h.b.id).gia_ban).toBe(50_000);
});

describe('ô lọc', () => {
  it('bảng giá, cách bán, kênh: chia ra rồi cộng lại đủ, phiếu trả đi theo hóa đơn gốc', async () => {
    const ca = (await bc('ban-hang', 'theo=ngay')).tong;
    for (const bo of [
      [`bang_gia=${n.bg}`, 'bang_gia=chung', 'bang_gia=khong_ro'],
      ['kieu_ban=tai_quay', 'kieu_ban=giao_hang', 'kieu_ban=khong_ro'],
      ['kenh=Zalo', 'kenh=:trong', `kenh=${encodeURIComponent('Tại quầy')}`],
    ]) {
      const ds = [];
      for (const q of bo) ds.push((await bc('ban-hang', `theo=ngay&${q}`)).tong);
      for (const o of ['doanh_thu', 'tien_ban', 'tien_tra', 'so_hoa_don', 'so_phieu_tra']) expect(cong(ds, o), `${bo} ${o}`).toBe(ca[o]);
      expect(ds.every((x) => x.doanh_thu !== 0 && x.doanh_thu !== ca.doanh_thu)).toBe(true);
    }
    const tra = async (q: string) => (await bc('phieu-ban', `loai=TH&${q}`)).dong.filter((x: { dau: number }) => x.dau).map((x: { id: string }) => x.id).sort(); // biome-ignore format: gọn
    expect(await tra(`bang_gia=${n.bg}`)).toEqual([p.tra, p.traCu].sort());
    expect(await tra('kieu_ban=giao_hang')).toEqual([p.tra]);
    expect(await tra('kieu_ban=khong_ro')).toEqual([p.traNhanh]);
    expect(await tra('kenh=Zalo')).toEqual([p.tra]);
  });
  it('hàng: nhóm gồm nhóm con, loại, thương hiệu, thuộc tính, tên; gộp hàng cùng mẫu', async () => {
    const xem = async (duong: string, q: string) => [...new Set(ten(await bc(duong, q)))];
    for (const duong of ['ban-hang', 'hang-ban', 'kho', 'kho-chi-tiet']) {
      const t = duong === 'ban-hang' ? 'theo=hang&' : '';
      expect(await xem(duong, `${t}nhom=${n.cha}`), duong).toEqual(['Lân xanh', 'Lân đỏ']);
      expect(await xem(duong, `${t}nhom=${n.cha}&gop=1`)).toEqual(['Lân đỏ']);
      expect(await xem(duong, `${t}thuong_hieu=Sao`)).toEqual(['Lân đỏ']);
      expect(await xem(duong, `${t}thuoc_tinh=Màu`)).toEqual(['Lân xanh', 'Lân đỏ']);
      expect(await xem(duong, `${t}thuoc_tinh=Màu&gia_tri=Xanh`)).toEqual(['Lân xanh']);
      expect(await xem(duong, `${t}q=lan xa`)).toEqual(['Lân xanh']);
      expect(await xem(duong, `${t}q=khong co hang nay`)).toEqual([]);
    }
    expect(await xem('hang-ban', 'loai_hang=combo')).toEqual(['Bộ đôi']);
    expect(await xem('hang-ban', 'loai_hang=dich_vu')).toEqual(['Công phun']);
    expect(await xem('hang-nhap', 'thuong_hieu=Trăng')).toEqual(['Bơm tay']);
    expect(await xem('xuat-huy', `nhom=${n.cha}`)).toEqual(['Lân xanh', 'Lân đỏ']);
    expect(await xem('xuat-huy', 'loai_xuat=noi_bo')).toEqual(['Lân xanh']);
    expect(await xem('xuat-huy', 'loai_xuat=huy')).toEqual(['Lân đỏ', 'Móc khóa']);
    expect(await xem('dat-hang', 'thuong_hieu=Trăng')).toEqual(['Bơm tay']);
    expect(await xem('hang-trong-ngay', `nhom=${n.con}&gop=1`)).toEqual(['Lân đỏ']);
    expect(ten(await chu.get('/api/bao-cao/gia-tri-kho?thuong_hieu=Trăng'))).toEqual(['Bơm tay']);
  });
  it('khách, nhà cung cấp: nhóm gồm nhóm phụ, tên', async () => {
    const nguoi = async (duong: string, q: string) => [...new Set((await bc(duong, q)).dong.map((x: { nguoi: string }) => x.nguoi))];
    for (const q of ['nhom_dt=Sỉ', 'nhom_dt=Quen', 'q_dt=ba hoa', `khach=${n.k1}`]) {
      expect(await nguoi('hang-ban', q), q).toEqual(['Bà Hoa']);
      expect(ten(await bc('ban-hang', `theo=khach&${q}`))).toEqual(['Bà Hoa']);
      expect(ten(await bc('cong-no', `loai=khach&${q}`))).toEqual(['Bà Hoa']);
      expect((await bc('dat-hang', `theo=don&${q}`)).dong.map((x: { id: string }) => x.id)).toEqual([p.dat]);
    }
    for (const q of [`nhom_dt=${encodeURIComponent('Nhà máy')}`, 'q_dt=song']) {
      expect(ten(await bc('nhap-hang', q))).toEqual(['Kho sông']);
      expect(await nguoi('hang-nhap', q)).toEqual(['Kho sông']);
      expect(ten(await bc('cong-no', `loai=ncc&${q}`))).toEqual(['Kho sông']);
    }
  });
  it('cuối ngày: người bán, người tạo, khách, phương thức; lọc hẹp thì không có tồn quỹ', async () => {
    const ca = await bc('cuoi-ngay');
    expect(ca.so_quy).not.toBeNull();
    const [a, b] = [await bc('cuoi-ngay', `nguoi_ban=${n.chu}`), await bc('cuoi-ngay', `nguoi_ban=${n.thungan}`)];
    expect(a.ban.doanh_thu + b.ban.doanh_thu).toBe(ca.ban.doanh_thu);
    expect(cong(a.quy, 'thu') + cong(b.quy, 'thu')).toBe(cong(ca.quy, 'thu'));
    expect(b.phieu.map((x: { id: string }) => x.id)).toEqual([p.combo]);
    expect(b.so_quy).toBeNull();
    expect((await bc('cuoi-ngay', `nguoi_tao=${n.thungan}`)).phieu.map((x: { id: string }) => x.id)).toEqual([p.combo]);
    expect((await bc('phieu-ban', 'phuong_thuc=chuyen_khoan')).dong.map((x: { id: string }) => x.id)).toEqual([p.am]);
    expect((await bc('cuoi-ngay', 'phuong_thuc=chuyen_khoan')).quy.map((x: { phuong_thuc: string }) => x.phuong_thuc)).toEqual(['chuyen_khoan']);
    expect((await bc('phieu-ban', 'kieu_ban=giao_hang')).dong.map((x: { id: string }) => x.id)).toEqual([p.lon]);
    const tc = await bc('thu-chi', `khach=${n.k2}`);
    expect(tc.quy).toBeNull();
    expect(tc.dong.length).toBeGreaterThan(0);
    expect(tc.dong.length).toBeLessThan((await bc('thu-chi')).dong.length);
    expect((await bc('hang-trong-ngay', `khach=${n.k1}`)).tong.huy).toBeNull();
  });
  it('giá trị xấu trả lời 400, không bao giờ lỗi máy chủ', async () => {
    const DUONG = [
      'ban-hang',
      'cuoi-ngay',
      'phieu-ban',
      'thu-chi',
      'hang-trong-ngay',
      'hang-ban',
      'nhap-hang',
      'hang-nhap',
      'kho',
      'kho-chi-tiet',
      'gia-tri-kho',
      'xuat-huy',
      'dat-hang',
      'cong-no',
    ];
    const XAU = [
      'nhom=1',
      'loai_hang=x',
      'gop=2',
      'bang_gia=x',
      'kieu_ban=x',
      'phuong_thuc=x',
      'nguoi_ban=x',
      'nguoi_tao=1',
      "khach='",
      `q=${'x'.repeat(301)}`,
      `kenh=${'x'.repeat(41)}`,
    ];
    for (const u of DUONG)
      for (const q of XAU) expect((await chu.thu('GET', `/api/bao-cao/${u}?${KY}&${encodeURI(q)}`)).status, `${u} ${q}`).toBe(400);
    for (const u of [
      'hang-ban?theo=x',
      'hang-ban?xep=x',
      'dat-hang?theo=x',
      'dat-hang?trang_thai=x',
      'xuat-huy?loai_xuat=x',
      'phieu-ban?loai=PN',
      'gia-tri-kho?den=2026-99-01',
    ])
      expect(
        (
          await chu.thu(
            'GET',
            `/api/bao-cao/${u}&${KY}`.replace('&tu', u.startsWith('gia') ? '&x' : '&tu').replace(/&den=.*/, (s) => (u.startsWith('gia') ? '' : s)),
          )
        ).status,
        u,
      ).toBe(400);
    for (const q of [`q=${encodeURIComponent("%_\\'")}`, 'thuoc_tinh=%22%7D', 'nhom_dt=%00'])
      for (const u of DUONG) expect((await chu.thu('GET', `/api/bao-cao/${u}?${KY}&${q}`)).status, `${u} ${q}`).toBeLessThan(500);
  });
});

it('giảm giá hóa đơn: chỉ hóa đơn có giảm, tổng đúng, tính cả hóa đơn cũ bị hủy hôm nay', async () => {
  const r = await bc('phieu-ban', 'loai=HD&giam=1');
  expect(r.dong.map((x: { id: string; dau: number }) => [x.id, x.dau]).sort()).toEqual([[p.lon, 1], [p.huy, 0], [p.sua, 1], [p.cuHuy, -1]].sort()); // biome-ignore format: gọn
  expect([r.tong.giam_gia, r.tong.so_phieu]).toEqual([1111 + 2000 - 3333, 2]);
  expect(r.tat_ca.tien_hang).not.toBe(r.tong.tien_hang);
});

describe('đặt hàng', () => {
  it('theo hàng và theo đơn cùng tổng; số đã giao theo hóa đơn giao từ đơn; đơn kết thúc sớm không còn chờ', async () => {
    const [a, b] = [await bc('dat-hang'), await bc('dat-hang', 'theo=don')];
    expect(a.tong).toEqual(b.tong);
    expect([a.tong_so, b.tong_so]).toEqual([3, 2]);
    for (const o of ['dat', 'da_giao', 'con_lai', 'thoi', 'gia_tri']) for (const r of [a, b]) expect(cong(r.dong, o), o).toBe(Number(r.tong[o])); // biome-ignore format: gọn
    const lay = (r: any, id: string) => ['dat', 'da_giao', 'con_lai', 'thoi'].map((o) => Number(r.dong.find((x: { id: string }) => x.id === id)[o]));
    expect(lay(b, p.dat!)).toEqual([25, 12, 13, 0]);
    expect(lay(b, p.datThoi!)).toEqual([5, 0, 0, 5]);
    expect(lay(a, h.a.id)).toEqual([24, 12, 12, 0]);
    expect(a.tong.gia_tri).toBe(220_000 + 50_000 - 1000 + 55_000);
  });
  it('lọc trạng thái, người bán; hủy hóa đơn giao thì đơn chờ giao lại', async () => {
    const don = async (q: string) => (await bc('dat-hang', `theo=don&${q}`)).dong.map((x: { id: string }) => x.id);
    expect(await don('trang_thai=mot_phan')).toEqual([p.dat]);
    expect(await don('trang_thai=chua_xong')).toEqual([p.dat]);
    expect(await don('trang_thai=hoan_thanh')).toEqual([p.datThoi]);
    expect(await don('trang_thai=huy')).toEqual([p.datHuy]);
    expect(await don('trang_thai=cho')).toEqual([]);
    expect(await don(`nguoi_ban=${n.thungan}`)).toEqual([]);
    await huy(p.giao1!);
    expect(await don('trang_thai=cho')).toEqual([p.dat]);
    expect(Number((await bc('dat-hang', 'theo=don&trang_thai=cho')).tong.con_lai)).toBe(25);
    // Giao lại như cũ: bài khác trong tệp vẫn thấy đơn đã giao một phần, chạy trước hay sau đều được.
    p.giao1 = await giaoMotThung();
    expect(await don('trang_thai=mot_phan')).toEqual([p.dat]);
  });
});

describe('kết quả kinh doanh nhiều kỳ', () => {
  it('chia kỳ đúng lịch, qua cả năm trước', () => {
    expect(cacKy('thang', '2026-02-10', 3)).toEqual([
      { ten: '12/2025', tu: '2025-12-01', den: '2025-12-31' },
      { ten: '01/2026', tu: '2026-01-01', den: '2026-01-31' },
      { ten: '02/2026', tu: '2026-02-01', den: '2026-02-28' },
    ]);
    expect(cacKy('quy', '2026-04-01', 2)).toEqual([{ ten: 'Quý 1/2026', tu: '2026-01-01', den: '2026-03-31' }, { ten: 'Quý 2/2026', tu: '2026-04-01', den: '2026-06-30' }]); // biome-ignore format: gọn
    expect(cacKy('nam', '2024-02-29', 2).map((k) => [k.ten, k.tu, k.den])).toEqual([['Năm 2023', '2023-01-01', '2023-12-31'], ['Năm 2024', '2024-01-01', '2024-12-31']]); // biome-ignore format: gọn
  });
  it('mỗi cột bằng đúng báo cáo một kỳ', async () => {
    for (const kieu of ['thang', 'quy', 'nam']) {
      const { cot } = await chu.get(`/api/bao-cao/tai-chinh/so-sanh?kieu=${kieu}&so=3&den=${NAY}`);
      expect(cot.length).toBe(3);
      for (const { ten: _t, tu, den, ...so } of cot) expect(so, `${kieu} ${tu}`).toEqual(await chu.get(`/api/bao-cao/tai-chinh?tu=${tu}&den=${den}`));
      expect(cot[2].doanh_thu).not.toBe(0);
    }
    for (const q of ['kieu=tuan&so=3', 'kieu=thang&so=13', 'kieu=thang&so=1', 'kieu=thang&so=x'])
      expect((await chu.thu('GET', `/api/bao-cao/tai-chinh/so-sanh?${q}&den=${NAY}`)).status, q).toBe(400);
    expect((await chu.thu('GET', '/api/bao-cao/tai-chinh/so-sanh?kieu=thang')).status).toBe(400);
  });
});

describe('phân tích khách', () => {
  it('chia theo tuổi, giới tính, tỉnh cộng lại đủ số khách và tiền; không gửi thông tin từng người', async () => {
    const r = await chu.get(`/api/phan-tich/khach-hang?${KY}`);
    for (const o of ['tuoi', 'gioi_tinh', 'tinh_thanh']) {
      expect(cong(r[o], 'so'), o).toBe(r.so.khach);
      expect(cong(r[o], 'tien')).toBe(r.moi.tien + r.cu.tien);
      expect(r[o].find((x: { ten: string }) => x.ten === 'Chưa rõ')?.so).toBe(1);
    }
    expect(r.gioi_tinh.find((x: { ten: string }) => x.ten === 'Nữ').so).toBe(1);
    expect(r.tinh_thanh[0].ten).toBe('Vĩnh Long');
    for (const o of ['gioi_tinh', 'khu_vuc', 'tuoi', 'ngay_sinh']) expect(r.khach[0]).not.toHaveProperty(o);
  });
  it('khách nợ lâu nhất đứng đầu, số ngày bằng danh sách khách', async () => {
    const { no_lau } = await chu.get(`/api/phan-tich/khach-hang?${KY}`);
    expect(no_lau.map((k: { ten: string; so_ngay_no: number }) => [k.ten, k.so_ngay_no])).toEqual([['Cô Ba', 10], ['Bà Hoa', 0], ['Ông Tám', 0]]); // biome-ignore format: gọn
    const ds = (await chu.get('/api/doi-tac?loai=khach')).dong;
    for (const k of no_lau) expect(ds.find((x: { id: string }) => x.id === k.id)).toMatchObject({ no: k.no, so_ngay_no: k.so_ngay_no });
  });
  it('mốc tuổi, tên tỉnh viết hoa thường khác nhau, quá mười tỉnh thì gộp', () => {
    const k = (tuoi: number | null, khu_vuc = '', mua = 1) => ({ tuoi, khu_vuc, mua, gioi_tinh: '' });
    const so = (ds: ReturnType<typeof k>[]) => chiaKhach(xepKhach(ds)).tuoi.map((x) => x.so);
    expect(so([17, 18, 24, 25, 34, 35, 44, 45, 54, 55, 120].map((t) => k(t)))).toEqual([1, 2, 2, 2, 2, 2]);
    expect(so([k(null), k(-1)])).toEqual([0, 0, 0, 0, 0, 0, 2]);
    const ds = xepKhach([k(1, 'Cần Thơ', 100), k(1, ' cần thơ ', 100), k(1), ...Array.from({ length: 11 }, (_, i) => k(1, `Tỉnh ${i}`, 50 - i))]);
    const t = chiaKhach(ds).tinh_thanh;
    expect(t[0]).toEqual({ ten: 'Cần Thơ', so: 2, tien: 200 });
    expect(t.slice(10)).toEqual([{ ten: 'Các tỉnh khác', so: 2, tien: 81 }, { ten: 'Chưa rõ', so: 1, tien: 1 }]); // biome-ignore format: gọn
  });
});

describe('quyền và chi nhánh', () => {
  it('không có quyền xem giá vốn thì không có ô giá vốn, giá trị kho nào', async () => {
    await m.db.q(`update vai_tro set quyen = array_remove(quyen, 'gia_von.xem') where ma = 'ke_toan'`).catch(() => undefined);
    const vt = (await chu.get('/api/vai-tro')).find((v: { ma: string }) => v.ma === 'ke_toan');
    const { an } = { an: !vt.quyen.includes('gia_von.xem') };
    expect(an).toBe(true);
    const k = await m.vao('ketoan');
    for (const u of ['hang-ban', 'kho-chi-tiet', 'gia-tri-kho', 'xuat-huy', 'ban-hang', 'kho'])
      expect(JSON.stringify(await (u === 'gia-tri-kho' ? k.get('/api/bao-cao/gia-tri-kho') : bc(u, '', KY, k))), u).not.toMatch(
        /gia_von|loi_nhuan|"gt_/,
      );
    for (const u of ['nhap-hang', 'hang-nhap', 'tai-chinh', 'tai-chinh/so-sanh'])
      expect((await k.thu('GET', `/api/bao-cao/${u}?${KY}`)).status, u).toBe(403);
  });
  it('thu ngân chỉ thấy phiếu, tiền, hàng của mình; báo cáo khác thì không', async () => {
    const ids = (await bc('phieu-ban', '', KY, thuNgan)).dong.map((x: { id: string }) => x.id);
    expect(ids).toEqual([p.combo]);
    expect((await bc('phieu-ban', `nguoi_ban=${n.chu}`, KY, thuNgan)).dong).toEqual([]);
    const tc = await bc('thu-chi', '', KY, thuNgan);
    expect([tc.quy, tc.tong.thu, tc.chi_cua_minh]).toEqual([null, 105_000, true]);
    expect(ten(await bc('hang-trong-ngay', '', KY, thuNgan))).toEqual(['Bộ đôi', 'Công phun']);
    for (const u of ['hang-ban', 'nhap-hang', 'hang-nhap', 'kho-chi-tiet', 'gia-tri-kho', 'xuat-huy', 'dat-hang'])
      expect((await thuNgan.thu('GET', `/api/bao-cao/${u}?${KY}`)).status, u).toBe(403);
    expect(ketoan).toBeDefined();
  });
  it('chi nhánh kia chỉ có số của chi nhánh kia', async () => {
    const kia = await m.vao('chu', m.b);
    expect((await bc('hang-ban', '', KY, kia)).tong.doanh_thu).toBe(10_000);
    expect((await bc('phieu-ban', '', KY, kia)).dong.length).toBe(1);
    expect((await bc('dat-hang', '', KY, kia)).dong).toEqual([]);
    expect((await bc('nhap-hang', '', KY, kia)).dong).toEqual([]);
    expect(Number((await kia.get('/api/bao-cao/gia-tri-kho')).tong.so_luong)).toBe(13);
  });
});
