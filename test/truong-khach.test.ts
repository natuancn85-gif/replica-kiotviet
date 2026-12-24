// Trường thêm của khách, nhà cung cấp, nhóm khách: lưu rồi đọc lại đúng, lọc đúng, giấu đúng người, nhập file, cấn trừ nợ.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { KHACH_MOI_NGAY } from '../server/xem-khach.ts';
import { dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm } from './giup.ts';

let m: May;
let chu: Nguoi;
let hang: Awaited<ReturnType<typeof taoHang>>;
beforeAll(async () => {
  m = await dung();
  await m.db.q(`insert into vai_tro (ma, ten, quyen) values ('chi_ban', 'Chỉ bán', $1), ('chi_kho', 'Chỉ nhập', $2)`, [['ban.tao'], ['nhap.tao']]);
  await m.db.q(`update nguoi_dung set vai_tro = 'chi_ban' where ten_dang_nhap = 'thungan2'`);
  await m.db.q(`update nguoi_dung set vai_tro = 'chi_kho' where ten_dang_nhap = 'thukho'`);
  await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'chu' on conflict do nothing`, [m.b]);
  chu = await m.vao('chu');
  hang = await taoHang(chu, 'Hàng thử khách', { gia_ban: 1000, ton_dau: 100_000, gia_von_dau: 500 });
});
afterAll(async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).filter((x) => x.lech.length)).toEqual([]);
  await m.don();
});

const ANH = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const ngay = (lui: number) => new Date(Date.now() + 7 * 3600_000 - lui * 86400_000).toISOString().slice(0, 10);
const them = (o: Record<string, unknown>, n = chu) => n.post('/api/doi-tac', { loai: 'khach', ...o });
const id = async (o: Record<string, unknown>) => (await them(o)).id as string;
const ds = async (q: string, n = chu, loai = 'khach') =>
  (await n.get(`/api/doi-tac?loai=${loai}&co=200&${q}`)) as { dong: any[]; tong_so: number; tong: any };
const doc = async (ma: string, n = chu, loai = 'khach') =>
  (await ds(`trang_thai=tat_ca&q=${encodeURIComponent(ma)}`, n, loai)).dong.find((d) => d.ma === ma);
const ban = (khach: string, sl: number, o: object = {}) =>
  chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: khach, dong: [{ don_vi_id: hang.dv, so_luong: sl, don_gia: 1000 }], thanh_toan: tm(sl * 1000), ...o }); // biome-ignore format: gọn
/** Lùi ngày một hóa đơn và các dòng sổ của nó, như thể đã bán từ trước. */
const lui = async (hd: string, so: number) => {
  for (const b of ['chung_tu', 'so_no', 'the_kho', 'phieu_quy'])
    await luiNgay(m.db, `update ${b} set thoi_gian = thoi_gian - make_interval(days => $2) where ${b === 'chung_tu' ? 'id' : 'chung_tu_id'} = $1`, [
      hd,
      so,
    ]);
};

const DAY_DU = {
  sdt: '0911 000 001',
  sdt2: '0911.000.002',
  dia_chi: 'Số 1 đường Thử',
  khu_vuc: 'Lâm Đồng',
  phuong_xa: 'Phường 2',
  email: 'thu@vidu.vn',
  facebook: 'fb.com/thu',
  ma_so_thue: '0101234567',
  ten_cong_ty: 'Công ty Phân Thử',
  cccd: '079190000001',
  loai_khach: 'cong_ty',
  gioi_tinh: 'nu',
  ngay_sinh: '1990-12-31',
  nhom_phu: ['Nhóm phụ A', 'Nhóm phụ B'],
  xuat_hd: {
    ten_nguoi_mua: 'Người Mua Thử',
    ten_cong_ty: 'Công ty Xuất Hóa Đơn',
    ma_so_thue: '0101234567-001',
    dia_chi: 'Số 9 đường Hóa Đơn',
    khu_vuc: 'Hà Nội',
    phuong_xa: 'Phường 9',
    cccd: '079190000002',
    ho_chieu: 'B1234567',
    email: 'hoadon@vidu.vn',
    sdt: '0911000003',
    ngan_hang: 'Ngân hàng Thử',
    so_tai_khoan: '123456789',
  },
  dia_chi_khac: [
    { ten: 'Kho một', sdt: '0911000004', dia_chi: 'Rẫy số 1', khu_vuc: 'Gia Lai', phuong_xa: 'Xã Một' },
    { ten: '', sdt: '', dia_chi: 'Rẫy số 2', khu_vuc: '', phuong_xa: '' },
  ],
};

describe('hồ sơ', () => {
  it('mỗi ô mới lưu rồi đọc lại đúng; sửa mà không gửi ô nào thì ô đó giữ nguyên; gửi trống thì xóa', async () => {
    const [toi] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'thungan'`);
    const k = await them({ ten: 'Khách đủ ô', ...DAY_DU, phu_trach_id: toi!.id, anh: ANH });
    const so = { ...DAY_DU, sdt: '0911000001', sdt2: '0911000002' };
    const xem = await doc(k.ma);
    expect(xem).toMatchObject({ ...so, phu_trach_id: toi!.id, phu_trach: 'thungan', nguoi_tao: 'chu', co_anh: true });
    expect(xem.anh, 'danh sách không kèm nội dung ảnh').toBeUndefined();
    expect(JSON.stringify(xem)).not.toContain('base64');
    expect((await chu.thu('GET', `/api/doi-tac/${k.id}/anh`)).status).toBe(200);
    // Nơi gọi cũ chỉ gửi các ô cũ.
    const cu = { loai: 'khach', ten: 'Khách đủ ô', sdt: '0911000001', dia_chi: so.dia_chi, email: so.email, ma_so_thue: so.ma_so_thue };
    await chu.put(`/api/doi-tac/${k.id}`, cu);
    expect(await doc(k.ma)).toMatchObject({ ...so, phu_trach: 'thungan', nguoi_tao: 'chu', co_anh: true });
    await chu.put(`/api/doi-tac/${k.id}`, { ...cu, sdt2: '', ngay_sinh: null, gioi_tinh: '', facebook: '', khu_vuc: '', phuong_xa: '', loai_khach: 'ca_nhan', ten_cong_ty: '', cccd: '', anh: '', phu_trach_id: null, nhom_phu: [], xuat_hd: {}, dia_chi_khac: [] }); // biome-ignore format: gọn
    expect(await doc(k.ma)).toMatchObject({ sdt2: '', ngay_sinh: null, gioi_tinh: '', facebook: '', khu_vuc: '', phuong_xa: '', loai_khach: 'ca_nhan', ten_cong_ty: '', cccd: '', phu_trach: null, nhom_phu: [], xuat_hd: {}, dia_chi_khac: [], co_anh: false }); // biome-ignore format: gọn
    expect((await chu.thu('GET', `/api/doi-tac/${k.id}/anh`)).status).toBe(404);
  });

  it('nhà cung cấp cũng giữ đủ các ô của mình', async () => {
    const o = { sdt2: '0912000002', email: 'ncc@vidu.vn', khu_vuc: 'Đồng Nai', phuong_xa: 'Xã Ba', ten_cong_ty: 'Công ty Nguồn', cccd: '079190000009', ma_so_thue: '0312345678', nhom: 'Nguồn phân' }; // biome-ignore format: gọn
    const n = await them({ loai: 'ncc', ten: 'Nguồn đủ ô', ...o });
    expect(await doc(n.ma, chu, 'ncc')).toMatchObject({ ...o, nguoi_tao: 'chu' });
  });

  it.each([
    ['căn cước thiếu số', { cccd: '123' }, /căn cước/],
    ['ngày sinh ở tương lai', { ngay_sinh: '2099-01-01' }, /Ngày sinh/],
    ['ô lạ trong thông tin xuất hóa đơn', { xuat_hd: { la: 'x' } }, /./],
    ['ô lạ trong nơi nhận hàng', { dia_chi_khac: [{ dia_chi: 'A', la: 1 }] }, /./],
    ['nơi nhận không có địa chỉ', { dia_chi_khac: [{ ten: 'Kho' }] }, /./],
    ['quá 20 nơi nhận', { dia_chi_khac: Array.from({ length: 21 }, () => ({ dia_chi: 'A' })) }, /20/],
    ['ảnh giả', { anh: 'data:image/png;base64,AAAA' }, /Ảnh/],
    ['ảnh quá lớn', { anh: `data:image/png;base64,${'A'.repeat(200_000)}` }, /Ảnh/],
    ['hai số giống nhau', { sdt: '0913999999', sdt2: '0913 999 999' }, /giống nhau/],
    ['người phụ trách không có thật', { phu_trach_id: '00000000-0000-4000-8000-000000000000' }, /phụ trách/],
  ])('dữ liệu sai bị trả 400: %s', async (_t, o, cau) => {
    const r = await chu.thu('POST', '/api/doi-tac', { loai: 'khach', ten: 'Sai', ...o });
    expect([r.status, r.body.loi]).toEqual([400, expect.stringMatching(cau)]);
  });

  it('một số điện thoại chỉ thuộc một khách, dù ghi ở ô nào; tìm được theo số thứ hai; nhà cung cấp dùng lại số của khách được', async () => {
    const a = await them({ ten: 'Hai số', sdt: '0914000001', sdt2: '0914000002' });
    for (const o of [{ sdt: '0914000002' }, { sdt2: '0914000001' }, { sdt2: '0914000002' }])
      expect((await chu.thu('POST', '/api/doi-tac', { loai: 'khach', ten: 'Trùng số', ...o })).status, JSON.stringify(o)).toBe(409);
    await chu.put(`/api/doi-tac/${a.id}`, { loai: 'khach', ten: 'Hai số', sdt: '0914000002', sdt2: '0914000001' });
    await them({ loai: 'ncc', ten: 'Trùng số khách', sdt: '0914000002' });
    expect((await ds('q=0914000001')).dong.map((d) => d.id)).toEqual([a.id]);
    // Hai máy cùng thêm một số, một bên ghi ở ô thứ hai: chỉ một bên được.
    const r = await Promise.all([{ sdt: '0914000009' }, { sdt2: '0914000009' }, { sdt2: '0914000009' }].map((o) => chu.thu('POST', '/api/doi-tac', { loai: 'khach', ten: 'Cùng lúc', ...o }))); // biome-ignore format: gọn
    expect(r.map((x) => x.status).sort()).toEqual([200, 409, 409]);
  });
});

describe('giấu với người không có quyền', () => {
  let ban1: Nguoi;
  let xemNo: Nguoi;
  let k: any;
  beforeAll(async () => {
    k = await them({ ten: 'Khách giữ kín', ...DAY_DU, sdt: '0915000001', sdt2: '0915000002', cccd: '079190000015', anh: ANH, nhom_phu: [] });
    [ban1, xemNo] = [await m.vao('thungan2'), await m.vao('thukho')];
  });
  it('người chỉ bán hàng: số che, ô cá nhân trống, không có ảnh, không lọc và không tìm được theo ô kín', async () => {
    const d = await doc(k.ma, ban1);
    expect(d).toMatchObject({ sdt: '•••••••001', sdt2: '•••••••002', cccd: '', email: '', facebook: '', ngay_sinh: null, gioi_tinh: '', khu_vuc: '', phuong_xa: '', ma_so_thue: '', ten_cong_ty: '', xuat_hd: {}, dia_chi_khac: [], co_anh: false, cung_la: null }); // biome-ignore format: gọn
    const chuoi = JSON.stringify(d);
    for (const v of [
      '0915000001',
      '0915000002',
      '079190000015',
      '079190000002',
      'thu@vidu.vn',
      'hoadon@vidu.vn',
      '1990-12-31',
      '0911000003',
      '0911000004',
      '123456789',
    ])
      expect(chuoi, v).not.toContain(v);
    expect((await ban1.thu('GET', `/api/doi-tac/${k.id}/anh`)).status).toBe(403);
    for (const q of ['sinh_nhat=thang', 'gioi_tinh=nu', 'khu_vuc=Lâm Đồng'])
      expect((await ban1.thu('GET', `/api/doi-tac?loai=khach&${q}`)).status, q).toBe(403);
    expect((await ds('q=079190000015', ban1)).tong_so).toBe(0);
    expect((await ds('q=079190000015')).dong.map((x) => x.id)).toEqual([k.id]);
    expect((await ds('q=07919000001')).tong_so, 'gõ thiếu số thì không ra').toBe(0);
    // Sắp theo ngày sinh cũng làm lộ ai lớn tuổi hơn: người không được xem thì bị bỏ qua.
    expect((await ds('sap=ngay_sinh:asc', ban1)).dong.map((x) => x.id)).toEqual((await ds('', ban1)).dong.map((x) => x.id));
  });
  it('thủ kho xem nhà cung cấp: không thấy căn cước, ảnh; không xem được khách', async () => {
    const n = await them({ loai: 'ncc', ten: 'Nguồn kín', sdt: '0916000001', cccd: '079190000016', anh: ANH });
    expect(await doc(n.ma, xemNo, 'ncc')).toMatchObject({ cccd: '', co_anh: false, sdt: '•••••••001' });
    expect((await xemNo.thu('GET', `/api/doi-tac/${n.id}/anh`)).status).toBe(403);
    expect((await xemNo.thu('GET', `/api/doi-tac/${k.id}/anh`)).status).toBe(403);
  });
  it('quá mức xem mỗi ngày thì mọi số trong hồ sơ đều bị che, kể cả số thứ hai, số ở nơi nhận hàng và số xuất hóa đơn', async () => {
    const n = await m.vao('thungan');
    const [u] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'thungan'`);
    await m.db.q(
      `with moi as (insert into doi_tac (loai, chi_nhanh_id, ma, ten, ten_tim, hoat_dong) select 'khach', $2, 'DAXEM' || i, 'Đã xem', 'da xem', false from generate_series(1, $3::int) i returning id)
       insert into khach_da_xem (nguoi_dung_id, ngay, doi_tac_id) select $1, (now() at time zone 'Asia/Ho_Chi_Minh')::date, id from moi`,
      [u!.id, m.a, KHACH_MOI_NGAY],
    );
    const d = await doc(k.ma, n);
    expect(d).toMatchObject({ sdt: '•••••••001', sdt2: '•••••••002', cccd: '079190000015', xuat_hd: { sdt: '•••••••003' } });
    expect(d.dia_chi_khac[0].sdt).toBe('•••••••004');
    await m.db.q(`delete from doi_tac where ma like 'DAXEM%'`);
  });
  it('người chỉ sửa nhà cung cấp: thấy đủ số của nhà cung cấp nên lưu lại được, số của khách vẫn che', async () => {
    await m.db.q(`insert into vai_tro (ma, ten, quyen) values ('chi_ncc', 'Chỉ sửa nhà cung cấp', $1)`, [['ncc.sua', 'ban.tao']]);
    await m.db.q(`update nguoi_dung set vai_tro = 'chi_ncc' where ten_dang_nhap = 'thukho'`);
    const suaNcc = await m.vao('thukho');
    const o = { loai: 'ncc', ten: 'Nguồn sửa số', sdt: '0915000071', sdt2: '0915000072', xuat_hd: { sdt: '0915000073' }, dia_chi_khac: [{ ten: 'Kho', sdt: '0915000074', dia_chi: 'A', khu_vuc: '', phuong_xa: '' }] }; // biome-ignore format: gọn
    const n = await them(o);
    const d = await doc(n.ma, suaNcc, 'ncc');
    expect(d).toMatchObject(o);
    const gui = Object.fromEntries(Object.keys(o).map((k) => [k, (d as any)[k]]));
    expect((await suaNcc.thu('PUT', `/api/doi-tac/${n.id}`, { ...gui, ghi_chu: 'Đã sửa' })).status).toBe(200);
    expect(await doc(n.ma, chu, 'ncc')).toMatchObject({ ...o, ghi_chu: 'Đã sửa' });
    expect(await doc(k.ma, suaNcc)).toMatchObject({ sdt: '•••••••001', sdt2: '•••••••002', xuat_hd: {}, dia_chi_khac: [] });
    await m.db.q(`update nguoi_dung set vai_tro = 'chi_kho' where ten_dang_nhap = 'thukho'`);
  });
  it('người ở chi nhánh khác không mở được ảnh, không nối, không cấn trừ', async () => {
    const kia = await m.vao('chu', m.b);
    expect((await kia.thu('GET', `/api/doi-tac/${k.id}/anh`)).status).toBe(404);
    expect((await kia.thu('POST', `/api/doi-tac/${k.id}/cung-la`, { tao_moi: true })).status).toBe(404);
    expect((await kia.thu('POST', `/api/doi-tac/${k.id}/can-tru`, { so_tien: 1 })).status).toBe(404);
    const o = (await kia.post('/api/doi-tac', { loai: 'ncc', ten: 'Nguồn chi nhánh kia' })).id;
    expect((await chu.thu('POST', `/api/doi-tac/${k.id}/cung-la`, { ncc_id: o })).status).toBe(404);
  });
});

it('ảnh tải bằng thẻ ảnh, không kèm chi nhánh: vẫn mở được ảnh ở chi nhánh thứ hai; người không làm ở đó thì không', async () => {
  const o = await (await m.vao('chu', m.b)).post('/api/doi-tac', { loai: 'khach', ten: 'Khách chi nhánh hai', anh: ANH });
  const tai = async (n: Nguoi) => (await m.app.request(`/api/doi-tac/${o.id}/anh`, { headers: { cookie: n.cookie } })).status;
  expect([await tai(chu), await tai(await m.vao('thungan'))]).toEqual([200, 404]);
});

describe('cột tính và bộ lọc', () => {
  const K: Record<string, string> = {};
  const ra = async (q: string) => {
    const co = new Set((await ds(q)).dong.map((d) => d.id));
    return Object.keys(K).filter((t) => co.has(K[t]!));
  };
  beforeAll(async () => {
    const [u] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'quanly'`);
    // Cùng tháng, ngày với hôm nay; năm nhuận để 29/02 vẫn hợp lệ.
    const sinh = (d: string) => `1992${d.slice(4)}`;
    const thangKhac = `1992-${String(((Number(homNay().slice(5, 7)) + 5) % 12) + 1).padStart(2, '0')}-15`;
    K.moi = await id({ ten: 'Lọc mua mới', gioi_tinh: 'nam', ngay_sinh: sinh(homNay()), khu_vuc: 'Gia Lai', nhom: 'Lọc chính', phu_trach_id: u!.id });
    K.cu = await id({
      ten: 'Lọc lâu không mua',
      gioi_tinh: 'nu',
      ngay_sinh: thangKhac,
      loai_khach: 'cong_ty',
      nhom: 'Lọc khác',
      nhom_phu: ['Lọc chính'],
    });
    K.no = await id({ ten: 'Lọc còn nợ' });
    K.chua = await id({ ten: 'Lọc chưa mua' }); // chưa mua lần nào
    await ban(K.moi, 30);
    const h1 = await ban(K.moi, 70);
    const goc = (await chu.get(`/api/chung-tu/${h1.id}`)).dong[0].id;
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: h1.id, dong: [{ dong_goc_id: goc, so_luong: 20 }] });
    const huy = await ban(K.moi, 500);
    await chu.post(`/api/chung-tu/${huy.id}/huy`, HUY);
    await lui((await ban(K.cu, 400)).id, 100);
    // Nợ 3 lần: 10 ngày trước đã được trả bù bởi lần trả sau, còn nợ của lần 40 và 5 ngày trước.
    await lui((await ban(K.no, 10, { thanh_toan: [] })).id, 60);
    await lui((await ban(K.no, 20, { thanh_toan: [] })).id, 40);
    await lui((await ban(K.no, 5, { thanh_toan: [] })).id, 5);
    await chu.post(`/api/doi-tac/${K.no}/thanh-toan`, { khoa_lap: khoa(), so_tien: 12_000 });
    for (const [k, n] of [['cu', 200], ['no', 90]] as const) await m.db.q('update doi_tac set tao_luc = tao_luc - make_interval(days => $2) where id = $1', [K[k], n]); // biome-ignore format: gọn
  });
  it('tổng bán chưa trừ trả, tổng bán trừ trả, ngày giao dịch cuối, số ngày nợ; hóa đơn hủy không tính', async () => {
    const d = Object.fromEntries((await ds('')).dong.map((x) => [x.id, x]));
    expect(d[K.moi!]).toMatchObject({ tong_ban: 100_000, tong_mua: 80_000, so_ngay_no: null });
    expect(d[K.cu!]).toMatchObject({ tong_ban: 400_000, tong_mua: 400_000 });
    expect(d[K.no!]).toMatchObject({ no: 23_000, so_ngay_no: 40 });
    expect(d[K.chua!]).toMatchObject({ tong_ban: 0, gd_cuoi: null, so_ngay_no: null });
    expect(new Date(d[K.cu!].gd_cuoi).toISOString().slice(0, 10)).toBe(new Date(Date.now() - 100 * 86400_000).toISOString().slice(0, 10));
  });
  it('số ngày nợ đúng bằng tuổi nợ ở trang Phân tích', async () => {
    const pt = (await chu.get('/api/phan-tich/khach-hang')).no.khach as { id: string; tuoi: number }[];
    const so = new Map((await ds('no_tu=1')).dong.map((d) => [d.id, d.so_ngay_no]));
    expect(pt.length).toBeGreaterThan(0);
    expect(pt.map((p) => [p.id, p.tuoi])).toEqual(pt.map((p) => [p.id, so.get(p.id)]));
  });
  it('dòng tổng bằng tổng các dòng', async () => {
    const r = await ds('');
    expect(r.dong.length).toBe(r.tong_so);
    for (const c of ['no', 'diem', 'tong_ban', 'tong_mua']) expect(r.tong[c], c).toBe(r.dong.reduce((a, d) => a + d[c], 0));
  });
  it.each([
    ['nhóm ở nhóm chính và nhóm thêm', () => 'nhom=Lọc chính', ['moi', 'cu']],
    ['nợ từ', () => 'no_tu=23000', ['no']],
    ['nợ đến', () => 'no_den=22999', ['moi', 'cu', 'chua']],
    ['số ngày nợ từ', () => 'ngay_no_tu=40', ['no']],
    ['số ngày nợ từ, quá', () => 'ngay_no_tu=41', []],
    ['số ngày nợ đến', () => 'ngay_no_den=40', ['no']],
    ['số ngày nợ đến, chưa tới', () => 'ngay_no_den=39', []],
    ['tổng bán từ', () => 'mua_tu=100000', ['moi', 'cu']],
    ['tổng bán đến', () => 'mua_den=99999', ['no', 'chua']],
    ['tổng bán trong khoảng ngày, có tiền', () => `mua_tu_ngay=${ngay(30)}&mua_tu=100000`, ['moi']],
    ['tổng bán trong khoảng ngày, đến tiền', () => `mua_tu_ngay=${ngay(50)}&mua_den_ngay=${ngay(1)}&mua_den=25000`, ['moi', 'cu', 'no', 'chua']],
    ['chỉ chọn khoảng ngày thì lấy người có mua', () => `mua_tu_ngay=${ngay(120)}&mua_den_ngay=${ngay(80)}`, ['cu']],
    ['ngày tạo từ', () => `tao_tu=${ngay(1)}`, ['moi', 'chua']],
    ['ngày tạo đến', () => `tao_den=${ngay(100)}`, ['cu']],
    ['ngày giao dịch cuối từ', () => `gd_tu=${ngay(5)}`, ['moi', 'no']],
    ['ngày giao dịch cuối đến', () => `gd_den=${ngay(100)}`, ['cu']],
    ['loại khách', () => 'loai_khach=cong_ty', ['cu']],
    ['giới tính', () => 'gioi_tinh=nam', ['moi']],
    ['chưa ghi giới tính', () => 'gioi_tinh=chua', ['no', 'chua']],
    ['sinh nhật hôm nay', () => 'sinh_nhat=hom_nay', ['moi']],
    ['sinh nhật 7 ngày tới', () => 'sinh_nhat=bay_ngay', ['moi']],
    ['sinh nhật tháng này', () => 'sinh_nhat=thang', ['moi']],
    ['sinh nhật tháng sau', () => 'sinh_nhat=thang_sau', []],
    ['tỉnh, thành phố', () => 'khu_vuc=Gia Lai', ['moi']],
    ['mua trong 6 ngày qua', () => 'mua_trong_ngay=6', ['moi', 'no']],
    ['mua trong 5 ngày qua', () => 'mua_trong_ngay=5', ['moi']],
    ['100 ngày chưa quay lại', () => 'vang_ngay=100', ['cu']],
    ['101 ngày chưa quay lại', () => 'vang_ngay=101', []],
    ['khách mới trong 91 ngày', () => 'moi_trong_ngay=91', ['moi', 'no', 'chua']],
    ['khách mới trong 90 ngày', () => 'moi_trong_ngay=90', ['moi', 'chua']],
  ])('lọc %s', async (_t, q, muon) => {
    expect(await ra(q())).toEqual(muon);
  });
  it('lọc theo người tạo, người phụ trách', async () => {
    const nv = Object.fromEntries((await m.db.q<{ ten: string; id: string }>('select ten, id from nguoi_dung')).map((n) => [n.ten, n.id]));
    expect(await ra(`phu_trach=${nv.quanly}`)).toEqual(['moi']);
    expect(await ra(`nguoi_tao=${nv.chu}`)).toEqual(Object.keys(K));
    expect(await ra(`nguoi_tao=${nv.quanly}`)).toEqual([]);
  });
  it('lọc theo khoảng ngày thì có thêm tổng bán của riêng khoảng đó', async () => {
    const d = (await ds(`mua_tu_ngay=${ngay(45)}&mua_den_ngay=${ngay(30)}`)).dong;
    expect(d.map((x) => [x.id, x.ban_ky, x.tong_ban])).toEqual([[K.no, 20_000, 35_000]]);
  });
  it.each(['tong_ban', 'tong_mua', 'gd_cuoi', 'so_ngay_no', 'diem', 'tao_luc', 'ngay_sinh', 'no'])(
    'sắp theo %s hai chiều, trống nằm cuối',
    async (c) => {
      for (const chieu of ['asc', 'desc']) {
        const v = (await ds(`sap=${c}:${chieu}`)).dong.map((d) => d[c]);
        const co = v.filter((x) => x !== null);
        expect(v.slice(0, co.length)).toEqual(co);
        const dung = [...co].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
        expect(co).toEqual(chieu === 'asc' ? dung : dung.reverse());
      }
    },
  );
  it('nhà cung cấp: tổng mua, tổng mua trừ trả, lọc theo tổng mua, theo nhóm', async () => {
    const a = await id({ loai: 'ncc', ten: 'Nguồn lớn', nhom: 'Nguồn A' });
    const b = await id({ loai: 'ncc', ten: 'Nguồn nhỏ', nhom: 'Nguồn B' });
    const nhap = (ncc: string, sl: number) => chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ncc_id: ncc, dong: [{ don_vi_id: hang.dv, so_luong: sl, don_gia: 500 }] }); // biome-ignore format: gọn
    const p = await nhap(a, 100);
    await nhap(b, 10);
    const goc = (await chu.get(`/api/chung-tu/${p.id}`)).dong[0].id;
    await chu.post('/api/tra-nhap', { khoa_lap: khoa(), phieu_nhap_id: p.id, dong: [{ dong_goc_id: goc, so_luong: 40 }] });
    const r = await ds('mua_tu=50000', chu, 'ncc');
    expect(r.dong.map((d) => [d.id, d.tong_ban, d.tong_mua, d.no])).toEqual([[a, 50_000, 30_000, 30_000]]);
    expect((await ds('nhom=Nguồn B', chu, 'ncc')).dong.map((d) => d.id)).toEqual([b]);
    expect((await ds(`mua_tu_ngay=${ngay(0)}&mua_den=5000`, chu, 'ncc')).dong.some((d) => d.id === b)).toBe(true);
  });
});

describe('nhóm', () => {
  it('nhóm thêm không đổi giảm giá, bảng giá; đổi tên, xóa nhóm cập nhật cả nhóm thêm và điều kiện đã lưu', async () => {
    const [g] = [await chu.post('/api/nhom-khach', { ten: 'Đại lý thử', giam: 10 })];
    await chu.post('/api/nhom-khach', { ten: 'Thân thiết một', giam: 1 });
    const k = await them({ ten: 'Nhiều nhóm', nhom: 'Thân thiết một', nhom_phu: ['Đại lý thử', 'Thân thiết một', 'Đại lý thử', 'Mới gõ một'] });
    expect(await doc(k.ma)).toMatchObject({ nhom: 'Thân thiết một', nhom_phu: ['Đại lý thử', 'Mới gõ một'], nhom_giam: '1.00' });
    const dk = await chu.post('/api/nhom-dieu-kien', { ten: 'Theo đại lý', dieu_kien: { nhom: 'Đại lý thử' } });
    const nhom = async () => Object.fromEntries((await chu.get('/api/nhom-khach')).map((n: any) => [n.ten, n.so_khach]));
    expect(await nhom()).toMatchObject({ 'Đại lý thử': 1, 'Mới gõ một': 1, 'Thân thiết một': 1 });
    await chu.put(`/api/nhom-khach/${g.id}`, { ten: 'Đại lý đổi tên', giam: 10 });
    expect((await doc(k.ma)).nhom_phu).toEqual(['Đại lý đổi tên', 'Mới gõ một']);
    expect((await chu.get('/api/nhom-dieu-kien?dem=1')).find((n: any) => n.id === dk.id)).toMatchObject({
      dieu_kien: { nhom: 'Đại lý đổi tên' },
      so_khach: 1,
    });
    await m.db.q('delete from nhom_dieu_kien where id = $1', [dk.id]);
    await chu.thu('DELETE', `/api/nhom-khach/${g.id}`);
    expect(await doc(k.ma)).toMatchObject({ nhom: 'Thân thiết một', nhom_phu: ['Mới gõ một'] });
  });
  it('tự lên nhóm theo tổng mua vẫn chạy và không đụng nhóm thêm', async () => {
    const n = await chu.post('/api/nhom-khach', { ten: 'Mua nhiều', giam: 0, mua_tu: 900_000 });
    const k = await them({ ten: 'Sẽ lên nhóm', nhom_phu: ['Mới gõ'] });
    await ban(k.id, 900);
    expect(await doc(k.ma)).toMatchObject({ nhom: 'Mua nhiều', nhom_phu: ['Mới gõ'] });
    await chu.thu('DELETE', `/api/nhom-khach/${n.id}`);
  });
  it('người không có quyền giảm giá: xếp nhóm thêm được, xếp nhóm chính được giảm giá thì không', async () => {
    await chu.post('/api/nhom-khach', { ten: 'Thân thiết hai', giam: 1 });
    const n = await m.vao('thungan');
    const o = (x: object) => n.thu('POST', '/api/doi-tac', { loai: 'khach', ten: 'Xếp nhóm', ...x });
    expect((await o({ nhom: 'Thân thiết hai' })).status).toBe(403);
    expect((await o({ nhom_phu: ['Thân thiết hai'] })).status).toBe(200);
  });
  it('nhóm nhà cung cấp: thêm, sửa, xóa, gõ tại chỗ; đổi tên thì nhà cung cấp theo tên mới', async () => {
    const n = await them({ loai: 'ncc', ten: 'Nguồn có nhóm', nhom: 'Gõ tại chỗ' });
    const xem = async (ten: string) => (await chu.get('/api/nhom-ncc')).find((x: any) => x.ten === ten);
    const g = await xem('Gõ tại chỗ');
    expect(g).toMatchObject({ so_ncc: 1 });
    expect((await chu.get('/api/nhom-khach')).some((x: any) => x.ten === 'Gõ tại chỗ')).toBe(false);
    await chu.put(`/api/nhom-ncc/${g.id}`, { ten: 'Nhóm đổi tên', ghi_chu: 'Ghi thử' });
    expect(await xem('Nhóm đổi tên')).toMatchObject({ so_ncc: 1, ghi_chu: 'Ghi thử' });
    expect((await doc(n.ma, chu, 'ncc')).nhom).toBe('Nhóm đổi tên');
    expect((await chu.thu('POST', '/api/nhom-ncc', { ten: 'Nhóm đổi tên' })).body.loi).toBe('Tên nhóm nhà cung cấp đã có');
    await chu.thu('DELETE', `/api/nhom-ncc/${g.id}`);
    expect((await doc(n.ma, chu, 'ncc')).nhom).toBe('');
  });
  it('nhóm theo điều kiện: có sẵn bốn mẫu, đếm đúng bằng danh sách lọc, chỉ nhận đúng các ô của bộ lọc', async () => {
    const [lau, moi] = [await id({ ten: 'Điều kiện nợ lâu' }), await id({ ten: 'Điều kiện nợ mới' })];
    await lui((await ban(lau, 1, { thanh_toan: [] })).id, 52);
    await ban(moi, 1, { thanh_toan: [] });
    const mau = await chu.get('/api/nhom-dieu-kien?dem=1');
    expect(mau.filter((n: any) => n.mau)).toHaveLength(4);
    const n = await chu.post('/api/nhom-dieu-kien', { ten: 'Nợ lâu', dieu_kien: { no_tu: 1, ngay_no_tu: 30 } });
    for (const x of await chu.get('/api/nhom-dieu-kien?dem=1')) {
      const q = new URLSearchParams(Object.entries(x.dieu_kien).map(([k, v]) => [k, String(v)])).toString();
      expect(x.so_khach, x.ten).toBe((await ds(q)).tong_so);
    }
    const no = (await ds('no_tu=1&ngay_no_tu=30')).dong.map((d) => d.id);
    expect([no.includes(lau), no.includes(moi)]).toEqual([true, false]);
    expect((await chu.get('/api/nhom-dieu-kien?dem=1')).find((x: any) => x.id === n.id).so_khach).toBe(no.length);
    expect((await chu.thu('POST', '/api/nhom-dieu-kien', { ten: 'Lạ', dieu_kien: { la: 1 } })).status).toBe(400);
    expect((await chu.thu('PUT', '/api/nhom-dieu-kien/mua-gan-day', { ten: 'Sửa mẫu', dieu_kien: {} })).status).toBe(400);
    // Người chỉ bán hàng không được đếm nhóm sinh nhật.
    const dem = await (await m.vao('thungan2')).get('/api/nhom-dieu-kien?dem=1');
    expect(dem.find((x: any) => x.id === 'sinh-nhat-thang-nay').so_khach).toBeNull();
    expect(dem.find((x: any) => x.id === 'khach-moi').so_khach).toBeGreaterThan(0);
  });
});

describe('ô bắt buộc của khách', () => {
  afterAll(() => chu.put('/api/thiet-lap', { khach_bat_buoc: [] }));
  it('thêm, sửa, nhập file đều phải đủ ô; nhà cung cấp, bên giao và khách ngừng giao dịch không bị đòi', async () => {
    const k = await them({ ten: 'Có trước khi bắt buộc' });
    await chu.put('/api/thiet-lap', { khach_bat_buoc: ['sdt', 'ngay_sinh', 'nhom'] });
    const r = await chu.thu('POST', '/api/doi-tac', { loai: 'khach', ten: 'Thiếu ô', sdt: '0917000001' });
    expect(r).toMatchObject({ status: 400, body: { thieu: ['ngay_sinh', 'nhom'], loi: expect.stringContaining('Ngày sinh, Nhóm') } });
    expect((await chu.thu('PUT', `/api/doi-tac/${k.id}`, { loai: 'khach', ten: 'Có trước' })).status).toBe(400);
    await chu.put(`/api/doi-tac/${k.id}`, { loai: 'khach', ten: 'Có trước', hoat_dong: false });
    expect((await chu.thu('PUT', `/api/doi-tac/${k.id}`, { loai: 'khach', ten: 'Có trước', hoat_dong: true })).status).toBe(400);
    await them({ ten: 'Đủ ô', sdt: '0917000001', ngay_sinh: '1999-01-01', nhom: 'Mới gõ' });
    await them({ loai: 'ncc', ten: 'Nguồn không bị đòi' });
    await them({ loai: 'giao_hang', ten: 'Bên giao không bị đòi' });
    const f = await chu.post('/api/doi-tac/nhap-file', { loai: 'khach', thu: true, dong: [{ ten: 'Từ file', sdt: '0917000002' }] });
    expect(f.loi).toEqual([{ dong: 0, loi: expect.stringContaining('Ngày sinh, Nhóm') }]);
  });
});

describe('nhập từ file', () => {
  const nhap = (dong: object[], o: object = {}) => chu.post('/api/doi-tac/nhap-file', { loai: 'khach', thu: false, trung: 'cap_nhat', dong, ...o });
  it('thử trước không ghi gì; ghi thật thì đủ ô, sửa lại kiểu gõ của Excel; không nhận nợ, điểm', async () => {
    const dong = [
      { ma: 'KFILE1', ten: 'Khách file một', sdt: 918000001, cccd: 79190000018, ma_so_thue: 101234567, ngay_sinh: '5/3/1988', gioi_tinh: 'Nữ', loai_khach: 'Công ty', ten_cong_ty: 'Cty File', email: 'file@vidu.vn', facebook: 'fb', dia_chi: 'Đường File', khu_vuc: 'Cà Mau', phuong_xa: 'Xã File', nhom: 'Nhóm file', nhom_phu: 'File X; File Y', ghi_chu: 'Ghi', no: 5_000_000, diem: 99, no_toi_da: 7 }, // biome-ignore format: gọn
      { ten: 'Khách file hai' },
    ];
    expect(await nhap(dong, { thu: true })).toEqual({ loi: [], moi: 2, sua: 0, bo_qua: 0, da_ghi: false });
    expect(await doc('KFILE1')).toBeUndefined();
    expect(await nhap(dong)).toMatchObject({ moi: 2, da_ghi: true });
    expect(await doc('KFILE1')).toMatchObject({ ten: 'Khách file một', sdt: '0918000001', cccd: '079190000018', ma_so_thue: '0101234567', ngay_sinh: '1988-03-05', gioi_tinh: 'nu', loai_khach: 'cong_ty', ten_cong_ty: 'Cty File', email: 'file@vidu.vn', facebook: 'fb', dia_chi: 'Đường File', khu_vuc: 'Cà Mau', phuong_xa: 'Xã File', nhom: 'Nhóm file', nhom_phu: ['File X', 'File Y'], ghi_chu: 'Ghi', no: 0, diem: 0, no_toi_da: 0, nguoi_tao: 'chu' }); // biome-ignore format: gọn
  });
  it('trùng mã hoặc số điện thoại: cập nhật thì chỉ đổi ô có ghi, bỏ qua thì giữ nguyên', async () => {
    await them({
      ma: 'KFILE3',
      ten: 'Khách file ba',
      sdt: '0918000021',
      email: 'file@vidu.vn',
      cccd: '079190000028',
      nhom_phu: ['File X', 'File Y'],
    });
    const dong = [{ sdt: '0918 000 021', ten: 'Tên mới', ghi_chu: 'Đổi' }];
    expect(await nhap(dong, { trung: 'bo_qua' })).toMatchObject({ moi: 0, sua: 0, bo_qua: 1, da_ghi: true });
    expect((await doc('KFILE3')).ten).toBe('Khách file ba');
    expect(await nhap(dong)).toMatchObject({ moi: 0, sua: 1, bo_qua: 0 });
    expect(await doc('KFILE3')).toMatchObject({
      ten: 'Tên mới',
      ghi_chu: 'Đổi',
      email: 'file@vidu.vn',
      cccd: '079190000028',
      nhom_phu: ['File X', 'File Y'],
    });
    await nhap([{ ma: 'kfile3', ten: 'Theo mã', sdt: '0918000009' }]);
    expect(await doc('KFILE3')).toMatchObject({ ten: 'Theo mã', sdt: '0918000009' });
  });
  it('một dòng sai thì không ghi dòng nào, và nói rõ dòng nào sai ô nào', async () => {
    await them({ ma: 'KFILE2', ten: 'Chủ số khác', sdt: '0918000005', sdt2: '0918000006' });
    await them({ ma: 'KFILE4', ten: 'Mã bị gõ nhầm số' });
    await them({ loai: 'ncc', ma: 'NFILE', ten: 'Nguồn' });
    const r = await nhap([
      { ten: 'Dòng đúng' },
      { ten: '' , sdt: '0918000031' },
      { ten: 'Sai ngày', ngay_sinh: '31/02/2000' },
      { ten: 'Sai giới', gioi_tinh: 'Khác' },
      { ten: 'Sai số', sdt: 'abc' },
      { ma: 'KFILE4', ten: 'Mã một, số người khác', sdt: '0918000006' },
      { ma: 'MOI99', ten: 'Mã mới, số đã có', sdt: '0918000005' },
      { ma: 'NFILE', ten: 'Mã của nhà cung cấp' },
      { ten: 'Trùng trong file', sdt: '0918000040' },
      { ten: 'Trùng trong file', sdt2: '0918000040', dong_file: 12 },
    ]); // biome-ignore format: gọn
    expect(r.da_ghi).toBe(false);
    expect(r.loi.map((l: any) => l.dong)).toEqual([1, 2, 3, 4, 5, 6, 7, 9]);
    const cau = Object.fromEntries(r.loi.map((l: any) => [l.dong, l.loi]));
    expect([cau[1], cau[2], cau[3], cau[4]]).toEqual([expect.stringContaining('Tên'), expect.stringContaining('Ngày sinh'), expect.stringContaining('Giới tính'), expect.stringContaining('Điện thoại')]); // biome-ignore format: gọn
    expect(cau[5]).toMatch(/2 hồ sơ/);
    expect(cau[6]).toMatch(/KFILE2/);
    expect(cau[9]).toMatch(/trùng với dòng 9/);
    expect((await ds('q=Dòng đúng')).tong_so).toBe(0);
  });
  it('thu ngân không đưa khách vào nhóm được giảm giá qua file; không có quyền thì không nhập được nhà cung cấp', async () => {
    await chu.post('/api/nhom-khach', { ten: 'Thân thiết ba', giam: 1 });
    const n = await m.vao('thungan');
    const g = (o: object) => n.thu('POST', '/api/doi-tac/nhap-file', { thu: false, dong: [{ ten: 'Lách', nhom: 'Thân thiết ba' }], ...o });
    expect((await g({ loai: 'khach' })).body).toMatchObject({ da_ghi: false, loi: [{ loi: expect.stringContaining('giảm giá') }] });
    expect((await g({ loai: 'ncc' })).status).toBe(403);
  });
  it('nhập nhà cung cấp', async () => {
    expect(await nhap([{ ma: 'NF1', ten: 'Nguồn file', nhom: 'Nguồn từ file', sdt: '0918000050' }], { loai: 'ncc' })).toMatchObject({
      moi: 1,
      da_ghi: true,
    });
    expect(await doc('NF1', chu, 'ncc')).toMatchObject({ nhom: 'Nguồn từ file', sdt: '0918000050' });
    expect((await chu.get('/api/nhom-ncc')).some((n: any) => n.ten === 'Nguồn từ file')).toBe(true);
  });
});

describe('khách cũng là nhà cung cấp, cấn trừ nợ', () => {
  const no = async (i: string) => (await chu.get(`/api/doi-tac/${i}/so-no`)).doi_tac.no;
  const quy = async () => (await chu.get(`/api/so-quy?tu=${homNay()}&den=${homNay()}`)).tong.ton;
  it('nối với nhà cung cấp có sẵn hoặc tạo mới, một nhà cung cấp chỉ của một khách, gỡ nối được', async () => {
    const k = await them({ ten: 'Hai vai', sdt: '0919000001', cccd: '079190000019', khu_vuc: 'Gia Lai' });
    const n = await chu.post(`/api/doi-tac/${k.id}/cung-la`, { tao_moi: true });
    expect(await doc(n.ma, chu, 'ncc')).toMatchObject({ ten: 'Hai vai', sdt: '0919000001', cccd: '079190000019', khu_vuc: 'Gia Lai', no: 0, cung_la: { id: k.id, ma: k.ma } }); // biome-ignore format: gọn
    expect((await doc(k.ma)).cung_la).toMatchObject({ id: n.id, ma: n.ma, no: 0 });
    const k2 = await them({ ten: 'Người khác' });
    expect((await chu.thu('POST', `/api/doi-tac/${k2.id}/cung-la`, { ncc_id: n.id })).status).toBe(409);
    expect((await chu.thu('POST', `/api/doi-tac/${k2.id}/cung-la`, { ncc_id: k.id })).status).toBe(400);
    await chu.post(`/api/doi-tac/${k.id}/cung-la`, {});
    expect((await doc(k.ma)).cung_la).toBeNull();
    await chu.post(`/api/doi-tac/${k2.id}/cung-la`, { ncc_id: n.id });
    expect((await doc(k2.ma)).cung_la.id).toBe(n.id);
  });
  it('cấn trừ: hai sổ nợ cùng giảm, quỹ không đổi, không quá số nợ nhỏ hơn, báo cáo công nợ vẫn khớp, đối soát sạch và bắt được dòng lệch', async () => {
    const k = await them({ ten: 'Cấn trừ' });
    const { id: ncc } = await chu.post(`/api/doi-tac/${k.id}/cung-la`, { tao_moi: true });
    const tru = (so_tien: number, n = chu) => n.thu('POST', `/api/doi-tac/${k.id}/can-tru`, { so_tien });
    expect((await tru(1)).status, 'chưa ai nợ ai').toBe(409);
    await ban(k.id, 50, { thanh_toan: [] });
    await chu.post('/api/nhap-hang', {
      cho_quy_am: true,
      khoa_lap: khoa(),
      hoan_thanh: true,
      ncc_id: ncc,
      dong: [{ don_vi_id: hang.dv, so_luong: 60, don_gia: 500 }],
    });
    const truoc = await quy();
    expect((await tru(30_001)).body.loi).toContain('30.000');
    expect((await tru(1000, await m.vao('thungan'))).status).toBe(403);
    const r = await tru(20_000);
    expect(r.body).toMatchObject({ no_khach: 30_000, no_ncc: 10_000 });
    expect([await no(k.id), await no(ncc), await quy()]).toEqual([30_000, 10_000, truoc]);
    // Hai lệnh cùng lúc: chỉ trừ được một lần.
    expect((await Promise.all([tru(10_000), tru(10_000)])).map((x) => x.status).sort()).toEqual([200, 409]);
    expect([await no(k.id), await no(ncc)]).toEqual([20_000, 0]);
    const so = (await chu.get(`/api/doi-tac/${k.id}/so-no`)).dong;
    expect(so.filter((d: any) => d.loai === 'can_tru').map((d: any) => d.so_tien)).toEqual([-10_000, -20_000]);
    for (const loai of ['khach', 'ncc']) {
      const { tong } = await chu.get(`/api/bao-cao/cong-no?loai=${loai}&tu=${homNay()}&den=${homNay()}&co=200`);
      expect(tong.dau + tong.tang - tong.giam, loai).toBe(tong.cuoi);
    }
    const muc = async () => (await doiSoat(m.db, m.a)).find((x) => x.ma === 'can_tru')!;
    expect(await muc()).toMatchObject({ so_sach: -30_000 - 0, chung_tu: -30_000, lech: [] });
    await m.db
      .tx(async (t) => {
        await t.q(`set local session_replication_role = 'replica'`);
        await t.q(`update so_no set so_tien = so_tien - 1 where ma = $1 and doi_tac_id = $2`, [r.body.ma, k.id]);
        expect((await doiSoat(t, m.a)).find((x) => x.ma === 'can_tru')!.lech.map((l) => l.ten)).toEqual([r.body.ma]);
        throw new Error('trả lại như cũ');
      })
      .catch((e) => expect(e.message).toBe('trả lại như cũ'));
  });
});

it('xóa dữ liệu cá nhân xóa cả mọi ô mới và ảnh; hồ sơ nhà cung cấp đã nối không bị đụng', async () => {
  const k = await them({ ten: 'Sẽ quên', ...DAY_DU, sdt: '0920000001', sdt2: '0920000002', anh: ANH });
  const n = await chu.post(`/api/doi-tac/${k.id}/cung-la`, { tao_moi: false, ncc_id: (await them({ loai: 'ncc', ten: 'Nguồn của người quên' })).id });
  await m.db.q(`insert into lenh_da_ghi (khoa, duong, nguoi_dung_id, ket_qua) select $1, 'POST /api/doi-tac', id, $2::jsonb from nguoi_dung where ten = 'chu'`, [khoa(), JSON.stringify(k)]); // biome-ignore format: gọn
  await chu.post(`/api/doi-tac/${k.id}/xoa-du-lieu`, {});
  const [d] = await m.db.q('select * from doi_tac where id = $1', [k.id]);
  expect(d).toMatchObject({ ten: 'Khách đã xóa', sdt: '', sdt2: '', ngay_sinh: null, gioi_tinh: '', facebook: '', khu_vuc: '', phuong_xa: '', loai_khach: 'ca_nhan', ten_cong_ty: '', cccd: '', anh: '', phu_trach_id: null, nhom_phu: [], xuat_hd: {}, dia_chi_khac: [], cung_la_id: null }); // biome-ignore format: gọn
  for (const { t } of await m.db.q<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public'`))
    expect(await m.db.q(`select 1 from ${t} x where x::text ~ '0920000001|0920000002|Sẽ quên' limit 1`), t).toEqual([]);
  expect((await doc(n.ma, chu, 'ncc')).ten).toBe('Nguồn của người quên');
});
