// Các trường thêm trên phiếu mua, phiếu kho, hóa đơn: lưu rồi đọc lại đúng, lọc đúng, giấu đúng người, và sổ kho, sổ quỹ, sổ nợ vẫn khớp.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { giaTriVon, themThue } from '../shared/tinh.ts';
import { dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm, ton } from './giup.ts';

let m: May;
let chu: Nguoi;
let kia: Nguoi;
let thuKho: Nguoi;
let thuNgan: Nguoi;
const id: Record<string, string> = {};
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  kia = await m.vao('chu', m.b);
  thuKho = await m.vao('thukho');
  thuNgan = await m.vao('thungan');
  for (const n of await m.db.q<{ id: string; ten_dang_nhap: string }>('select id, ten_dang_nhap from nguoi_dung')) id[n.ten_dang_nhap] = n.id;
});
afterAll(async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
  await m.don();
});

const doiTac = async (loai: string, o: object = {}) => (await chu.post('/api/doi-tac', { loai, ten: `${loai} ${khoa()}`, ...o })).id as string;
const xem = (i: string, n = chu) => n.get(`/api/chung-tu/${i}`);
const ds = async (q: string, n = chu) => (await n.get(`/api/chung-tu?co=200&${q}`)).dong as Record<string, any>[];
const dongCua = async (loai: string, ct: string, n = chu) => (await ds(`loai=${loai}`, n)).find((r) => r.id === ct)!;
/** Lọc đúng: phiếu này phải ra, phiếu kia phải mất. */
const locDung = async (q: string, co: string, khong: string) => {
  const r = (await ds(q)).map((x) => x.id);
  expect(r, q).toContain(co);
  expect(r, q).not.toContain(khong);
};
const hang = (o: object = {}) => taoHang(chu, `Hàng ${khoa()}`, { gia_ban: 10_000, ton_dau: 100, gia_von_dau: 6000, ...o });
const kho = (h: { dv: string }, sl: number, o: object = {}) => ({
  khoa_lap: khoa(),
  hoan_thanh: true,
  dong: [{ don_vi_id: h.dv, so_luong: sl }],
  ...o,
});

describe('phiếu tạm và người làm phiếu', () => {
  it('phiếu nhập: giữ lúc và người lưu tạm lần đầu, ghi người nhập, lọc theo người nhập và số hóa đơn đầu vào', async () => {
    const h = await hang();
    const ncc = await doiTac('ncc');
    const dong = [{ don_vi_id: h.dv, so_luong: 2, don_gia: 5000 }];
    const tam = await thuKho.post('/api/nhap-hang', {
      cho_quy_am: true,
      khoa_lap: khoa(),
      hoan_thanh: false,
      ncc_id: ncc,
      dong,
      nguoi_lam_id: id.quanly,
    });
    const [t0] = await m.db.q<{ tao_luc: Date }>('select tao_luc from chung_tu where id = $1', [tam.id]);
    const p = await chu.post('/api/nhap-hang', {
      cho_quy_am: true,
      khoa_lap: khoa(),
      id: tam.id,
      hoan_thanh: true,
      ncc_id: ncc,
      dong,
      nguoi_lam_id: id.quanly,
      so_ngoai: 'HD-0099',
      ghi_chu: 'Giao buổi sáng',
    });
    expect(p.ma).toBe(tam.ma);
    const x = await xem(p.id);
    expect(x).toMatchObject({ nguoi_lap: 'thukho', nguoi_tao: 'chu', nguoi_lam: 'quanly', ghi_chu: 'Giao buổi sáng' });
    expect(new Date(x.lap_luc).getTime()).toBe(t0!.tao_luc.getTime());
    const d = await dongCua('PN', p.id);
    expect(d).toMatchObject({ nguoi_lap: 'thukho', nguoi_lam: 'quanly', so_mat_hang: 1, so_ngoai: 'HD-0099', tien_hang: 10_000 });
    expect(Number(d.so_luong)).toBe(2);
    const khac = await chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ncc_id: ncc, dong });
    expect(await dongCua('PN', khac.id)).toMatchObject({ nguoi_lap: 'chu', nguoi_lam: 'chu' });
    await locDung(`loai=PN&nguoi_lam=${id.quanly}`, p.id, khac.id);
    await locDung(`loai=PN&nguoi_lam=${id.chu}`, khac.id, p.id);
    await locDung('loai=PN&so_ngoai=hd-0099', p.id, khac.id);
    await locDung(`loai=PN&nguoi_lap=${id.thukho}`, p.id, khac.id);
  });
  it('người ngoài chi nhánh, người không có thật: báo lỗi', async () => {
    const h = await hang();
    const o = (nguoi_lam_id: string) => kho(h, 1, { ly_do: 'Hỏng', nguoi_lam_id });
    expect((await chu.thu('POST', '/api/xuat-huy', o(khoa()))).body.loi).toContain('Không thấy người làm phiếu');
    expect((await kia.thu('POST', '/api/xuat-huy', o(id.thukho!))).body.loi).toContain('không còn làm ở chi nhánh này');
    expect((await ton(chu, h.id))[0]).toBe(100);
  });
});

describe('kiểm kho', () => {
  it('cộng riêng phần thừa, phần thiếu; giá trị giấu với người không xem được giá vốn', async () => {
    const [a, b, c] = [await hang(), await hang(), await hang()];
    const dong = [
      { don_vi_id: a.dv, so_luong: 103, ton_luc_dem: 100 },
      { don_vi_id: b.dv, so_luong: 95, ton_luc_dem: 100 },
      { don_vi_id: c.dv, so_luong: 100, ton_luc_dem: 100 },
    ];
    const k = await chu.post('/api/kiem-kho', { khoa_lap: khoa(), hoan_thanh: true, dong, nguoi_lam_id: id.thukho, ghi_chu: 'Kệ số 2' });
    const d = await dongCua('KK', k.id);
    expect([d.sl_thuc, d.sl_tang, d.sl_giam].map(Number)).toEqual([298, 3, -5]);
    expect([d.gt_tang, d.gt_giam, d.tong]).toEqual([18_000, -30_000, -12_000]);
    // Giá trị đếm được tính theo giá vốn 6.000 đ lúc cân bằng kho.
    expect(d.gt_thuc).toBe(298 * 6000);
    expect(d).toMatchObject({ nguoi_lam: 'thukho', nguoi_tao: 'chu', ghi_chu: 'Kệ số 2' });
    await m.db.q(`update vai_tro set quyen = array_remove(quyen, 'gia_von.xem') where ma = 'kho'`);
    const an = await dongCua('KK', k.id, thuKho);
    if (an) expect([an.gt_thuc, an.gt_tang, an.gt_giam, an.tong]).toEqual([undefined, undefined, undefined, null]);
    const chi = await thuKho.thu('GET', `/api/chung-tu/${k.id}`);
    expect(JSON.stringify(chi.body)).not.toContain('gia_tri_von');
  });
  it('tra mã từ tệp: mã hàng ra đơn vị gốc, mã vạch ra đúng đơn vị, mã lạ không trả về; giấu giá vốn', async () => {
    const h = await hang({
      ma_vach: `V${khoa().slice(0, 8)}`,
      thuong_hieu: 'Hiệu Lúa',
      don_vi_phu: [{ ten: 'thùng', quy_doi: 12, gia_ban: 100_000, ma_vach: 'THUNG12' }],
    });
    const [g] = await chu.post('/api/phieu/hang', { ma: [h.ma.toLowerCase(), 'KHONG-CO'] });
    expect(g).toMatchObject({ don_vi_id: h.dv, la_goc: true, thuong_hieu: 'Hiệu Lúa', gia_ban: 10_000 });
    expect([Number(g.ton), Number(g.gia_von)]).toEqual([100, 6000]);
    const thung = await chu.post('/api/phieu/hang', { ma: ['thung12'] });
    expect(thung.map((x: { don_vi: string }) => x.don_vi)).toEqual(['thùng']);
    expect((await thuKho.post('/api/phieu/hang', { hang: [h.id] }))[0].gia_von).toBeUndefined();
    expect((await thuNgan.thu('POST', '/api/phieu/hang', { hang: [h.id] })).status).toBe(403);
  });
});

describe('xuất dùng nội bộ', () => {
  it('danh sách không lẫn với xuất hủy, kho và giá vốn đi như nhau, báo cáo tách dòng mà tổng không đổi', async () => {
    const h = await hang();
    const nay = `tu=${homNay()}&den=${homNay()}`;
    const truoc = await chu.get(`/api/bao-cao/tai-chinh?${nay}`);
    const n = await chu.post(
      '/api/xuat-huy',
      kho(h, 3, { ly_do: 'Dùng cho cửa hàng', loai_xuat: 'noi_bo', nguoi_nhan: 'Tổ bốc xếp', nguoi_lam_id: id.thukho }),
    );
    const x = await chu.post('/api/xuat-huy', kho(h, 2, { ly_do: 'Hỏng vỡ', nguoi_nhan: 'không ghi' }));
    expect(await ton(chu, h.id)).toEqual([95, 6000, 570_000]);
    await locDung('loai=XN', n.id, x.id);
    await locDung('loai=XH', x.id, n.id);
    expect(await dongCua('XN', n.id)).toMatchObject({ tong: 18_000, ly_do: 'Dùng cho cửa hàng', nguoi_nhan: 'Tổ bốc xếp', nguoi_lam: 'thukho' });
    expect((await xem(x.id)).nguoi_nhan).toBe('');
    const sau = await chu.get(`/api/bao-cao/tai-chinh?${nay}`);
    expect([sau.xuat_huy - truoc.xuat_huy, sau.xuat_noi_bo - truoc.xuat_noi_bo]).toEqual([30_000, 18_000]);
    await chu.post(`/api/chung-tu/${n.id}/huy`, HUY);
    expect(await ton(chu, h.id)).toEqual([98, 6000, 588_000]);
  });
  it('phiếu tạm của màn này không làm tiếp được ở màn kia; thu ngân không vào được', async () => {
    const h = await hang();
    const tam = await chu.post('/api/xuat-huy', kho(h, 1, { hoan_thanh: false, ly_do: 'Làm mẫu', loai_xuat: 'noi_bo' }));
    const r = await chu.thu('POST', '/api/xuat-huy', kho(h, 1, { id: tam.id, ly_do: 'Hỏng' }));
    expect([r.status, r.body.loi]).toEqual([400, expect.stringContaining('xuất dùng nội bộ')]);
    expect((await thuNgan.thu('GET', '/api/chung-tu?loai=XN')).status).toBe(403);
    expect((await chu.thu('POST', '/api/xuat-huy', kho(h, 1, { ly_do: 'x', loai_xuat: 'la' }))).status).toBe(400);
  });
});

describe('chuyển hàng: nhận khác số gửi', () => {
  const chuyen = (dong: object[], n = chu, den = m.b) =>
    n.post('/api/chuyen-hang', { khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: den, dong });
  it('nơi nhận tăng đúng số nhận, phần thiếu về kho gửi đúng giá vốn, hai kho cộng lại không đổi', async () => {
    const [a, b, c] = [await hang({ gia_von_dau: 3333 }), await hang(), await hang()];
    const p = await chuyen([
      { don_vi_id: a.dv, so_luong: 7 },
      { don_vi_id: b.dv, so_luong: 4 },
      { don_vi_id: c.dv, so_luong: 2 },
    ]);
    const x = await xem(p.id);
    const du = await chuyen([{ don_vi_id: b.dv, so_luong: 1 }]);
    await kia.post(`/api/chuyen-hang/${du.id}/nhan`);
    const r = await kia.post(`/api/chuyen-hang/${p.id}/nhan`, {
      dong: [
        { id: x.dong[0].id, sl_nhan: 5 },
        { id: x.dong[1].id, sl_nhan: 0 },
      ],
    });
    expect(r.ma).toBe(p.ma);
    expect(await ton(chu, a.id)).toEqual([95, 3333, 316_635]);
    expect(await ton(kia, a.id)).toEqual([5, 3333, 16_665]);
    expect([(await ton(chu, b.id))[0], (await ton(kia, b.id))[0], (await ton(kia, c.id))[0]]).toEqual([99, 1, 2]);
    const [s] = await m.db.q(`select sum(so_luong) as sl, sum(gia_tri) as gt from the_kho where chung_tu_id = $1`, [p.id]);
    expect([Number(s!.sl), Number(s!.gt)]).toEqual([0, 0]);
    expect((await xem(p.id)).dong.map((d: { sl_nhan: string | null }) => d.sl_nhan && Number(d.sl_nhan))).toEqual([5, 0, null]);
    const d = await dongCua('CH', p.id);
    expect([Number(d.so_luong), Number(d.sl_nhan), d.gt_nhan, d.nhan_boi]).toEqual([13, 7, 16_665 + 12_000, 'chu']);
    await locDung('loai=CH&khop=lech', p.id, du.id);
    await locDung('loai=CH&khop=khop', du.id, p.id);
    const [nk] = await m.db.q<{ mo_ta: string }>(`select mo_ta from nhat_ky where chung_tu_id = $1 and viec = 'nhan_hang'`, [p.id]);
    expect(nk!.mo_ta).toContain('nhận 5/7');
    expect((await kia.post(`/api/chuyen-hang/${p.id}/nhan`, { dong: [{ id: x.dong[2].id, sl_nhan: 0 }] })).da_co).toBe(true);
    expect((await chu.thu('POST', `/api/chung-tu/${p.id}/huy`, HUY)).status).toBe(409);
  });
  it('nhận quá số gửi, dòng lạ, dòng trùng, số âm: từ chối và phiếu vẫn đang chuyển', async () => {
    const h = await hang();
    const p = await chuyen([{ don_vi_id: h.dv, so_luong: 3 }]);
    const d = (await xem(p.id)).dong[0].id;
    for (const dong of [[{ id: d, sl_nhan: 4 }], [{ id: khoa(), sl_nhan: 1 }], [{ id: d, sl_nhan: 1 }, { id: d, sl_nhan: 1 }], [{ id: d, sl_nhan: -1 }]]) // biome-ignore format: gọn
      expect((await kia.thu('POST', `/api/chuyen-hang/${p.id}/nhan`, { dong })).status).toBe(400);
    expect((await xem(p.id)).trang_thai).toBe('dang_chuyen');
    await chu.post(`/api/chung-tu/${p.id}/huy`, HUY);
    expect((await ton(chu, h.id))[0]).toBe(100);
  });
  it('hàng theo lô: phải chỉ rõ lô đã tới, lô thiếu quay về đúng lô ở kho gửi', async () => {
    const h = await hang({ theo_doi: 'lo', ton_dau: 0, gia_von_dau: 0 });
    const ncc = await doiTac('ncc');
    const lo = [
      { so_lo: 'A1', han_dung: '2030-01-01', so_luong: 5 },
      { so_lo: 'B2', han_dung: '2031-01-01', so_luong: 5 },
    ];
    await chu.post('/api/nhap-hang', {
      cho_quy_am: true,
      khoa_lap: khoa(),
      hoan_thanh: true,
      ncc_id: ncc,
      dong: [{ don_vi_id: h.dv, so_luong: 10, don_gia: 1000, lo }],
    });
    const lo_id = Object.fromEntries((await m.db.q('select id, so_lo from lo_hang where hang_hoa_id = $1', [h.id])).map((l) => [l.so_lo, l.id]));
    const p = await chuyen([{ don_vi_id: h.dv, so_luong: 8 }]);
    const d = (await xem(p.id)).dong[0].id;
    const nhan = (o: object) => kia.thu('POST', `/api/chuyen-hang/${p.id}/nhan`, { dong: [{ id: d, ...o }] });
    expect((await nhan({ sl_nhan: 6 })).body.loi).toContain('phải chọn lô nào đã tới');
    expect((await nhan({ sl_nhan: 6, lo: [{ id: lo_id.B2, so_luong: 4 }] })).body.loi).toContain('quá số đã gửi');
    expect((await nhan({ sl_nhan: 6, lo: [{ id: lo_id.A1, so_luong: 5 }] })).body.loi).toContain('chưa bằng số nhận');
    const lay = [
      { id: lo_id.A1, so_luong: 3 },
      { id: lo_id.B2, so_luong: 3 },
    ];
    expect((await nhan({ sl_nhan: 6, lo: lay })).status).toBe(200);
    const con = async (cn: string) =>
      (await m.db.q('select l.so_lo, k.so_luong from ton_lo k join lo_hang l on l.id = k.lo_id where k.chi_nhanh_id = $1 and l.hang_hoa_id = $2 order by 1', [cn, h.id])).map((l) => [l.so_lo, Number(l.so_luong)]); // biome-ignore format: gọn
    expect([await con(m.a), await con(m.b)]).toEqual([[['A1', 2], ['B2', 2]], [['A1', 3], ['B2', 3]]]); // biome-ignore format: gọn
    // Phiếu vẫn cho xem đúng các lô đã gửi đi.
    expect((await xem(p.id)).dong[0].lo.map((l: { so_luong: number }) => Number(l.so_luong))).toEqual([5, 3]);
  });
  it('serial: nhận thiếu thì chọn từng serial; không nhận dòng nào thì cả dòng quay về', async () => {
    const h = await hang({ theo_doi: 'serial', ton_dau: 0, gia_von_dau: 0 });
    const lo = ['S1', 'S2', 'S3'].map((so_lo) => ({ so_lo, so_luong: 1 }));
    await chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ncc_id: await doiTac('ncc'), dong: [{ don_vi_id: h.dv, so_luong: 3, don_gia: 1000, lo }] }); // biome-ignore format: gọn
    const s = await m.db.q<{ id: string }>('select id from lo_hang where hang_hoa_id = $1 order by so_lo', [h.id]);
    const gui = async (i: number[]) => {
      const p = await chuyen([{ don_vi_id: h.dv, so_luong: i.length, lo: i.map((k) => ({ id: s[k]!.id, so_luong: 1 })) }]);
      return { p, d: (await xem(p.id)).dong[0].id };
    };
    const a = await gui([0, 1]);
    await kia.post(`/api/chuyen-hang/${a.p.id}/nhan`, { dong: [{ id: a.d, sl_nhan: 1, lo: [{ id: s[1]!.id, so_luong: 1 }] }] });
    const b = await gui([0, 2]);
    await kia.post(`/api/chuyen-hang/${b.p.id}/nhan`, { dong: [{ id: b.d, sl_nhan: 0 }] });
    expect([(await ton(chu, h.id))[0], (await ton(kia, h.id))[0]]).toEqual([2, 1]);
  });
  it('lọc chiều đi, chiều về, theo ngày nhận; tồn nơi nhận trên form', async () => {
    const h = await hang();
    const di = await chuyen([{ don_vi_id: h.dv, so_luong: 5 }]);
    await kia.post(`/api/chuyen-hang/${di.id}/nhan`);
    const ve = await chuyen([{ don_vi_id: h.dv, so_luong: 1 }], kia, m.a);
    await locDung('loai=CH&chieu=di', di.id, ve.id);
    await locDung('loai=CH&chieu=den', ve.id, di.id);
    await locDung(`loai=CH&theo_ngay=nhan&tu=${homNay()}&den=${homNay()}`, di.id, ve.id);
    const [g] = await chu.post('/api/phieu/hang', { hang: [h.id], chi_nhanh_den_id: m.b });
    expect([Number(g.ton), Number(g.ton_den)]).toEqual([95, 4]);
  });
});

describe('khoản phụ', () => {
  it('danh mục: thêm, sửa, trùng tên, sai mức, xóa; người khác chỉ xem', async () => {
    const k = await chu.post('/api/khoan-phu', { loai: 'thu_khac', ten: 'Phí cẩu hàng', kieu: 'phan_tram', muc: 1.5, tu_dong: true });
    await chu.put(`/api/khoan-phu/${k.id}`, { loai: 'thu_khac', ten: 'Phí cẩu', muc: 20_000, hoat_dong: false });
    const [r] = (await thuNgan.get('/api/khoan-phu?loai=thu_khac')) as { id: string }[];
    expect(r).toMatchObject({ id: k.id, ten: 'Phí cẩu', kieu: 'tien', tu_dong: false, hoat_dong: false });
    expect(await chu.get('/api/khoan-phu?dang_dung=1')).toEqual([]);
    expect((await chu.thu('POST', '/api/khoan-phu', { loai: 'thu_khac', ten: 'Phí cẩu' })).body.loi).toBe('Tên khoản đã có');
    for (const o of [{ kieu: 'phan_tram', muc: 101 }, { muc: 1.5 }, { muc: -1 }, { loai: 'la' }, { ten: '' }])
      expect((await chu.thu('POST', '/api/khoan-phu', { loai: 'thu_khac', ten: 'Khác', ...o })).status).toBe(400);
    expect((await thuNgan.thu('POST', '/api/khoan-phu', { loai: 'thu_khac', ten: 'Lạ' })).status).toBe(403);
    expect((await chu.thu('DELETE', `/api/khoan-phu/${k.id}`)).status).toBe(200);
    expect((await chu.thu('DELETE', `/api/khoan-phu/${k.id}`)).status).toBe(404);
  });
  it('phiếu nhập nhiều khoản: tổng phải khớp từng ô; giá vốn, nợ, quỹ y như gửi một số', async () => {
    const nhap = async (o: object) => {
      const h = await hang({ ton_dau: 0, gia_von_dau: 0 });
      const ncc = await doiTac('ncc');
      const r = await chu.thu('POST', '/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ncc_id: ncc, dong: [{ don_vi_id: h.dv, so_luong: 3, don_gia: 10_000 }], chi_phi: 700, chi_phi_khac: 300, da_tra: 1000, ...o }); // biome-ignore format: gọn
      return { r, h, no: (await chu.get(`/api/doi-tac/${ncc}/so-no`)).doi_tac.no };
    };
    const k = (ten: string, so_tien: number, loai: string) => ({ ten, so_tien, loai });
    const khoan_phu = [k('Bốc xếp', 500, 'chi_phi_ncc'), k('Bao bì', 200, 'chi_phi_ncc'), k('Thuê xe', 300, 'chi_phi_khac')];
    const [mot, nhieu] = [await nhap({}), await nhap({ khoan_phu })];
    expect([await ton(chu, nhieu.h.id), nhieu.no]).toEqual([await ton(chu, mot.h.id), mot.no]);
    expect([(await xem(nhieu.r.body.id)).khoan_phu, (await xem(mot.r.body.id)).khoan_phu]).toEqual([khoan_phu, []]);
    expect((await nhap({ khoan_phu: khoan_phu.slice(1) })).r.body.loi).toContain('cộng lại là 200');
    expect((await nhap({ khoan_phu: [k('Lạ', 0, 'thu_khac')] })).r.status).toBe(400);
  });
  it('hóa đơn nhận tên từng khoản thu khác', async () => {
    const h = await hang();
    const ban = (khoan_phu: object[]) => chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000 }], thu_khac: 3000, khoan_phu, thanh_toan: tm(13_000) }); // biome-ignore format: gọn
    const khoan_phu = [{ ten: 'Phí ship', so_tien: 3000, loai: 'thu_khac' }];
    const x = await xem((await ban(khoan_phu)).body.id);
    expect([x.khoan_phu, x.phu_phi, x.tong]).toEqual([khoan_phu, 3000, 13_000]);
    expect((await ban([{ ...khoan_phu[0], so_tien: 2000 }])).status).toBe(400);
  });
});

describe('đặt hàng nhập, thuế đầu vào, hàng trả', () => {
  it('thuế nằm trong đơn giá: lưu %, tiền thuế; tiền hàng, giá vốn không đổi; không lọt vào thuế bán ra', async () => {
    expect([themThue(10_000, '8'), themThue(999, '10'), themThue(10_000, 'KCT'), giaTriVon(2, '12.000', '333.3333')]).toEqual([10_800, 1099, 10_000, 8000]); // biome-ignore format: gọn
    const h = await hang({ ton_dau: 0, gia_von_dau: 0 });
    const ncc = await doiTac('ncc');
    const dong = [{ don_vi_id: h.dv, so_luong: 10, don_gia: 10_800, thue: '8' }];
    const nay = `tu=${homNay()}&den=${homNay()}`;
    const thue = async () => (await chu.get(`/api/thue/bang-ke?${nay}`)).tong;
    const truoc = await thue();
    const dn = await chu.post('/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: ncc, dong, nguoi_lam_id: id.thukho, ghi_chu: 'Gọi trước' });
    const don = await xem(dn.id);
    expect([don.tien_thue, don.dong[0].thue, don.dong[0].tien_thue]).toEqual([8000, '8', 8000]);
    const pn = await chu.post('/api/nhap-hang', {
      cho_quy_am: true,
      khoa_lap: khoa(),
      hoan_thanh: true,
      ncc_id: ncc,
      don_dat_id: dn.id,
      dong: [{ ...dong[0], so_luong: 4, dong_dat_id: don.dong[0].id }],
      da_tra: 20_000,
    });
    expect((await xem(pn.id)).tien_thue).toBe(3200);
    expect(await ton(chu, h.id)).toEqual([4, 10_800, 43_200]);
    expect(await thue()).toEqual(truoc);
    const d = await dongCua('DN', dn.id);
    expect(d).toMatchObject({
      so_ngay_cho: 0,
      da_tra_ncc: 20_000,
      nguoi_lam: 'thukho',
      phieu_con: [{ id: pn.id, ma: pn.ma }],
      ma_tra: pn.ma,
      tien_hang: 108_000,
    });
    const tn = await chu.post('/api/tra-nhap', { khoa_lap: khoa(), phieu_nhap_id: pn.id, nguoi_lam_id: id.thukho, ghi_chu: 'Sai loại', dong: [{ dong_goc_id: (await xem(pn.id)).dong[0].id, so_luong: 1 }] }); // biome-ignore format: gọn
    expect(await dongCua('PN', pn.id)).toMatchObject({ goc_loai: 'DN', ma_goc: dn.ma, ma_tra: tn.ma });
    expect(await dongCua('TN', tn.id)).toMatchObject({ nguoi_lam: 'thukho', ma_goc: pn.ma, tien_hang: 10_800, giam_gia: 0, ghi_chu: 'Sai loại' });
    const kh = await chu.post('/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: ncc, dong });
    await locDung(`loai=DN&nguoi_lam=${id.thukho}`, dn.id, kh.id);
    expect((await chu.thu('POST', '/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: ncc, dong: [{ ...dong[0], thue: '7' }] })).status).toBe(400);
  });
  it('số ngày chờ đếm theo ngày Việt Nam và thôi đếm khi xong đơn', async () => {
    const h = await hang();
    const dn = await chu.post('/api/dat-nhap', {
      khoa_lap: khoa(),
      doi_tac_id: await doiTac('ncc'),
      dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1 }],
    });
    await luiNgay(m.db, `update chung_tu set thoi_gian = now() - interval '3 days' where id = $1`, [dn.id]);
    expect((await dongCua('DN', dn.id)).so_ngay_cho).toBe(3);
    await chu.post(`/api/chung-tu/${dn.id}/ket-thuc`);
    const d = await dongCua('DN', dn.id);
    expect([d.so_ngay_cho, new Date(d.cap_nhat_luc) > new Date(d.lap_luc)]).toEqual([null, true]);
  });
});

describe('đặt hàng, hóa đơn, trả hàng', () => {
  const khachDu = () => doiTac('khach', { sdt: `09${String(Date.now()).slice(-8)}`, dia_chi: 'Số 5 đường làng', email: 'a@vi-du.vn' });
  it('đơn đặt giữ kênh bán, nơi giao; danh sách có mã hóa đơn; lọc kênh, người nhận đặt, phương thức', async () => {
    const h = await hang();
    const khach = await khachDu();
    const giao_dat = { nguoi_nhan: 'Anh Tư', sdt: '0911222333', dia_chi: 'Ấp 3', khu_vuc: 'Tỉnh Mẫu', phuong_xa: 'Xã Mẫu' };
    const dong = [{ don_vi_id: h.dv, so_luong: 2, don_gia: 10_000 }];
    const a = await chu.post('/api/dat-hang', {
      khoa_lap: khoa(),
      doi_tac_id: khach,
      dong,
      coc: 5000,
      kenh: 'Zalo',
      giao_dat,
      nguoi_ban_id: id.thungan,
    });
    const b = await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: khach, dong });
    const x = await xem(a.id);
    expect([x.kenh, x.giao_dat]).toEqual(['Zalo', giao_dat]);
    const hd = await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: khach, don_dat_id: a.id, thanh_toan: tm(15_000), dong: [{ ...dong[0], dong_dat_id: x.dong[0].id }] }); // biome-ignore format: gọn
    expect(await dongCua('DH', a.id)).toMatchObject({
      nguoi_ban: 'thungan',
      phieu_con: [{ id: hd.id, ma: hd.ma }],
      giao_dat: null,
      doi_tac_dia_chi: 'Số 5 đường làng',
    });
    expect((await xem(hd.id)).kenh).toBe('Zalo');
    await locDung('loai=DH&kenh=Zalo', a.id, b.id);
    await locDung(`loai=DH&nguoi_ban=${id.thungan}`, a.id, b.id);
    await locDung('loai=DH&phuong_thuc=tien_mat', a.id, b.id);
    await chu.post(`/api/doi-tac/${khach}/xoa-du-lieu`);
    expect((await xem(a.id)).giao_dat).toBeNull();
  });
  it('hóa đơn: bảng giá, còn nợ, giao hàng, trạng thái trả; lịch sử tiền có giờ và người thu', async () => {
    const h = await hang();
    const khach = await khachDu();
    const bg = await chu.post('/api/bang-gia', { ten: `Sỉ ${khoa()}` });
    const dong = [{ don_vi_id: h.dv, so_luong: 2, don_gia: 10_000 }];
    const giao = { nguoi_nhan: 'Chị Ba', dia_chi: 'Chợ xã', ma_van_don: 'VD7' };
    const a = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      khach_id: khach,
      bang_gia_id: bg.id,
      dong,
      thanh_toan: tm(12_000),
      giao,
      nguoi_ban_id: id.thungan,
    });
    const b = await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong, thanh_toan: tm(20_000) });
    const x = await xem(a.id);
    expect([x.bang_gia, x.quy[0].nguoi_tao, typeof x.quy[0].thoi_gian]).toEqual([(await chu.get('/api/bang-gia')).find((g: { id: string }) => g.id === bg.id).ten, 'chu', 'string']); // biome-ignore format: gọn
    expect(await dongCua('HD', a.id)).toMatchObject({ con_no: 8000, nguoi_ban: 'thungan', giao_luc: null, doi_tac_email: 'a@vi-du.vn' });
    await locDung(`loai=HD&bang_gia=${bg.id}`, a.id, b.id);
    await locDung('loai=HD&giao=co', a.id, b.id);
    await locDung('loai=HD&giao=khong', b.id, a.id);
    await locDung(`loai=HD&nguoi_ban=${id.thungan}`, a.id, b.id);
    await chu.post(`/api/giao-hang/${a.id}/trang-thai`, { trang_thai: 'da_giao' });
    expect((await dongCua('HD', a.id)).giao_luc).not.toBeNull();
    const tra = (o: object) => chu.post('/api/tra-hang', { khoa_lap: khoa(), ...o });
    const t1 = await tra({
      hoa_don_id: a.id,
      dong: [{ dong_goc_id: x.dong[0].id, so_luong: 1 }],
      nguoi_lam_id: id.quanly,
      phi_tra: 1000,
      ghi_chu: 'Dư',
    });
    await locDung('loai=HD&tra_hang=mot_phan', a.id, b.id);
    await locDung('loai=HD&tra_hang=chua', b.id, a.id);
    await tra({ hoa_don_id: a.id, dong: [{ dong_goc_id: x.dong[0].id, so_luong: 1 }] });
    await locDung('loai=HD&tra_hang=het', a.id, b.id);
    const nhanh = await tra({ dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }] });
    expect(await dongCua('TH', t1.id)).toMatchObject({
      nguoi_ban: 'thungan',
      nguoi_lam: 'quanly',
      phu_phi: 1000,
      tien_hang: 10_000,
      ma_goc: a.ma,
      kenh: 'Tại quầy',
      van_don_ban: 'VD7',
    });
    await locDung('loai=TH&loai_tra=theo_hd', t1.id, nhanh.id);
    await locDung('loai=TH&loai_tra=nhanh', nhanh.id, t1.id);
    await locDung(`loai=TH&nguoi_lam=${id.quanly}`, t1.id, nhanh.id);
    await locDung('loai=TH&kenh=Tại quầy', t1.id, nhanh.id);
  });
  it('danh sách che số khách với người không xuất được dữ liệu, giấu địa chỉ với người không có quyền khách', async () => {
    const h = await hang();
    const khach = await khachDu();
    const hd = await thuNgan.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: khach, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000 }], thanh_toan: tm(10_000) }); // biome-ignore format: gọn
    const du = await dongCua('HD', hd.id);
    expect(du.doi_tac_sdt).toMatch(/^09\d{8}$/);
    expect(await dongCua('HD', hd.id, thuNgan)).toMatchObject({
      doi_tac_sdt: `•••••••${du.doi_tac_sdt.slice(-3)}`,
      doi_tac_dia_chi: 'Số 5 đường làng',
    });
    await m.db.q(`update vai_tro set quyen = array_remove(quyen, 'khach.sua') where ma = 'thu_ngan'`);
    expect(await dongCua('HD', hd.id, thuNgan)).toMatchObject({
      doi_tac_dia_chi: null,
      doi_tac_email: null,
      doi_tac_ngay_sinh: null,
      doi_tac_khu_vuc: null,
    });
    await m.db.q(`update vai_tro set quyen = array_append(quyen, 'khach.sua') where ma = 'thu_ngan'`);
  });
  it('sửa ghi chú, người bán: ghi nhật ký cũ và mới, phiếu trả đi theo; đã hủy, đã chốt lương, đã khóa sổ thì không', async () => {
    const h = await hang();
    const ban = (o: object = {}) => chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 10_000 }], thanh_toan: tm(20_000), ghi_chu: 'Cũ', nguoi_ban_id: id.thungan, ...o }); // biome-ignore format: gọn
    const hd = await ban();
    const goc = (await xem(hd.id)).dong[0].id;
    const th = await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong: [{ dong_goc_id: goc, so_luong: 1 }] });
    const sua = (i: string, o: object = {}, n = chu) => n.thu('PUT', `/api/chung-tu/${i}/ghi-chu`, { ghi_chu: 'Mới', nguoi_ban_id: id.quanly, ...o });
    expect((await sua(hd.id, {}, thuNgan)).status).toBe(403);
    expect((await sua(th.id)).status).toBe(404);
    expect((await sua(hd.id, { nguoi_ban_id: khoa() })).status).toBe(400);
    expect((await sua(hd.id)).status).toBe(200);
    const x = await xem(hd.id);
    expect([x.ghi_chu, x.nguoi_ban, x.tong, (await xem(th.id)).nguoi_ban]).toEqual(['Mới', 'quanly', 20_000, 'quanly']);
    const [k] = await m.db.q<{ mo_ta: string }>(`select mo_ta from nhat_ky where viec = 'sua_hoa_don' and chung_tu_id = $1`, [hd.id]);
    expect(k!.mo_ta).toBe(`Sửa ${hd.ma}: người bán từ thungan sang quanly; ghi chú từ "Cũ" sang "Mới"`);
    await sua(hd.id);
    expect(await m.db.q(`select 1 from nhat_ky where viec = 'sua_hoa_don' and chung_tu_id = $1`, [hd.id])).toHaveLength(1);

    const [nv] = await m.db.q<{ id: string }>('select id from nhan_vien where nguoi_dung_id = $1', [id.thungan2]);
    await chu.put(`/api/nhan-vien/${nv!.id}/muc`, { muc_luong: 300_000, loai_luong: 'cong' });
    await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: nv!.id, ngay: homNay(), loai: 'lam', cong: 1 });
    await chu.post(`/api/nhan-vien/${nv!.id}/chot-luong`, { thang: homNay().slice(0, 7) });
    expect((await sua(hd.id, { nguoi_ban_id: id.thungan2 })).body.loi).toContain('đã chốt nên không đổi người bán được');
    expect((await sua(hd.id, { ghi_chu: 'Chỉ đổi ghi chú' })).status).toBe(200);

    const bo = await ban();
    await chu.post(`/api/chung-tu/${bo.id}/huy`, HUY);
    expect((await sua(bo.id)).status).toBe(409);
    const cu = await ban();
    await luiNgay(m.db, `update chung_tu set thoi_gian = '2020-01-05' where id = $1`, [cu.id]);
    await chu.put(`/api/chi-nhanh/${m.a}/khoa-so`, { den_ngay: '2020-01-31' });
    expect((await sua(cu.id)).body.loi).toContain('Sổ đã khóa');
  });
  it('ô lọc nhận giá trị lạ thì báo sai chứ không bỏ qua', async () => {
    for (const q of ['giao=x', 'tra_hang=x', 'loai_tra=x', 'chieu=x', 'khop=x', 'theo_ngay=x', 'nguoi_lam=x', 'nguoi_ban=x', 'bang_gia=x'])
      expect((await chu.thu('GET', `/api/chung-tu?loai=HD&${q}`)).status, q).toBe(400);
  });
});
