// Các chỗ sửa ở bản 1.6.7 và 1.6.8, phần máy chủ: giờ bán lúc mất mạng, tài khoản và đối tác đã ngừng, serial, hai người cùng sửa một hồ sơ.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BoDem } from '../server/chan.ts';
import { doiSoat } from '../server/doi-soat.ts';
import { dung, HUY, homNay, khoa, kiemSo, type May, MK, type Nguoi, taoHang, tm } from './giup.ts';

let m: May;
let chu: Nguoi;
let quanLy: Nguoi;
let thuNgan: Nguoi;
const ngayLech = (n: number) => new Date(Date.now() + 7 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);
const luc = (n: number, gio = '20:00') => `${ngayLech(n)}T${gio}:00+07:00`;
const ten = (t: string) => `${t} ${khoa().slice(0, 6)}`;
const hang = (o: object = {}) => taoHang(chu, ten('Hàng'), { gia_ban: 100_000, ton_dau: 1000, gia_von_dau: 60_000, ...o });
const doiTac = async (loai: string, o: object = {}) =>
  (await chu.post('/api/doi-tac', { loai, ten: ten(loai), ...o })) as { id: string; ten: string };
const dong = (h: { dv: string }, so_luong = 1, giam_gia = 0, don_gia = 100_000) => ({ don_vi_id: h.dv, so_luong, don_gia, giam_gia });
const ban = (n: Nguoi, d: object[], tong: number, o: object = {}) =>
  n.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: d, thanh_toan: tong ? tm(tong) : [], ...o });
const nganHang = async (o: object = {}) => {
  const b = { loai: 'ngan_hang', ten: ten('NH'), so_tai_khoan: '111122223333', ...o };
  const { id } = await chu.post('/api/tai-khoan-quy', b);
  return { id: id as string, ten: b.ten, doi: (them: object) => chu.put(`/api/tai-khoan-quy/${id}`, { ...b, ...them }) };
};
const ck = (tk: string, so_tien = 100_000) => [{ phuong_thuc: 'chuyen_khoan', so_tien, tai_khoan_id: tk }];
const du = async (tk: string) =>
  (
    await m.db.q<{ n: number }>(
      `select coalesce(sum(case chieu when 'thu' then so_tien else -so_tien end), 0)::bigint as n from phieu_quy where tai_khoan_id = $1`,
      [tk],
    )
  )[0]!.n;

beforeAll(async () => {
  m = await dung();
  [chu, quanLy, thuNgan] = [await m.vao('chu'), await m.vao('quanly'), await m.vao('thungan')];
  // Có sẵn tiền trong két để các bài chi tiền không phải hỏi lại.
  await ban(chu, [dong(await hang(), 500)], 50_000_000);
});
afterAll(async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
  await m.don();
});

describe('bảng đo tốc độ', () => {
  it('chỉ có tên lệnh của app, địa chỉ nào app không có thì gộp một dòng', async () => {
    const truoc = (await chu.get('/api/do-luong')).duong.length;
    for (let i = 0; i < 300; i++) {
      await m.app.request(`/api/khong-co-${i}`);
      if (i < 20) await chu.thu('GET', `/api/khong-co-${i}`);
    }
    await chu.thu('GET', `/api/chung-tu/${khoa()}`); // có lệnh này, chỉ không có phiếu này
    const h = await hang();
    await chu.get(`/api/hang-hoa/${h.id}`);
    const ds = (await chu.get('/api/do-luong')).duong.map((x: { duong: string }) => x.duong) as string[];
    expect(ds.filter((d) => d.includes('khong-co'))).toEqual([]);
    expect(ds).toContain('GET /api/hang-hoa/:id');
    expect(ds).toContain('không có');
    expect(ds.length).toBeLessThan(truoc + 6);
  });
});

describe('bộ đếm lượt gọi', () => {
  it('rất nhiều địa chỉ cùng lúc: khóa hết hạn vẫn được dọn, nhưng không duyệt cả bảng ở mỗi lệnh', () => {
    const b = new BoDem();
    const t0 = 1_000_000;
    for (let i = 0; i < 50_001; i++) b.them(`cu${i}`, 5, t0);
    const duyet = vi.spyOn(Map.prototype, Symbol.iterator);
    try {
      for (let i = 0; i < 300; i++) b.them(`moi${i}`, 5, t0 + 100 + i);
      expect(duyet.mock.calls.length).toBeLessThanOrEqual(1);
    } finally {
      duyet.mockRestore();
    }
    // Hơn một phút sau, lệnh đầu tiên dọn sạch các khóa đã hết hạn.
    b.them('sau', 5, t0 + 70_000);
    expect((b as unknown as { o: Map<string, unknown> }).o.size).toBe(1);
    // Đếm vẫn đúng: quá mức thì phải đợi.
    for (let i = 0; i < 4; i++) expect(b.them('sau', 5, t0 + 70_001)).toBe(0);
    expect(b.them('sau', 5, t0 + 70_002)).toBeGreaterThan(0);
  });
});

describe('số trang', () => {
  it.each(['1e300', '99999999999999999999', 'Infinity', '-5', '0', 'abc', '1.5'])('gõ %s ở địa chỉ thì vẫn trả danh sách', async (t) => {
    for (const o of [`trang=${t}&co=15`, `trang=1&co=${t}`]) expect((await chu.thu('GET', `/api/hang-hoa?${o}`)).status).toBe(200);
  });
});

describe('tài khoản quỹ đã ngừng', () => {
  it('không nhận khoản thu, chi mới; hủy phiếu cũ thì tiền vẫn về đúng tài khoản đó', async () => {
    const tk = await nganHang();
    const h = await hang();
    const a = await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [dong(h, 2)], thanh_toan: ck(tk.id, 200_000) });
    const b = await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [dong(h)], thanh_toan: ck(tk.id) });
    await tk.doi({ hoat_dong: false });
    const cau = `Tài khoản ${tk.ten} đã ngừng dùng. Hãy chọn tài khoản khác`;
    const moi = await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [dong(h)], thanh_toan: ck(tk.id) });
    expect([moi.status, moi.body.loi]).toEqual([409, cau]);
    const k = await doiTac('khach');
    await ban(chu, [dong(h)], 0, { khach_id: k.id });
    const no = await chu.thu('POST', `/api/doi-tac/${k.id}/thanh-toan`, { khoa_lap: khoa(), so_tien: 50_000, phuong_thuc: 'chuyen_khoan', tai_khoan_id: tk.id }); // biome-ignore format: gọn
    expect([no.status, no.body.loi]).toEqual([409, cau]);
    expect(await du(tk.id)).toBe(300_000);
    await chu.post(`/api/chung-tu/${b.id}/huy`, { ly_do: 'Bài thử' });
    expect(await du(tk.id)).toBe(200_000);
    // Sửa hóa đơn cũ mà tiền vẫn nằm ở tài khoản đó thì ghi được; chuyển sang một tài khoản khác cũng đã ngừng thì không.
    const sua = (tkMoi: string, thay: string) =>
      chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [dong(h, 2)], thanh_toan: ck(tkMoi, 200_000), thay_cho_id: thay, ghi_chu: 'đổi' });
    const khac = await nganHang();
    await khac.doi({ hoat_dong: false });
    expect((await sua(khac.id, a.id)).body.loi).toContain(`${khac.ten} đã ngừng dùng`);
    expect((await sua(tk.id, a.id)).status).toBe(200);
    expect([await du(tk.id), await du(khac.id)]).toEqual([200_000, 0]);
  });
  it('tài khoản không còn dùng ở chi nhánh: sửa hóa đơn cũ được, lập hóa đơn mới thì không', async () => {
    const tk = await nganHang();
    const h = await hang();
    const a = await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [dong(h)], thanh_toan: ck(tk.id) });
    await tk.doi({ chi_nhanh_ids: [m.b] });
    const b = { dong: [dong(h, 2)], thanh_toan: ck(tk.id, 200_000) };
    const moi = await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), ...b });
    expect([moi.status, moi.body.loi]).toEqual([409, `Tài khoản ${tk.ten} không dùng ở chi nhánh này. Hãy chọn tài khoản khác`]);
    expect((await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), ...b, thay_cho_id: a.id })).status).toBe(200);
    expect(await du(tk.id)).toBe(200_000);
  });
});

describe('hóa đơn bán lúc mất mạng: mọi điều kiện theo ngày lấy ngày bán, không lấy ngày gửi lên', () => {
  const kmHang = (h: { id: string }, tu: number, den: number, o: object = {}) =>
    chu.post('/api/khuyen-mai', {
      ten: ten('KM'),
      pham_vi: 'hang',
      hang_hoa_id: h.id,
      muc: 10,
      tu_ngay: ngayLech(tu),
      den_ngay: ngayLech(den),
      ...o,
    });
  it('khuyến mại hết hôm qua: bán hôm qua được giảm, bán hôm nay thì không', async () => {
    const h = await hang();
    await kmHang(h, -3, -1);
    const r = await ban(thuNgan, [dong(h, 1, 10_000)], 90_000, { mat_mang_luc: luc(-1) });
    expect([r.status, r.body.loi]).toEqual([200, undefined]);
    expect((await chu.get(`/api/chung-tu/${r.body.id}`)).khuyen_mai).toMatch(/^KM /);
    expect((await ban(thuNgan, [dong(h, 1, 10_000)], 90_000, { mat_mang_luc: new Date().toISOString() })).status).toBe(403);
    expect((await ban(thuNgan, [dong(h, 1, 10_000)], 90_000)).status).toBe(403);
  });
  it('khuyến mại bắt đầu hôm nay: hóa đơn bán hôm qua không được giảm', async () => {
    const h = await hang();
    await kmHang(h, 0, 3);
    expect((await ban(thuNgan, [dong(h, 1, 10_000)], 90_000, { mat_mang_luc: luc(-1) })).status).toBe(403);
    expect((await ban(thuNgan, [dong(h, 1, 10_000)], 90_000)).status).toBe(200);
  });
  it('khuyến mại đúng ngày sinh: bán đúng ngày sinh hôm qua thì được giảm, hôm nay thì không', async () => {
    const h = await hang();
    await kmHang(h, -3, 3, { sinh_nhat: 'ngay' });
    const k = await doiTac('khach', { ngay_sinh: `1990${ngayLech(-1).slice(4)}` });
    const d = [dong(h, 1, 10_000)];
    expect((await ban(thuNgan, d, 90_000, { khach_id: k.id, mat_mang_luc: luc(-1) })).status).toBe(200);
    expect((await ban(thuNgan, d, 90_000, { khach_id: k.id })).status).toBe(403);
  });
  it('đồng hồ máy bán chạy nhanh nên giờ bán nằm ở tương lai: coi như vừa bán, hóa đơn không kẹt lại trên máy', async () => {
    const h = await hang();
    await kmHang(h, 1, 3);
    const truoc = Date.now();
    const r = await ban(thuNgan, [dong(h)], 100_000, { mat_mang_luc: luc(1) });
    expect([r.status, r.body.loi]).toEqual([200, undefined]);
    const ghi = Date.parse((await chu.get(`/api/chung-tu/${r.body.id}`)).mat_mang_luc);
    expect(ghi).toBeGreaterThanOrEqual(truoc);
    expect(ghi).toBeLessThanOrEqual(Date.now());
    // Khuyến mại ngày mai mới chạy: vặn đồng hồ sang ngày mai cũng không được giảm.
    expect((await ban(thuNgan, [dong(h, 1, 10_000)], 90_000, { mat_mang_luc: luc(1) })).status).toBe(403);
  });
  it('câu trả lời nào của máy chủ cũng kèm giờ để máy bán so đồng hồ, kể cả lúc báo lỗi', async () => {
    for (const [url, ma] of [
      ['/api/song', 200],
      ['/api/toi', 401],
      ['/api/khong-co', 401],
    ] as const) {
      const truoc = Date.now();
      const r = await m.app.request(url);
      const gio = Number(r.headers.get('x-gio'));
      expect([url, r.status, gio >= truoc && gio <= Date.now()]).toEqual([url, ma, true]);
    }
  });
  it('voucher: còn hạn lúc bán thì nhận, hết hạn trước lúc bán hoặc chưa tới ngày thì không', async () => {
    const h = await hang();
    const voucher = async (den: number, tu?: number) => {
      const ma = `V${khoa().slice(0, 7).toUpperCase()}`;
      await chu.post('/api/voucher', { ma, so_luong: 1, giam: 20_000, den_ngay: ngayLech(den) });
      if (tu !== undefined) await m.db.q('update voucher set tu_ngay = $2::date where ma = $1', [ma, ngayLech(tu)]);
      return ma;
    };
    const thu = async (ma: string, o: object = {}) => {
      const r = await ban(thuNgan, [dong(h)], 80_000, { voucher: ma, giam_gia: 20_000, ...o });
      return [r.status, r.body.loi];
    };
    const [homQua, homKia, mai] = [await voucher(-1), await voucher(-2), await voucher(5, 0)];
    expect(await thu(homQua)).toEqual([409, `Voucher ${homQua} đã hết hạn`]);
    expect(await thu(homQua, { mat_mang_luc: luc(-1) })).toEqual([200, undefined]);
    expect(await thu(homKia, { mat_mang_luc: luc(-1) })).toEqual([409, `Voucher ${homKia} đã hết hạn`]);
    expect(await thu(homKia, { mat_mang_luc: new Date().toISOString() })).toEqual([409, `Voucher ${homKia} đã hết hạn`]);
    expect(await thu(mai, { mat_mang_luc: luc(-1) })).toEqual([409, `Voucher ${mai} chưa tới ngày dùng`]);
    expect(await thu(mai)).toEqual([200, undefined]);
  });
});

describe('đối tác đã ngừng giao dịch', () => {
  const ngung = (id: string) => m.db.q('update doi_tac set hoat_dong = false where id = $1', [id]);
  it('khách đã ngừng: không bán, không đặt hàng, không tặng voucher; trả hàng, thu nợ, sửa hóa đơn cũ, đổi hàng vẫn được', async () => {
    const h = await hang();
    const k = await doiTac('khach');
    const a = await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [dong(h, 3)], thanh_toan: tm(100_000), khach_id: k.id });
    await ngung(k.id);
    const cau = `Khách ${k.ten} đã ngừng giao dịch. Mở lại ở hồ sơ rồi làm tiếp, hoặc chọn người khác`;
    const moi = await ban(chu, [dong(h)], 100_000, { khach_id: k.id });
    expect([moi.status, moi.body.loi]).toEqual([409, cau]);
    const dat = await chu.thu('POST', '/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k.id, dong: [dong(h)], hoan_thanh: true });
    expect([dat.status, dat.body.loi]).toEqual([409, cau]);
    const dot = await chu.post('/api/voucher/dot', { ten: ten('Đợt'), giam: 10_000, den_ngay: ngayLech(5), so_luong: 2 });
    const tang = await chu.thu('POST', '/api/voucher/phat-hanh', { dot_id: dot.id, so_luong: 1, khach_id: k.id });
    expect([tang.status, tang.body.loi]).toEqual([409, cau]);
    // Hóa đơn cũ của khách: sửa được, đổi sang một khách khác đã ngừng thì không.
    const k2 = await doiTac('khach');
    await ngung(k2.id);
    const sua = (khach_id: string) =>
      chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [dong(h, 2)], thanh_toan: tm(100_000), khach_id, thay_cho_id: a.id });
    expect((await sua(k2.id)).body.loi).toContain(`Khách ${k2.ten} đã ngừng`);
    const s = await sua(k.id);
    expect(s.status).toBe(200);
    const [d] = (await chu.get(`/api/chung-tu/${s.body.id}`)).dong;
    expect((await chu.thu('POST', '/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: s.body.id, dong: [{ dong_goc_id: d.id, so_luong: 0.5 }] })).status).toBe(200); // biome-ignore format: gọn
    const no = (await m.db.q<{ no: number }>('select no from doi_tac where id = $1', [k.id]))[0]!.no;
    expect(no).toBe(50_000);
    expect((await chu.thu('POST', `/api/doi-tac/${k.id}/thanh-toan`, { khoa_lap: khoa(), so_tien: no, phuong_thuc: 'tien_mat' })).status).toBe(200);
    // Đổi hàng là việc nối tiếp của hóa đơn cũ.
    const doi = { tra: { khoa_lap: khoa(), hoa_don_id: s.body.id, dong: [{ dong_goc_id: d.id, so_luong: 1 }] }, ban: { khoa_lap: khoa(), dong: [dong(h, 2)] }, chenh: 100_000 }; // biome-ignore format: gọn
    expect((await chu.thu('POST', '/api/doi-hang', doi)).status).toBe(200);
    // Bán lúc mất mạng thì hàng đã giao rồi, nên vẫn nhận.
    expect((await ban(chu, [dong(h)], 100_000, { khach_id: k.id, mat_mang_luc: luc(-1) })).status).toBe(200);
  });
  it('nhà cung cấp đã ngừng: không nhập hàng, không mua dịch vụ, không đặt nhập', async () => {
    const h = await hang();
    const n = await doiTac('ncc');
    await ngung(n.id);
    const cau = `Nhà cung cấp ${n.ten} đã ngừng giao dịch. Mở lại ở hồ sơ rồi làm tiếp, hoặc chọn người khác`;
    const nhap = await chu.thu('POST', '/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, ncc_id: n.id, dong: [dong(h)] });
    const dat = await chu.thu('POST', '/api/dat-nhap', { khoa_lap: khoa(), hoan_thanh: true, doi_tac_id: n.id, dong: [dong(h)] });
    const [loai] = await m.db.q<{ id: string }>(`select id from loai_thu_chi where chieu = 'chi' and hoat_dong limit 1`);
    const dv = await chu.thu('POST', '/api/dich-vu', {
      khoa_lap: khoa(),
      loai_thu_chi_id: loai!.id,
      doi_tuong: 'ncc',
      nguoi_id: n.id,
      tong: 5000,
      da_tra: 0,
    });
    expect([nhap, dat, dv].map((r) => [r.status, r.body.loi])).toEqual([[409, cau], [409, cau], [409, cau]]); // biome-ignore format: gọn
  });
  it('bên giao đã ngừng: không nhận đơn giao mới', async () => {
    const h = await hang();
    const [g, k] = [await doiTac('giao_hang'), await doiTac('khach')];
    await ngung(g.id);
    const r = await ban(chu, [dong(h)], 100_000, { khach_id: k.id, giao: { doi_tac_id: g.id, nguoi_nhan: 'Người nhận', dia_chi: 'Số 1' } });
    expect([r.status, r.body.loi]).toEqual([409, `Bên giao hàng ${g.ten} đã ngừng giao dịch. Mở lại ở hồ sơ rồi làm tiếp, hoặc chọn người khác`]);
  });
  it('đơn đang giao: không chuyển sang bên giao đã ngừng; bên đang giao mà ngừng thì vẫn sửa được địa chỉ', async () => {
    const h = await hang();
    const [cu, moi, k] = [await doiTac('giao_hang'), await doiTac('giao_hang'), await doiTac('khach')];
    const giao = { doi_tac_id: cu.id, nguoi_nhan: 'Người nhận', dia_chi: 'Số 1' };
    const { id } = (await ban(chu, [dong(h)], 100_000, { khach_id: k.id, giao })).body;
    await ngung(cu.id);
    await ngung(moi.id);
    const r = await chu.thu('PUT', `/api/giao-hang/${id}`, { ...giao, thu_ho: 0, doi_tac_id: moi.id });
    expect([r.status, r.body.loi]).toEqual([409, `Bên giao hàng ${moi.ten} đã ngừng giao dịch. Mở lại ở hồ sơ rồi làm tiếp, hoặc chọn người khác`]);
    expect((await chu.thu('PUT', `/api/giao-hang/${id}`, { ...giao, thu_ho: 0, dia_chi: 'Số 2' })).status).toBe(200);
    expect((await m.db.q('select doi_tac_id, dia_chi from giao_hang where chung_tu_id = $1', [id]))[0]).toEqual({
      doi_tac_id: cu.id,
      dia_chi: 'Số 2',
    });
  });
});

describe('serial, lô', () => {
  it('một phiếu trả không kê hai lần cùng một serial', async () => {
    const h = await taoHang(chu, ten('Máy'), { gia_ban: 1_000_000, theo_doi: 'serial' });
    const n = await doiTac('ncc');
    const s = [ten('S1'), ten('S2')];
    await chu.post('/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, ncc_id: n.id, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 500_000, lo: s.map((so_lo) => ({ so_lo, so_luong: 1 })) }] }); // biome-ignore format: gọn
    const lo = await m.db.q<{ id: string; so_lo: string }>('select id, so_lo from lo_hang where hang_hoa_id = $1 order by so_lo', [h.id]);
    const banHai = (ds: string[]) =>
      chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 1_000_000, lo: ds.map((id) => ({ id, so_luong: 1 })) }], thanh_toan: tm(2_000_000) }); // biome-ignore format: gọn
    const cau = 'có serial bị chọn hai lần';
    expect((await banHai([lo[0]!.id, lo[0]!.id])).body.loi).toContain(cau);
    const a = await banHai(lo.map((l) => l.id));
    const [d] = (await chu.get(`/api/chung-tu/${a.body.id}`)).dong;
    const tra = (ds: string[]) =>
      chu.thu('POST', '/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: a.body.id, dong: [{ dong_goc_id: d.id, so_luong: 2, lo: ds.map((id) => ({ id, so_luong: 1 })) }] }); // biome-ignore format: gọn
    const sai = await tra([lo[0]!.id, lo[0]!.id]);
    expect([sai.status, sai.body.loi]).toEqual([400, expect.stringContaining(cau)]);
    expect((await tra(lo.map((l) => l.id))).status).toBe(200);
    const ton = await m.db.q<{ n: string }>(
      'select k.so_luong as n from ton_lo k join lo_hang l on l.id = k.lo_id where l.hang_hoa_id = $1 order by l.so_lo',
      [h.id],
    );
    expect(ton.map((x) => Number(x.n))).toEqual([1, 1]);
  });
});

describe('báo cáo cuối ngày', () => {
  it('đang lọc theo bảng giá thì không đặt cạnh số quỹ của cả ngày', async () => {
    const bc = (o = '') => chu.get(`/api/bao-cao/cuoi-ngay?tu=${homNay()}&den=${homNay()}${o}`);
    expect((await bc()).so_quy).not.toBeNull();
    expect((await bc('&bang_gia=chung')).so_quy).toBeNull();
  });
});

describe('phiếu sửa chữa', () => {
  it('thợ phải là người đang làm ở chi nhánh; phiếu cũ giữ được thợ đã nghỉ', async () => {
    const [n] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'thungan2'`);
    const phieu = { ten_hang: 'Máy khoan', tinh_trang: 'không quay' };
    const la = await chu.thu('POST', '/api/sua-chua', { ...phieu, ky_thuat_id: khoa() });
    expect([la.status, la.body.loi]).toEqual([400, 'Không thấy thợ sửa này. Hãy chọn lại thợ sửa']);
    const s = await chu.post('/api/sua-chua', { ...phieu, ky_thuat_id: n!.id });
    await m.db.q('update nguoi_dung set hoat_dong = false where id = $1', [n!.id]);
    expect((await chu.thu('POST', '/api/sua-chua', { ...phieu, ky_thuat_id: n!.id })).body.loi).toBe(
      'thungan2 không còn làm ở chi nhánh này. Hãy chọn người khác',
    );
    expect((await chu.thu('PUT', `/api/sua-chua/${s.id}`, { ...phieu, ket_qua: 'thay chổi than', ky_thuat_id: n!.id })).status).toBe(200);
  });
});

describe('giá vừa đổi lúc giỏ hàng đang mở', () => {
  it('người không có quyền sửa giá: báo rõ hàng nào, giá nay bao nhiêu; người có quyền thì bán đúng giá đã gõ', async () => {
    const [a, b, c] = [await hang(), await hang(), await hang()];
    for (const h of [a, b]) await m.db.q('update don_vi_tinh set gia_ban = 120000 where id = $1', [h.dv]);
    const [ha] = await m.db.q<{ ten: string }>('select ten from hang_hoa where id = $1', [a.id]);
    const d = [dong(a), dong(b), dong(c)];
    const r = await ban(thuNgan, d, 300_000);
    expect(r.status).toBe(403);
    expect(r.body).toMatchObject({ gia_doi: true });
    expect(r.body.loi).toBe(
      `Giá trên hóa đơn khác giá của cửa hàng: ${ha!.ten} nay là 120.000 đ và 1 hàng khác. Hãy lấy lại giá mới, hoặc nhờ người có quyền sửa giá bán giúp`,
    );
    const dat = await thuNgan.thu('POST', '/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: (await doiTac('khach')).id, dong: d.slice(0, 1), hoan_thanh: true }); // biome-ignore format: gọn
    expect([dat.status, dat.body.gia_doi]).toEqual([403, true]);
    const ql = await ban(quanLy, d, 300_000);
    expect([ql.status, (await chu.get(`/api/chung-tu/${ql.body.id}`)).tong]).toEqual([200, 300_000]);
    // Tự giảm giá thì vẫn là câu về quyền giảm giá, không phải giá vừa đổi.
    const giam = await ban(thuNgan, [dong(c, 1, 5000)], 95_000);
    expect([giam.status, giam.body.gia_doi, giam.body.loi]).toEqual([403, undefined, 'Bạn không có quyền giảm giá hoặc sửa giá bán']);
  });
});

describe('thuế', () => {
  const chiTiet = (id: string) => chu.get(`/api/chung-tu/${id}`);
  it('phiếu trả nhà cung cấp ghi phần thuế của hàng trả lại; trả nhiều lần cộng lại đúng bằng thuế của phiếu nhập', async () => {
    const h = await hang();
    const h2 = await hang();
    const ncc = await doiTac('ncc');
    const pn = await chu.post('/api/nhap-hang', {
      khoa_lap: khoa(),
      hoan_thanh: true,
      ncc_id: ncc.id,
      giam_gia: 10_000,
      dong: [
        { ...dong(h, 3, 0, 33_333), thue: '10' },
        { ...dong(h2, 1, 0, 50_000), thue: '' },
      ],
    });
    const goc = await chiTiet(pn.id);
    expect(goc.tien_thue).toBeGreaterThan(8000);
    const [d1, d2] = goc.dong;
    const tra = (ds: object[]) => chu.post('/api/tra-nhap', { khoa_lap: khoa(), phieu_nhap_id: pn.id, dong: ds });
    const lan1 = await tra([{ dong_goc_id: d1.id, so_luong: 1 }]);
    const lan2 = await tra([{ dong_goc_id: d1.id, so_luong: 1 }, { dong_goc_id: d2.id, so_luong: 1 }]); // biome-ignore format: gọn
    const [t1, t2] = [await chiTiet(lan1.id), await chiTiet(lan2.id)];
    expect(t1.tien_thue).toBe(Math.round((t1.tong * 10) / 110));
    expect(t2.dong.map((d: { thue: string; tien_thue: number }) => [d.thue, d.tien_thue > 0])).toEqual([['10', true], ['', false]]); // biome-ignore format: gọn
    // Hủy một lần trả rồi trả lại phần đó: thuế của lần bị hủy không được đếm.
    await chu.post(`/api/chung-tu/${lan1.id}/huy`, HUY);
    const lan3 = await tra([{ dong_goc_id: d1.id, so_luong: 2 }]);
    const t3 = await chiTiet(lan3.id);
    expect(t2.tien_thue + t3.tien_thue).toBe(goc.tien_thue);
    expect(t2.tong + t3.tong).toBe(goc.tong);
  });
  it('phiếu trả đã lập hóa đơn điều chỉnh rồi bị hủy thì vẫn nằm trong danh sách phải lập lại', async () => {
    const h = await hang();
    const ghi = (id: string, so: string) => chu.put(`/api/thue/hoa-don/${id}`, { ky_hieu: '1C26TSS', so, ngay: homNay() });
    const hd = (await ban(chu, [dong(h, 2)], 200_000)).body;
    await ghi(hd.id, '1');
    const goc = (await chiTiet(hd.id)).dong[0].id;
    const tra = () => chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong: [{ dong_goc_id: goc, so_luong: 1 }] });
    const [coSo, khongSo] = [await tra(), await tra()];
    await ghi(coSo.id, '2');
    for (const x of [coSo, khongSo]) await chu.post(`/api/chung-tu/${x.id}/huy`, HUY);
    const ds = (await chu.get('/api/thue/dieu-chinh')) as { id: string; trang_thai: string; so: string; so_goc: string }[];
    expect(ds.find((d) => d.id === coSo.id)).toMatchObject({ trang_thai: 'huy', so: '2', so_goc: '1' });
    expect(ds.find((d) => d.id === khongSo.id)).toBeUndefined();
  });
});

describe('chấm công theo ca của chi nhánh khác', () => {
  it('ca riêng của chi nhánh khác thì không chấm được; ca đã xếp lịch, đã chấm từ lúc còn chung thì vẫn sửa được', async () => {
    const nv = await chu.post('/api/nhan-vien', { ten: ten('Thợ'), chi_nhanh_id: m.a, chi_nhanh: [m.a, m.b] });
    const ca = { ten: ten('Ca'), bat_dau: '07:00', ket_thuc: '11:00', cong: 1 };
    const oB = await m.vao('chu', m.b);
    const rieng = await oB.post('/api/ca-truc', { ...ca, moi_chi_nhanh: false });
    const cham = (ca_id: string, o: object = {}) => chu.thu('PUT', '/api/nhan-vien/cham-cong', { nhan_vien_id: nv.id, ngay: homNay(), ca_id, ...o });
    expect([(await cham(rieng.id)).status, (await cham(rieng.id)).body.loi]).toEqual([404, 'Không thấy ca này']);
    const chung = await chu.post('/api/ca-truc', { ...ca, ten: ten('Ca chung') });
    await chu.post('/api/lich-lam', { nhan_vien: [nv.id], ca_id: chung.id, ngay: [homNay()] });
    await oB.put(`/api/ca-truc/${chung.id}`, { ...ca, moi_chi_nhanh: false });
    expect((await cham(chung.id)).status).toBe(200);
    expect((await cham(chung.id, { vao: '07:30', ra: '11:00' })).status).toBe(200);
    expect((await cham(chung.id, { xoa: true })).status).toBe(200);
  });
});

describe('hồ sơ nhân viên', () => {
  it('chỉ gắn được tài khoản đăng nhập làm cùng chi nhánh với người sửa; tài khoản đã gắn sẵn thì giữ được; chủ gắn được mọi tài khoản', async () => {
    const taiKhoan = async (cn: string) => {
      const ten_dang_nhap = `tk${khoa().slice(0, 8)}`;
      await chu.post('/api/nguoi-dung', { ten_dang_nhap, ten: 'Tài khoản thử', vai_tro: 'thu_ngan', chi_nhanh: [cn], mat_khau: MK });
      return (await m.db.q<{ id: string }>('select id from nguoi_dung where ten_dang_nhap = $1', [ten_dang_nhap]))[0]!.id;
    };
    const [o, kia] = [await taiKhoan(m.a), await taiKhoan(m.b)];
    const hoSo = { ten: ten('Người'), chi_nhanh_id: m.a };
    const tu = await quanLy.thu('POST', '/api/nhan-vien', { ...hoSo, nguoi_dung_id: kia });
    expect([tu.status, tu.body.loi]).toEqual([400, 'Tài khoản đăng nhập này không làm ở chi nhánh của bạn']);
    const { id } = await quanLy.post('/api/nhan-vien', { ...hoSo, nguoi_dung_id: o });
    // Người có tài khoản chuyển sang chi nhánh khác: sửa hồ sơ mà không đổi tài khoản thì vẫn lưu được.
    await m.db.q('update nguoi_dung_chi_nhanh set chi_nhanh_id = $2 where nguoi_dung_id = $1', [o, m.b]);
    await quanLy.put(`/api/nhan-vien/${id}`, { ...hoSo, ten: ten('Đổi tên'), nguoi_dung_id: o });
    await chu.put(`/api/nhan-vien/${id}`, { ...hoSo, nguoi_dung_id: kia });
    expect((await m.db.q('select nguoi_dung_id from nhan_vien where id = $1', [id]))[0]!.nguoi_dung_id).toBe(kia);
  });
});

describe('gửi lại, và danh mục vừa bị xóa', () => {
  it('phiếu thu chi: người lập gửi lại thì nhận đúng phiếu cũ, người khác dùng khóa đó thì bị từ chối', async () => {
    const b = { khoa_lap: khoa(), chieu: 'thu', so_tien: 5000, dien_giai: 'Bài thử' };
    const { id, ma } = await chu.post('/api/so-quy', b);
    // Sổ nhớ câu trả lời được dọn theo ngày, sau đó phải tra ở chính phiếu.
    const quen = () => m.db.q('delete from lenh_da_ghi where khoa = $1', [b.khoa_lap]);
    await quen();
    expect(await chu.post('/api/so-quy', b)).toEqual({ id, ma });
    await quen();
    expect(await quanLy.thu('POST', '/api/so-quy', b)).toMatchObject({ status: 409, body: { loi: 'Khóa lập phiếu đã được dùng' } });
    expect(await m.db.q('select id from phieu_quy where khoa_lap = $1', [b.khoa_lap])).toEqual([{ id }]);
  });
  it('chuyển quỹ: gửi lại thì nhận lại cả hai phiếu', async () => {
    const [tu, den] = [await nganHang(), await nganHang()];
    await chu.post('/api/so-quy', {
      khoa_lap: khoa(),
      chieu: 'thu',
      so_tien: 9000,
      dien_giai: 'Bài thử',
      phuong_thuc: 'chuyen_khoan',
      tai_khoan_id: tu.id,
    });
    const b = { khoa_lap: khoa(), tu_id: tu.id, den_id: den.id, so_tien: 4000 };
    const p = await chu.post('/api/so-quy/chuyen', b);
    await m.db.q('delete from lenh_da_ghi where khoa = $1', [b.khoa_lap]);
    expect(await chu.post('/api/so-quy/chuyen', b)).toEqual(p);
    expect([await du(tu.id), await du(den.id)]).toEqual([5000, 4000]);
  });
  it('chọn mục mà người khác vừa xóa thì báo đúng chuyện đó, không báo nhầm là không xóa được', async () => {
    const nhom = await chu.post('/api/nhom-hang', { ten: ten('Nhóm') });
    expect((await quanLy.thu('DELETE', `/api/nhom-hang/${nhom.id}`)).status).toBe(200);
    const r = await chu.thu('POST', '/api/hang-hoa', { ten: ten('Hàng'), don_vi: 'cái', gia_ban: 1000, nhom_id: nhom.id });
    expect([r.status, r.body.loi]).toEqual([409, expect.stringMatching(/không còn trong danh mục, người khác vừa xóa/)]);
    // Chiều ngược lại: xóa một mục đang có nơi dùng.
    const loai = await chu.post('/api/loai-thu-chi', { chieu: 'thu', ten: ten('Loại') });
    await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1000, dien_giai: 'Bài thử', loai_thu_chi_id: loai.id });
    const x = await chu.thu('DELETE', `/api/loai-thu-chi/${loai.id}`);
    expect([x.status, x.body.loi]).toEqual([409, expect.stringMatching(/Đã có dữ liệu liên quan nên không xóa được/)]);
  });
});

describe('hai người cùng sửa một hồ sơ', () => {
  it('hàng hóa: chỉ ghi ô vừa đổi, giá người khác vừa sửa không bị đè', async () => {
    const h = await hang({ mo_ta: 'cũ', don_vi_phu: [{ ten: 'Thùng', quy_doi: 10, gia_ban: 900_000 }], thuoc_tinh: [{ ten: 'Màu', gia_tri: 'Đỏ' }] });
    const mo = await chu.get(`/api/hang-hoa/${h.id}`);
    const bieuMau = {
      ma: mo.ma, ten: mo.ten, don_vi: mo.don_vi, gia_ban: mo.gia_ban, mo_ta: mo.mo_ta, thuoc_tinh: mo.thuoc_tinh,
      don_vi_phu: mo.don_vi_phu.map((d: { id: string; ten: string; quy_doi: string; gia_ban: number }) => ({ id: d.id, ten: d.ten, quy_doi: Number(d.quy_doi), gia_ban: d.gia_ban })),
    }; // biome-ignore format: gọn
    // Người thứ hai đổi giá lẻ, giá thùng, nhóm trong lúc biểu mẫu của người thứ nhất còn mở.
    const nhom = await chu.post('/api/nhom-hang', { ten: ten('Nhóm') });
    await quanLy.put(`/api/hang-hoa/${h.id}`, { ...bieuMau, gia_ban: 130_000, nhom_id: nhom.id, thue: '8', don_vi_phu: [{ ...bieuMau.don_vi_phu[0], gia_ban: 1_200_000 }] }); // biome-ignore format: gọn
    await chu.put(`/api/hang-hoa/${h.id}`, { ...bieuMau, mo_ta: 'mới', vua_doi: ['mo_ta'] });
    const nay = await chu.get(`/api/hang-hoa/${h.id}`);
    expect(nay).toMatchObject({ mo_ta: 'mới', gia_ban: 130_000, nhom_id: nhom.id, thue: '8', ten: mo.ten, ma: mo.ma, thuoc_tinh: mo.thuoc_tinh });
    expect(nay.don_vi_phu).toMatchObject([{ id: bieuMau.don_vi_phu[0].id, gia_ban: 1_200_000, quy_doi: '10.000' }]);
    // Ô nào có tên trong danh sách thì ghi, kể cả khi để trống.
    await chu.put(`/api/hang-hoa/${h.id}`, { ...bieuMau, mo_ta: '', gia_ban: 90_000, don_vi_phu: [], vua_doi: ['mo_ta', 'gia_ban', 'don_vi_phu'] });
    expect(await chu.get(`/api/hang-hoa/${h.id}`)).toMatchObject({ mo_ta: '', gia_ban: 90_000, don_vi_phu: [], nhom_id: nhom.id });
  });
  it('combo: người thứ nhất sửa tên, thành phần người thứ hai vừa đổi vẫn còn', async () => {
    const [x, y] = [await hang(), await hang()];
    const cb = await taoHang(chu, ten('Combo'), { loai: 'combo', gia_ban: 200_000, thanh_phan: [{ hang_hoa_id: x.id, so_luong: 1 }] });
    const goc = { ma: cb.ma, don_vi: 'cái', loai: 'combo', gia_ban: 200_000, thanh_phan: [{ hang_hoa_id: x.id, so_luong: 1 }] };
    await quanLy.put(`/api/hang-hoa/${cb.id}`, { ...goc, ten: 'Combo gốc', thanh_phan: [{ hang_hoa_id: y.id, so_luong: 2.5 }] });
    await chu.put(`/api/hang-hoa/${cb.id}`, { ...goc, ten: 'Combo tên mới', vua_doi: ['ten'] });
    const nay = await chu.get(`/api/hang-hoa/${cb.id}`);
    expect([nay.ten, nay.thanh_phan.map((t: { hang_hoa_id: string; so_luong: string }) => [t.hang_hoa_id, Number(t.so_luong)])]).toEqual([
      'Combo tên mới',
      [[y.id, 2.5]],
    ]);
  });
  it('khách: sửa địa chỉ trên danh sách mở từ trước không trả hạn mức nợ, số điện thoại, nhóm về số cũ', async () => {
    const k = await doiTac('khach', { sdt: '0900000167', dia_chi: 'Số 1', no_toi_da: 1_000_000 });
    const cu = { loai: 'khach', ma: '', ten: k.ten, sdt: '0900000167', dia_chi: 'Số 1', no_toi_da: 1_000_000 };
    await chu.put(`/api/doi-tac/${k.id}`, { ...cu, no_toi_da: 5_000_000, sdt: '0900000168', nhom: 'Thân thiết', ghi_chu: 'giao buổi sáng' });
    // Thu ngân không có quyền đổi hạn mức: trước đây lưu là bị từ chối vì hạn mức trên biểu mẫu là số cũ.
    await thuNgan.put(`/api/doi-tac/${k.id}`, { ...cu, dia_chi: 'Số 2', vua_doi: ['dia_chi'] });
    const [nay] = await m.db.q('select dia_chi, no_toi_da, sdt, nhom, ghi_chu, ten from doi_tac where id = $1', [k.id]);
    expect(nay).toEqual({ dia_chi: 'Số 2', no_toi_da: 5_000_000, sdt: '0900000168', nhom: 'Thân thiết', ghi_chu: 'giao buổi sáng', ten: k.ten });
    expect((await thuNgan.thu('PUT', `/api/doi-tac/${k.id}`, { ...cu, no_toi_da: 9, vua_doi: ['no_toi_da'] })).status).toBe(403);
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('thứ tự khóa', () => {
  it('bán có giao hàng: khóa bên giao và khách theo cùng một thứ tự với lệnh giao hàng', async () => {
    const h = await hang();
    const g = await doiTac('giao_hang');
    let k = await doiTac('khach');
    while (k.id < g.id) k = await doiTac('khach');
    const giao = { doi_tac_id: g.id, nguoi_nhan: 'Người nhận', dia_chi: 'Số 1' };
    let r: ReturnType<typeof ban> | undefined;
    await m.db.tx(async (t) => {
      await t.q('select 1 from doi_tac where id = $1 for update', [g.id]);
      r = ban(chu, [dong(h)], 100_000, { khach_id: k.id, giao });
      await new Promise((x) => setTimeout(x, 400));
      // Lệnh bán đang đợi bên giao. Nó mà đã giữ khách thì câu này báo lỗi: đó là lúc hai máy khóa chéo nhau.
      await t.q('select 1 from doi_tac where id = $1 for update nowait', [k.id]);
    });
    expect((await r!).status).toBe(200);
  });
});
