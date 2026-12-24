// Các trường thêm ở quầy bán, đơn đặt, đơn giao: lưu rồi đọc lại đúng, lọc đúng, giấu đúng người, và sổ kho, sổ quỹ, sổ nợ vẫn khớp.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { dung, HUY, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm } from './giup.ts';

// Tệp web đọc localStorage ngay lúc nạp, nên phải có trước khi import.
const { GIAO_TRONG, guiGiao, guiGiaoDat, tuGiaoDat } = await (() => {
  globalThis.localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } as never;
  return import('../web/src/giao.ts');
})();

let m: May;
let chu: Nguoi;
let kia: Nguoi;
let thuKho: Nguoi;
let thuNgan: Nguoi;
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  kia = await m.vao('chu', m.b);
  thuKho = await m.vao('thukho');
  thuNgan = await m.vao('thungan');
});
afterAll(async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
  await m.don();
});

const doiTac = async (loai: string, o: object = {}) => (await chu.post('/api/doi-tac', { loai, ten: `${loai} ${khoa()}`, ...o })).id as string;
const hang = (o: object = {}) => taoHang(chu, `Hàng ${khoa()}`, { gia_ban: 10_000, ton_dau: 100, gia_von_dau: 6000, ...o });
const nhanVien = async (n = chu, cn = m.a) => (await n.post('/api/nhan-vien', { ten: `Người giao ${khoa()}`, chi_nhanh_id: cn })).id as string;
const giaoMau = (o: object = {}) => ({ nguoi_nhan: 'Người nhận', dia_chi: 'Số 1', ...o });
const ban = (h: { dv: string }, o: object = {}, n = chu) =>
  n.post('/api/ban-hang', {
    khoa_lap: khoa(),
    dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000 }],
    thanh_toan: tm(10_000),
    ...o,
  });
const giaoCua = async (id: string) => (await chu.get(`/api/chung-tu/${id}`)).giao as Record<string, any>;
const dsGiao = async (q: string, n = chu) => ((await n.get(`/api/giao-hang?co=200&${q}`)).dong as { id: string }[]).map((r) => r.id);

describe('đơn giao: trường mới', () => {
  const goi = (nv: string) => ({
    khu_vuc: 'Lâm Đồng',
    phuong_xa: 'Phường 1',
    trong_luong: 2500.5,
    dai: 30,
    rong: 20.5,
    cao: 10,
    khai_gia: 500_000,
    dich_vu: 'nhanh',
    nguoi_giao_id: nv,
  });

  it('lưu lúc bán, đọc lại ở hóa đơn và ở danh sách giao; không đổi tiền, nợ, kho', async () => {
    const h = await hang();
    const nv = await nhanVien();
    const khach = await doiTac('khach');
    const ben = await doiTac('giao_hang');
    const o = { khach_id: khach, thanh_toan: [], giao: giaoMau({ doi_tac_id: ben, phi: 3000, thu_ho: true, ...goi(nv) }) };
    const p = await ban(h, o);
    const g = await giaoCua(p.id);
    expect(g).toMatchObject({ khu_vuc: 'Lâm Đồng', phuong_xa: 'Phường 1', khai_gia: 500_000, dich_vu: 'nhanh', nguoi_giao_id: nv, giao_luc: null });
    expect([g.trong_luong, g.dai, g.rong, g.cao].map(Number)).toEqual([2500.5, 30, 20.5, 10]);
    expect(g.nguoi_giao).toMatch(/^Người giao/);
    expect([g.phi, g.thu_ho]).toEqual([3000, 10_000]);
    // Cùng hóa đơn đó mà không gửi trường nào của gói hàng: tiền và nợ y hệt.
    const cu = await ban(h, { ...o, giao: giaoMau({ doi_tac_id: ben, phi: 3000, thu_ho: true }) });
    const x = await giaoCua(cu.id);
    expect([x.phi, x.thu_ho, x.khu_vuc, Number(x.trong_luong), x.khai_gia, x.dich_vu, x.nguoi_giao_id]).toEqual([
      3000,
      10_000,
      '',
      0,
      0,
      'thuong',
      null,
    ]);
    const { dong } = await chu.get(`/api/giao-hang?co=200&doi_tac=${ben}`);
    expect(dong.find((r: { id: string }) => r.id === p.id)).toMatchObject({ dich_vu: 'nhanh', nguoi_giao: g.nguoi_giao });
    expect((await chu.get(`/api/doi-tac/${khach}/so-no`)).doi_tac.no).toBe(20_000);
  });

  it('sửa đơn giao: ô gửi lên thì đổi, ô không gửi thì giữ', async () => {
    const p = await ban(await hang(), { giao: giaoMau(goi(await nhanVien())) });
    const than = { nguoi_nhan: 'Bà Tư', dia_chi: 'Số 2', phi: 0, thu_ho: 0 };
    await chu.put(`/api/giao-hang/${p.id}`, than);
    expect(await giaoCua(p.id)).toMatchObject({ nguoi_nhan: 'Bà Tư', khu_vuc: 'Lâm Đồng', dich_vu: 'nhanh', khai_gia: 500_000 });
    await chu.put(`/api/giao-hang/${p.id}`, { ...than, khu_vuc: '', dich_vu: 'trong_ngay', nguoi_giao_id: null, trong_luong: 0 });
    const g = await giaoCua(p.id);
    expect([g.khu_vuc, g.phuong_xa, g.dich_vu, g.nguoi_giao_id, Number(g.trong_luong), Number(g.dai)]).toEqual([
      '',
      'Phường 1',
      'trong_ngay',
      null,
      0,
      30,
    ]);
  });

  it('giá trị sai bị từ chối, không ghi gì', async () => {
    const h = await hang();
    for (const sai of [
      { trong_luong: -1 },
      { trong_luong: 1.23456 },
      { trong_luong: 1e12 },
      { dai: 10_001 },
      { rong: 1.25 },
      { khai_gia: -1 },
      { khai_gia: 1.5 },
      { dich_vu: 'bay' },
      { khu_vuc: 'x'.repeat(101) },
      { nguoi_giao_id: 'abc' },
      { nguoi_giao_id: khoa() },
    ])
      expect((await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000 }], thanh_toan: tm(10_000), giao: giaoMau(sai) })).status, JSON.stringify(sai)).toBe(400); // biome-ignore format: gọn
    expect(Number((await chu.get(`/api/hang-hoa/${h.id}`)).ton)).toBe(100);
  });

  it('người giao: chỉ người đang làm ở chi nhánh; đơn cũ giữ được người đã nghỉ, kể cả khi sửa hóa đơn', async () => {
    const h = await hang();
    const nv = await nhanVien();
    const xa = await nhanVien(kia, m.b);
    const ds = (await thuNgan.get('/api/giao-hang/nguoi')) as { id: string; ten: string }[];
    expect(ds.map((n) => n.id)).toContain(nv);
    expect(ds.map((n) => n.id)).not.toContain(xa);
    expect(Object.keys(ds[0]!)).toEqual(['id', 'ten']);
    const gui = (id: string) => chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000 }], thanh_toan: tm(10_000), giao: giaoMau({ nguoi_giao_id: id }) }); // biome-ignore format: gọn
    expect((await gui(xa)).status).toBe(400);
    const p = (await gui(nv)).body;
    await m.db.q('update nhan_vien set hoat_dong = false where id = $1', [nv]);
    expect((await gui(nv)).status).toBe(400);
    expect(((await chu.get('/api/giao-hang/nguoi')) as { id: string }[]).map((n) => n.id)).not.toContain(nv);
    await chu.put(`/api/giao-hang/${p.id}`, { nguoi_nhan: 'Ba', dia_chi: 'Số 3', phi: 0, thu_ho: 0, nguoi_giao_id: nv });
    const moi = await ban(h, { thay_cho_id: p.id, giao: giaoMau({ nguoi_giao_id: nv }) });
    expect((await giaoCua(moi.id)).nguoi_giao_id).toBe(nv);
  });

  it('lọc theo khu vực, người giao, dịch vụ', async () => {
    const h = await hang();
    const nv = await nhanVien();
    const co = (await ban(h, { giao: giaoMau({ khu_vuc: 'Cần Thơ', dich_vu: 'trong_ngay', nguoi_giao_id: nv }) })).id;
    const khong = (await ban(h, { giao: giaoMau({ khu_vuc: 'Hà Nội' }) })).id;
    for (const q of [`khu_vuc=${encodeURIComponent('cần thơ')}`, `nguoi_giao=${nv}`, 'dich_vu=trong_ngay']) {
      const r = await dsGiao(q);
      expect(r, q).toContain(co);
      expect(r, q).not.toContain(khong);
      expect(await dsGiao(q, kia), q).not.toContain(co);
    }
    for (const q of ['dich_vu=bay', 'nguoi_giao=1']) expect((await chu.thu('GET', `/api/giao-hang?${q}`)).status, q).toBe(400);
  });

  it('thời gian giao thật: tự ghi khi giao xong, sửa được trong khoảng từ lúc bán tới bây giờ, lùi lại thì xóa', async () => {
    const p = await ban(await hang(), { giao: giaoMau() });
    const doi = (o: object) => chu.thu('POST', `/api/giao-hang/${p.id}/trang-thai`, o);
    const suaLuc = (giao_luc: unknown) => chu.thu('PUT', `/api/giao-hang/${p.id}/giao-luc`, { giao_luc });
    const luc = (phut: number) => new Date(Date.now() + phut * 60_000).toISOString();
    await luiNgay(m.db, `update chung_tu set thoi_gian = now() - interval '2 days' where id = $1`, [p.id]);
    expect((await suaLuc(luc(-10))).status).toBe(409);
    expect((await doi({ trang_thai: 'dang_giao', giao_luc: luc(-10) })).status).toBe(400);
    expect((await doi({ trang_thai: 'da_giao', giao_luc: luc(60) })).status).toBe(400);
    expect((await doi({ trang_thai: 'da_giao', giao_luc: luc(-3 * 1440) })).status).toBe(400);
    expect((await giaoCua(p.id)).trang_thai).toBe('cho_giao');
    expect((await doi({ trang_thai: 'da_giao' })).status).toBe(200);
    expect(Math.abs(Date.parse((await giaoCua(p.id)).giao_luc) - Date.now())).toBeLessThan(60_000);
    const dung = luc(-1440);
    expect((await suaLuc(dung)).status).toBe(200);
    expect(new Date((await giaoCua(p.id)).giao_luc).toISOString()).toBe(dung);
    for (const x of [luc(60), luc(-3 * 1440), 'hôm qua', null]) expect((await suaLuc(x)).status, String(x)).toBe(400);
    expect((await kia.thu('PUT', `/api/giao-hang/${p.id}/giao-luc`, { giao_luc: dung })).status).toBe(404);
    expect((await doi({ trang_thai: 'dang_giao' })).status).toBe(200);
    expect((await giaoCua(p.id)).giao_luc).toBeNull();
    // Giờ gõ trên màn chỉ tới phút: cùng phút với lúc bán thì nhận, ghi đúng lúc bán.
    const q = await ban(await hang(), { giao: giaoMau() });
    const [b] = await m.db.q<{ thoi_gian: Date }>('select thoi_gian from chung_tu where id = $1', [q.id]);
    const phut = new Date(Math.floor(b!.thoi_gian.getTime() / 60_000) * 60_000).toISOString();
    await chu.post(`/api/giao-hang/${q.id}/trang-thai`, { trang_thai: 'da_giao', giao_luc: phut });
    expect(new Date((await giaoCua(q.id)).giao_luc).getTime()).toBe(b!.thoi_gian.getTime());
  });

  it('xóa dữ liệu cá nhân thì khu vực, phường xã nơi giao cũng hết', async () => {
    const khach = await doiTac('khach');
    const p = await ban(await hang(), { khach_id: khach, giao: giaoMau({ khu_vuc: 'Huế', phuong_xa: 'Phường 2' }) });
    await chu.post(`/api/doi-tac/${khach}/xoa-du-lieu`, HUY);
    expect(await giaoCua(p.id)).toMatchObject({ dia_chi: '', khu_vuc: '', phuong_xa: '' });
  });
});

describe('đơn đặt hàng', () => {
  const dat = (h: { dv: string }, khach: string, sl: number, o: object = {}) => ({
    khoa_lap: khoa(),
    doi_tac_id: khach,
    dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 10_000 }],
    ...o,
  });

  it('ghi kênh bán và nơi giao trên đơn, đọc lại đủ để điền khi giao', async () => {
    const h = await hang();
    const giao_dat = { nguoi_nhan: 'Bà Năm', sdt: '0900000001', dia_chi: 'Ấp 3', khu_vuc: 'Đồng Tháp', phuong_xa: 'Xã Mỹ' };
    const khach = await doiTac('khach');
    const d = await thuNgan.post('/api/dat-hang', dat(h, khach, 2, { kenh: 'Zalo', giao_dat }));
    const ct = await chu.get(`/api/chung-tu/${d.id}`);
    expect([ct.kenh, ct.giao_dat]).toEqual(['Zalo', giao_dat]);
    const hd = await ban(h, {
      khach_id: khach,
      don_dat_id: d.id,
      dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 10_000, dong_dat_id: ct.dong[0].id }],
      thanh_toan: tm(20_000),
      giao: giao_dat,
    });
    expect(await giaoCua(hd.id)).toMatchObject(giao_dat);
    expect((await chu.get(`/api/chung-tu/${hd.id}`)).kenh).toBe('Zalo');
  });

  it('ghi sẵn bên giao, phí, vận đơn, gói hàng trên đơn; chưa ghi nợ bên giao, giao xong mới ghi', async () => {
    const h = await hang();
    const [khach, ben, nv] = [await doiTac('khach'), await doiTac('giao_hang'), await nhanVien()];
    const goi = { trong_luong: 1500, dai: 21, rong: 22, cao: 23, khai_gia: 66_000, dich_vu: 'trong_ngay', nguoi_giao_id: nv, doi_tac_id: ben, phi: 7000, ma_van_don: 'VD9' }; // biome-ignore format: gọn
    const giao_dat = { ...giaoMau(), sdt: '', khu_vuc: '', phuong_xa: '', ...goi };
    const d = await thuNgan.post('/api/dat-hang', dat(h, khach, 2, { giao_dat }));
    const ct = await chu.get(`/api/chung-tu/${d.id}`);
    expect(ct.giao_dat).toMatchObject(giao_dat);
    expect(ct.giao_dat).toMatchObject({ doi_tac: expect.stringMatching(/^giao_hang/), nguoi_giao: expect.stringMatching(/^Người giao/) });
    const no = async () => (await chu.get(`/api/doi-tac/${ben}/so-no`)).doi_tac.no;
    expect([ct.tong, await no()]).toEqual([20_000, 0]);
    const giao = tuGiaoDat(ct.giao_dat);
    expect(guiGiaoDat({ ...GIAO_TRONG, ...giao })).toEqual(giao_dat);
    const hd = await ban(h, { khach_id: khach, don_dat_id: d.id, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 10_000, dong_dat_id: ct.dong[0].id }], thanh_toan: tm(20_000), giao: guiGiao({ ...GIAO_TRONG, ...giao }, 0, 0) }); // biome-ignore format: gọn
    const g = await giaoCua(hd.id);
    expect({ ...g, trong_luong: Number(g.trong_luong), dai: Number(g.dai), rong: Number(g.rong), cao: Number(g.cao) }).toMatchObject(goi);
    await chu.post(`/api/giao-hang/${hd.id}/trang-thai`, { trang_thai: 'da_giao' });
    expect(Math.abs(await no())).toBe(7000);
  });

  it('bên giao, người giao, số đo sai thì đơn bị từ chối, không ghi gì', async () => {
    const h = await hang();
    const khach = await doiTac('khach');
    const dem = async () => (await m.db.q<{ n: number }>(`select count(*)::int as n from chung_tu where loai = 'DH'`))[0]!.n;
    const n = await dem();
    for (const o of [
      { doi_tac_id: khach },
      { doi_tac_id: khoa() },
      { doi_tac_id: 'x' },
      { nguoi_giao_id: khoa() },
      { nguoi_giao_id: await nhanVien(kia, m.b) },
      { phi: -1 },
      { trong_luong: -1 },
      { dai: 1e12 },
      { dich_vu: 'bay' },
      { ma_van_don: 'x'.repeat(61) },
    ]) {
      // biome-ignore format: gọn
      const { status } = await chu.thu('POST', '/api/dat-hang', dat(h, khach, 1, { giao_dat: giaoMau(o) }));
      expect([400, 404, 409], JSON.stringify(o)).toContain(status);
    }
    expect(await dem()).toBe(n);
  });

  it('tắt Đặt hàng khi hết tồn: chỉ đặt tới số tồn trừ phần khách khác đã đặt; bật lại thì như cũ', async () => {
    const h = await hang({ ton_dau: 10, don_vi_phu: [{ ten: 'Thùng', quy_doi: 4, gia_ban: 40_000 }] });
    const dv = await hang({ loai: 'dich_vu', ton_dau: undefined, gia_von_dau: undefined });
    const khach = await doiTac('khach');
    const gui = (x: { dv: string }, sl: number, o: object = {}) => chu.thu('POST', '/api/dat-hang', dat(x, khach, sl, o));
    expect((await gui(h, 6)).status).toBe(200);
    await chu.put('/api/thiet-lap', { dat_het_ton: false });
    try {
      const r = await gui(h, 5);
      expect([r.status, r.body.loi]).toEqual([409, expect.stringMatching(/chỉ còn đặt được 4 cái/)]);
      // Nhiều dòng cùng hàng, khác đơn vị thì cộng lại.
      const phu = h.phu[0]!.id;
      const hai = [{ don_vi_id: phu, so_luong: 1, don_gia: 40_000 }, { don_vi_id: h.dv, so_luong: 0.5, don_gia: 10_000 }]; // biome-ignore format: gọn
      expect((await gui(h, 1, { dong: hai })).status).toBe(409);
      expect((await gui(h, 1, { hoan_thanh: false, dong: hai })).status).toBe(200);
      expect((await gui(dv, 50)).status).toBe(200);
      const vua = await gui(h, 1, { dong: [{ don_vi_id: phu, so_luong: 1, don_gia: 40_000 }] });
      expect(vua.status).toBe(200);
      expect((await gui(h, 1)).status).toBe(409);
      await chu.post(`/api/chung-tu/${vua.body.id}/huy`, HUY);
      expect((await gui(h, 4)).status).toBe(200);
    } finally {
      await chu.put('/api/thiet-lap', { dat_het_ton: true });
    }
    expect((await gui(h, 500)).status).toBe(200);
  });

  it('hai máy cùng đặt món cuối thì chỉ một đơn vào được', async () => {
    const h = await hang({ ton_dau: 1 });
    const khach = [await doiTac('khach'), await doiTac('khach')];
    await chu.put('/api/thiet-lap', { dat_het_ton: false });
    try {
      const r = await Promise.all(khach.map((k) => chu.thu('POST', '/api/dat-hang', dat(h, k, 1))));
      expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
    } finally {
      await chu.put('/api/thiet-lap', { dat_het_ton: true });
    }
  });
});

describe('khoản thu khác khi đổi hàng', () => {
  it('giữ tên từng khoản trên hóa đơn mới', async () => {
    const h = await hang();
    const p = await ban(h);
    const g = (await chu.get(`/api/chung-tu/${p.id}`)).dong[0].id;
    const khoan_phu = [{ ten: 'Phí chở', so_tien: 2000, loai: 'thu_khac' }];
    const than = (thu_khac: number) => ({
      tra: { khoa_lap: khoa(), hoa_don_id: p.id, dong: [{ dong_goc_id: g, so_luong: 1 }] },
      ban: { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 10_000 }], thu_khac, khoan_phu },
      phuong_thuc: 'tien_mat',
      ghi_no: 0,
      chenh: 10_000 + thu_khac,
    });
    expect((await chu.thu('POST', '/api/doi-hang', than(3000))).status).toBe(400);
    const r = await chu.post('/api/doi-hang', than(2000));
    const ct = await chu.get(`/api/chung-tu/${r.ban.id}`);
    expect([ct.tong, ct.phu_phi, ct.khoan_phu]).toEqual([22_000, 2000, khoan_phu]);
  });
});

describe('tra mã ở quầy', () => {
  it('đúng mã hàng hoặc mã vạch, có cờ bán được, không lộ giá vốn', async () => {
    const vach = `8${Date.now()}`;
    const h = await hang({
      don_vi_phu: [{ ten: 'Thùng', quy_doi: 4, gia_ban: 40_000, ma_vach: vach }],
      mau_ghi_chu: 'Dặn khách',
      thuoc_tinh: [{ ten: 'Màu', gia_tri: 'Đỏ' }],
    });
    const an = await hang({ ban_truc_tiep: false });
    const r = (await thuNgan.post('/api/ban-hang/tra-ma', { ma: [h.ma.toLowerCase(), vach, an.ma, 'khong-co'] })) as Record<string, any>[];
    expect(r.map((x) => [x.ma, x.don_vi, x.ban_duoc]).sort()).toEqual([[h.ma, 'Thùng', true], [h.ma, 'cái', true], [an.ma, 'cái', false]].sort()); // biome-ignore format: gọn
    expect(r.find((x) => x.la_goc && x.ma === h.ma)).toMatchObject({
      mau_ghi_chu: 'Dặn khách',
      thuoc_tinh: [{ ten: 'Màu', gia_tri: 'Đỏ' }],
      don_vi_goc: 'cái',
      gia_ban: 10_000,
    });
    expect(JSON.stringify(r)).not.toContain('gia_von');
    expect((await thuNgan.post('/api/ban-hang/tra-ma', { hang: [h.id] })).map((x: { don_vi: string }) => x.don_vi)).toEqual(['cái', 'Thùng']);
    expect((await thuKho.thu('POST', '/api/ban-hang/tra-ma', { ma: ['a'] })).status).toBe(403);
    expect((await chu.thu('POST', '/api/ban-hang/tra-ma', { ma: Array.from({ length: 1001 }, () => 'a') })).status).toBe(400);
  });

  it('đơn vị trong giỏ kèm số khách đặt và cân nặng; combo cộng từ thành phần', async () => {
    const h = await hang({ trong_luong: 250 });
    const combo = await taoHang(chu, `Combo ${khoa()}`, { loai: 'combo', gia_ban: 50_000, thanh_phan: [{ hang_hoa_id: h.id, so_luong: 3 }] });
    await chu.post('/api/dat-hang', {
      khoa_lap: khoa(),
      doi_tac_id: await doiTac('khach'),
      dong: [{ don_vi_id: h.dv, so_luong: 7, don_gia: 10_000 }],
    });
    const r = (await thuNgan.post('/api/hang-hoa/don-vi', { hang: [h.id, combo.id] })) as Record<string, any>[];
    const lay = (id: string) => r.find((x) => x.hang_hoa_id === id)!;
    expect([Number(lay(h.id).trong_luong), Number(lay(h.id).dat_khach)]).toEqual([250, 7]);
    expect(Number(lay(combo.id).trong_luong)).toBe(750);
    const luu = (await thuNgan.get('/api/ban-luu/hang')) as Record<string, any>[];
    expect(Number(luu.find((x) => x.hang_hoa_id === combo.id)!.trong_luong)).toBe(750);
  });
  it('giá riêng gửi một lần cho mọi bảng giá: ghép vào danh mục ra đúng như hỏi theo từng bảng; bảng đã ngừng không gửi', async () => {
    const [h, chung] = [await hang(), await hang()];
    const bang: string[] = [];
    for (const gia of [6_100, 7_250, 8_000]) {
      const { id } = (await chu.post('/api/bang-gia', { ten: `Bảng ${khoa()}` })) as { id: string };
      await chu.put(`/api/bang-gia/${id}/gia`, { don_vi_id: h.dv, gia });
      bang.push(id);
    }
    const trong = (await chu.post('/api/bang-gia', { ten: `Bảng ${khoa()}` })) as { id: string };
    await chu.put(`/api/bang-gia/${bang[2]}`, { ten: `Bảng ngừng ${khoa()}`, hoat_dong: false });
    type Gia = { id: string; gia: Record<string, number> };
    type Hang = { don_vi_id: string; gia_ban: number };
    const rieng = (await thuNgan.get('/api/ban-luu/gia')) as Gia[];
    const goc = (await thuNgan.get('/api/ban-luu/hang')) as Hang[];
    expect(rieng.some((b) => b.id === bang[2])).toBe(false);
    expect(rieng.find((b) => b.id === trong.id)!.gia).toEqual({});
    for (const id of bang.slice(0, 2)) {
      const gia = rieng.find((b) => b.id === id)!.gia;
      const ghep = goc.map((x) => ({ ...x, gia_ban: gia[x.don_vi_id] ?? x.gia_ban }));
      expect(ghep).toEqual(await thuNgan.get(`/api/ban-luu/hang?bang_gia=${id}`));
      expect(gia[chung.dv]).toBeUndefined();
    }
  });
});

describe('báo khách nợ quá hạn', () => {
  it('chỉ tính phần nợ cũ hơn số ngày đã đặt; 0 là tắt; người không xem được nợ thì không thấy số tiền', async () => {
    const h = await hang();
    const khach = await doiTac('khach');
    const u = `/api/ban-hang/no-qua-han/${khach}`;
    const cu = await ban(h, { khach_id: khach, thanh_toan: [] });
    await ban(h, { khach_id: khach, thanh_toan: tm(4000) });
    await luiNgay(m.db, `update so_no set thoi_gian = now() - interval '40 days' where ma = $1`, [cu.ma]);
    expect(await chu.get(u)).toEqual({ ngay: 0 });
    await chu.put('/api/thiet-lap', { no_canh_bao_ngay: 30 });
    try {
      expect(await chu.get(u)).toEqual({ ngay: 40, tien: 10_000 });
      const kin = await m.vao('thukho');
      expect((await kin.thu('GET', u)).status).toBe(403);
      await m.db.q(`update nguoi_dung set quyen_them = '{ban.tao}' where ten_dang_nhap = 'thukho'`);
      expect(await (await m.vao('thukho')).get(u)).toEqual({ ngay: 40 });
      expect((await kia.thu('GET', u)).status).toBe(404);
      // Khách trả bớt thì trừ vào lần nợ cũ nhất trước.
      await chu.post(`/api/doi-tac/${khach}/thanh-toan`, { khoa_lap: khoa(), so_tien: 7000, phuong_thuc: 'tien_mat' });
      expect(await chu.get(u)).toEqual({ ngay: 40, tien: 3000 });
      await chu.put('/api/thiet-lap', { no_canh_bao_ngay: 40 });
      expect(await chu.get(u)).toEqual({ ngay: 0 });
    } finally {
      await chu.put('/api/thiet-lap', { no_canh_bao_ngay: 0 });
      await m.db.q(`update nguoi_dung set quyen_them = '{}' where ten_dang_nhap = 'thukho'`);
    }
    for (const x of [-1, 1.5, 'a']) expect((await chu.thu('PUT', '/api/thiet-lap', { no_canh_bao_ngay: x })).status).toBe(400);
  });
});
