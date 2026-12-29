import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { dung, HUY, homNay, khoa, kiemSo, type May, type Nguoi, taoHang } from './giup.ts';

// Chi tiết phiếu, lô, bảng giá, tiền về, nhân viên: mỗi thứ kèm đủ mã để màn hình mở được thứ liên quan. Số mong đợi tính tay.
let m: May;
let chu: Nguoi;
let chuB: Nguoi;
let tra: Awaited<ReturnType<typeof taoHang>>;
const sau = (ngay: number) => new Date(Date.now() + 7 * 3600_000 + ngay * 86_400_000).toISOString().slice(0, 10);
beforeAll(async () => {
  m = await dung();
  await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'chu'`, [m.b]);
  [chu, chuB] = await Promise.all([m.vao('chu'), m.vao('chu', m.b)]);
  tra = await taoHang(chu, 'Trà xanh', { gia_ban: 100_000, ton_dau: 10_000, gia_von_dau: 60_000 });
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});
let dem = 0;
const doiTac = async (loai: string, o: object = {}, n = chu) => (await n.post('/api/doi-tac', { loai, ten: `Người ${++dem}`, ...o })).id as string;
const maCua = async (bang: 'doi_tac' | 'nhan_vien', id: string) =>
  (await m.db.q<{ ma: string }>(`select ma from ${bang} where id = $1`, [id]))[0]!.ma;
const ban = (sl: number, o: object = {}, n = chu) =>
  n.post('/api/ban-hang', { khoa_lap: khoa(), thanh_toan: [], dong: [{ don_vi_id: tra.dv, so_luong: sl, don_gia: 100_000 }], ...o });

describe('một phiếu', () => {
  test('lịch sử thao tác chỉ gồm việc của phiếu đó; phiếu ở chi nhánh khác thì báo là không mở được ở đây', async () => {
    const [k1, k2] = [await ban(1, { khach_id: await doiTac('khach') }), await ban(1, { khach_id: await doiTac('khach') })];
    await chu.post(`/api/chung-tu/${k1.id}/huy`, HUY);
    const cua = async (id: string, n = chu, them = '') =>
      (await n.get(`/api/nhat-ky?phieu=${id}${them}`)) as { dong: Record<string, any>[]; tong_so: number };
    const mot = await cua(k1.id);
    expect(mot.tong_so).toBe(2);
    expect(mot.dong.map((d) => [d.chung_tu_id, d.ma_phieu, d.o_day, d.mo_ta.includes(k1.ma)])).toEqual([
      [k1.id, k1.ma, true, true],
      [k1.id, k1.ma, true, true],
    ]);
    expect((await cua(k2.id)).tong_so).toBe(1);
    // Đứng ở chi nhánh kia: xem riêng thì không có dòng nào, xem mọi chi nhánh thì thấy chữ nhưng không mở được phiếu.
    expect((await cua(k1.id, chuB)).tong_so).toBe(0);
    expect((await cua(k1.id, chuB, '&tat_ca=1')).dong.map((d) => [d.o_day, d.ma_phieu])).toEqual([
      [false, k1.ma],
      [false, k1.ma],
    ]);
    expect((await chuB.thu('GET', `/api/chung-tu/${k1.id}`)).status).toBe(404);
    expect((await (await m.vao('thungan')).thu('GET', `/api/nhat-ky?phieu=${k1.id}`)).status).toBe(403);
  });

  test('đơn đặt hẹn giao cho biết mã bên giao và mã người giao', async () => {
    const [k, g] = [await doiTac('khach'), await doiTac('giao_hang')];
    const nv = (await chu.post('/api/nhan-vien', { ten: 'Anh Giao', chi_nhanh_id: m.a })).id as string;
    const dat = async (giao_dat: object) => {
      const { id } = await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k, dong: [{ don_vi_id: tra.dv, so_luong: 1, don_gia: 100_000 }], giao_dat: { nguoi_nhan: 'Chị Bình', dia_chi: 'Số 5', ...giao_dat } }); // biome-ignore format: gọn
      return (await chu.get(`/api/chung-tu/${id}`)).giao_dat as Record<string, unknown>;
    };
    expect(await dat({ doi_tac_id: g, nguoi_giao_id: nv })).toMatchObject({
      doi_tac_ma: await maCua('doi_tac', g),
      nguoi_giao: 'Anh Giao',
      nguoi_giao_ma: await maCua('nhan_vien', nv),
      nguoi_nhan: 'Chị Bình',
    });
    expect(await dat({ nguoi_giao_id: nv })).toMatchObject({ nguoi_giao_ma: await maCua('nhan_vien', nv) });
    expect((await dat({})).nguoi_giao_ma ?? null).toBeNull();
  });

  test('voucher tặng kèm hóa đơn chỉ ra hóa đơn đã dùng mã đó', async () => {
    const dot = (await chu.post('/api/voucher/dot', { ten: 'Đợt tặng', giam: 10_000, den_ngay: sau(30), so_luong: 5 })).id as string;
    const km = (await chu.post('/api/khuyen-mai', { ten: 'Mua nhiều tặng mã', pham_vi: 'hoa_don', kieu: 'tien', muc: 1, tien_tu: 0, hinh_thuc: 'tang_voucher', bac: [{ tien_tu: 900_000, dot_id: dot }], tu_ngay: homNay(), den_ngay: sau(30) })).id as string; // biome-ignore format: gọn
    const k = await doiTac('khach');
    const goc = await ban(9, { khach_id: k });
    await m.db.q('update khuyen_mai set hoat_dong = false where id = $1', [km]);
    const tang = async () => (await chu.get(`/api/chung-tu/${goc.id}`)).voucher_tang as Record<string, any>[];
    const [v] = await tang();
    expect(v).toMatchObject({ da_dung: false, dung_o: null, dung_o_id: null });
    const sauDo = await ban(1, { khach_id: k, voucher: v!.ma, giam_gia: 10_000 });
    expect(await tang()).toMatchObject([{ ma: v!.ma, da_dung: true, dung_o: sauDo.ma, dung_o_id: sauDo.id }]);
  });
});

test('lịch sử lô: nhập của ai, bán cho ai; phiếu của chi nhánh khác không bấm được', async () => {
  const sua = await taoHang(chu, 'Sữa có hạn', { gia_ban: 30_000, theo_doi: 'lo' });
  const ncc = await doiTac('ncc');
  await chu.post('/api/nhap-hang', { khoa_lap: khoa(), cho_quy_am: true, hoan_thanh: true, ncc_id: ncc, dong: [{ don_vi_id: sua.dv, so_luong: 5, don_gia: 20_000, lo: [{ so_lo: 'L1', han_dung: sau(100), so_luong: 5 }] }] }); // biome-ignore format: gọn
  const [lo] = await m.db.q<{ id: string }>('select id from lo_hang where hang_hoa_id = $1', [sua.id]);
  const di = await chu.post('/api/chuyen-hang', { khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: m.b, dong: [{ don_vi_id: sua.dv, so_luong: 2, lo: [{ id: lo!.id, so_luong: 2 }] }] }); // biome-ignore format: gọn
  await chuB.post(`/api/chuyen-hang/${di.id}/nhan`, {});
  const kB = await doiTac('khach', {}, chuB);
  const hd = await ban(0, { khach_id: kB, dong: [{ don_vi_id: sua.dv, so_luong: 1, don_gia: 30_000, lo: [{ id: lo!.id, so_luong: 1 }] }] }, chuB);
  const xem = async (n: Nguoi) =>
    ((await n.get(`/api/lo/${lo!.id}/lich-su`)) as Record<string, any>[]).map((d) => [
      d.loai,
      d.chi_nhanh,
      Number(d.so_luong),
      d.o_day,
      d.doi_tac_ma,
      d.doi_tac_loai,
    ]);
  const [maNcc, maK] = [await maCua('doi_tac', ncc), await maCua('doi_tac', kB)];
  // Phiếu chuyển thuộc cả nơi đi lẫn nơi nhận nên hai bên đều mở được.
  expect(await xem(chu)).toEqual([
    ['HD', 'Hai', -1, false, maK, 'khach'],
    ['CH', 'Hai', 2, true, null, null],
    ['CH', 'Một', -2, true, null, null],
    ['PN', 'Một', 5, true, maNcc, 'ncc'],
  ]);
  expect((await xem(chuB)).map((d) => [d[0], d[3]])).toEqual([
    ['HD', true],
    ['CH', true],
    ['CH', true],
    ['PN', false],
  ]);
  expect((await chu.thu('GET', `/api/chung-tu/${hd.id}`)).status).toBe(404);
});

test('phiếu thu chuyển khoản kể đúng các khoản tiền đã về, gỡ khoản nào thì thôi kể khoản đó', async () => {
  const [tk] = await m.db.q<{ id: string }>(`select id from tai_khoan_quy where loai = 'ngan_hang' order by ten limit 1`);
  const thu = async (phuong_thuc: string, tai_khoan_id?: string) => {
    const { id } = await ban(1, { thanh_toan: [{ phuong_thuc, so_tien: 100_000, tai_khoan_id }] });
    return (await chu.get(`/api/chung-tu/${id}`)).quy[0].id as string;
  };
  const noi = async (id: string) => {
    const { da_ve, tien_ve } = (await chu.get(`/api/so-quy/${id}`)).noi;
    return [da_ve, tien_ve.map((v: { so_tien: number }) => v.so_tien)];
  };
  const truoc = await thu('chuyen_khoan', tk!.id);
  expect(await noi(truoc)).toEqual([null, []]); // chưa bật theo dõi thì không nói gì về tiền về
  await chu.put('/api/tien-ve/cau-hinh', { kenh: 'tay', nguoi_gui: ['NGANHANG'], khong_theo_doi: [], cho_phut: 15 });
  const p = await thu('chuyen_khoan', tk!.id);
  expect(await noi(p)).toEqual([0, []]);
  expect(await noi(await thu('tien_mat'))).toEqual([null, []]);
  const ngay = sau(-1);
  const ve = async (tien: number, gio: string) => {
    const r = await chu.post('/api/tien-ve/dan', {
      tin: `TK 0123456789 GD: +${tien.toLocaleString('en-US')}VND ${gio} ${ngay.split('-').reverse().join('/')} ND: chuyen tien`,
    });
    await chu.post(`/api/tien-ve/${r.id}/khop`, { phieu: [p] });
    return r.id as string;
  };
  const dau = await ve(60_000, '09:15');
  expect(await noi(p)).toEqual([60_000, [60_000]]);
  await ve(40_000, '09:30');
  expect(await noi(p)).toEqual([100_000, [60_000, 40_000]]);
  const [mot] = (await chu.get(`/api/so-quy/${p}`)).noi.tien_ve;
  expect([mot.id, new Date(mot.luc).toISOString()]).toEqual([dau, `${ngay}T02:15:00.000Z`]);
  await chu.post(`/api/tien-ve/${dau}/go`, HUY);
  expect(await noi(p)).toEqual([40_000, [40_000]]);
});

describe('bảng giá, khuyến mại, nhân viên', () => {
  test('bảng giá: nhóm khách đang dùng nó, khách trong nhóm, hóa đơn đã bán theo nó', async () => {
    const bang = (await chu.post('/api/bang-gia', { ten: 'Giá sỉ' })).id as string;
    await chu.post('/api/nhom-khach', { ten: 'Khách sỉ', giam: 0, bang_gia_id: bang });
    const k = await doiTac('khach', { nhom: 'Khách sỉ' });
    const [hoSo] = (await chu.get(`/api/doi-tac?loai=khach&q=${await maCua('doi_tac', k)}`)).dong;
    expect([hoSo.nhom_bang_gia, hoSo.nhom_bang_gia_ten]).toEqual([bang, 'Giá sỉ']);
    const [le] = (await chu.get(`/api/doi-tac?loai=khach&q=${await maCua('doi_tac', await doiTac('khach'))}`)).dong;
    expect([le.nhom_bang_gia ?? null, le.nhom_bang_gia_ten ?? null]).toEqual([null, null]);
    expect((await chu.get('/api/nhom-khach')).filter((n: { bang_gia_id: string }) => n.bang_gia_id === bang)).toMatchObject([{ ten: 'Khách sỉ', bang_gia: 'Giá sỉ', so_khach: 1 }]); // biome-ignore format: gọn
    const hd = await ban(1, { khach_id: k, bang_gia_id: bang });
    await ban(1, { khach_id: k });
    const ds = await chu.get(`/api/chung-tu?loai=HD&bang_gia=${bang}`);
    expect([ds.tong_so, ds.dong[0].id]).toEqual([1, hd.id]);
  });

  test('khuyến mại cho một mặt hàng kèm mã hàng; cho cả cửa hàng thì không có mã', async () => {
    const lap = async (o: object) =>
      (await chu.post('/api/khuyen-mai', { ten: `Giảm ${++dem}`, kieu: 'tien', muc: 1, tien_tu: 9e10, tu_ngay: homNay(), den_ngay: sau(30), ...o }))
        .id as string;
    const [mot, ca] = [await lap({ pham_vi: 'hang', hang_hoa_id: tra.id, tien_tu: 0, sl_tu: 9e5 }), await lap({ pham_vi: 'hoa_don' })];
    const ds = (await chu.get('/api/khuyen-mai')).dong as { id: string; hang_ma: string | null }[];
    expect([mot, ca].map((id) => ds.find((k) => k.id === id)!.hang_ma)).toEqual([tra.ma, null]);
  });

  test('tin Zalo đã gửi kèm mã khách', async () => {
    const k = await doiTac('khach');
    const h = await ban(1, { khach_id: k });
    await m.db.q(`insert into tin_zalo (so_goc, chung_tu_id, doi_tac_id, trang_thai) values ($1, $2, $3, 'bo')`, [h.ma, h.id, k]);
    expect((await chu.get('/api/zalo/tin')).dong.find((t: { ma: string }) => t.ma === h.ma)).toMatchObject({
      chung_tu_id: h.id,
      khach_ma: await maCua('doi_tac', k),
    });
  });

  test('nhân viên: khách phụ trách, bảng công, tài khoản đăng nhập đều chỉ đúng hồ sơ', async () => {
    const [nd] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'thungan2'`);
    const [k1, k2] = [await doiTac('khach', { phu_trach_id: nd!.id }), await doiTac('khach', { phu_trach_id: nd!.id })];
    await doiTac('khach');
    const ds = await chu.get(`/api/doi-tac?loai=khach&phu_trach=${nd!.id}`);
    expect([ds.tong_so, ds.dong.map((d: { id: string }) => d.id).sort()]).toEqual([2, [k1, k2].sort()]);
    const { nguoi } = (await chu.get(`/api/nhan-vien/cham-cong?thang=${homNay().slice(0, 7)}`)) as { nguoi: { ten: string; ma: string }[] };
    expect(nguoi.find((n) => n.ten === 'thungan2')!.ma).toBe('thungan2');
    // Hồ sơ chỉ mở được ở chi nhánh người đó làm.
    const hoSo = async (n: Nguoi) => ((await n.get('/api/nguoi-dung')) as { ten_dang_nhap: string; ho_so: object }[]).find((d) => d.ten_dang_nhap === 'thungan2')!.ho_so; // biome-ignore format: gọn
    expect([await hoSo(chu), await hoSo(chuB)]).toMatchObject([
      { ma: 'thungan2', o_day: true },
      { ma: 'thungan2', o_day: false },
    ]);
    expect(((await chuB.get('/api/nhan-vien')) as { ma: string }[]).some((n) => n.ma === 'thungan2')).toBe(false);
  });
});
