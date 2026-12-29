import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { dung, HUY, homNay, khoa, kiemSo, type May, type Nguoi, taoHang, tm } from './giup.ts';

// Trang khách hàng, nhà cung cấp, bên giao; khuyến mại, voucher; và soát trước khi xóa để không nơi nào trỏ vào chỗ trống. Số mong đợi tính tay.
let m: May;
let chu: Nguoi;
let tra: Awaited<ReturnType<typeof taoHang>>;
const sau = (ngay: number) => new Date(Date.now() + 7 * 3600_000 + ngay * 86_400_000).toISOString().slice(0, 10);
beforeAll(async () => {
  m = await dung();
  await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'chu'`, [m.b]);
  chu = await m.vao('chu');
  tra = await taoHang(chu, 'Trà xanh', { gia_ban: 100_000, ton_dau: 10_000, gia_von_dau: 60_000 });
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});
let dem = 0;
const doiTac = async (loai: string, o: object = {}, n = chu) => (await n.post('/api/doi-tac', { loai, ten: `Người ${++dem}`, ...o })).id as string;
const ban = (sl: number, o: Record<string, any> = {}, n = chu) =>
  n.post('/api/ban-hang', { khoa_lap: khoa(), thanh_toan: [], ...o, dong: [{ don_vi_id: tra.dv, so_luong: sl, don_gia: 100_000, ...o.dong }] });
const dat = async (o: object = {}, n = chu) =>
  (await n.post('/api/dat-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: tra.dv, so_luong: 1, don_gia: 100_000 }], ...o })).id as string;
const giao = (doi_tac_id: string | null, o: object = {}) => ({ doi_tac_id, nguoi_nhan: 'Người nhận', dia_chi: 'Số 1', phi: 0, thu_ho: false, ...o });
const km = async (o: object) => (await chu.post('/api/khuyen-mai', { ten: `Khuyến mại ${++dem}`, pham_vi: 'hoa_don', kieu: 'tien', muc: 1, tien_tu: 9e10, tu_ngay: homNay(), den_ngay: sau(30), ...o })).id as string; // biome-ignore format: gọn
const dotVc = async (o: object = {}) =>
  (await chu.post('/api/voucher/dot', { ten: `Đợt ${++dem}`, giam: 10_000, den_ngay: sau(30), so_luong: 5, ...o })).id as string;
const tong = async (url: string, n = chu) => (await n.get(url)).tong_so as number;
const loi = async (cach: string, url: string, b?: unknown, n = chu) => {
  const r = await n.thu(cach, url, b);
  return [r.status, r.body.loi];
};

describe('trang khách hàng, nhà cung cấp, bên giao', () => {
  test('mỗi con số việc còn dở bằng đúng số dòng của danh sách mở ra', async () => {
    const [k, g, d] = [await doiTac('khach'), await doiTac('giao_hang'), await dotVc()];
    const dangCo = (id: string, n = chu) => n.get(`/api/doi-tac/${id}/dang-co`);
    const co = async (id: string) => {
      const { ma: _, ...kq } = await dangCo(id);
      return kq;
    };
    expect(await co(k)).toEqual({ don_cho: 0, coc_con: 0, dang_giao: 0, dang_sua: 0, voucher_con: 0 });
    await dat({ doi_tac_id: k, coc: 30_000, tra: undefined });
    const xong = await dat({ doi_tac_id: k, coc: 5_000 });
    await chu.post(`/api/chung-tu/${xong}/ket-thuc`, { cho_quy_am: true });
    await ban(1, { khach_id: k, giao: giao(g) });
    const daGiao = await ban(1, { khach_id: k, giao: giao(g) });
    await chu.post(`/api/giao-hang/${daGiao.id}/trang-thai`, { trang_thai: 'da_giao' });
    await chu.post('/api/sua-chua', { doi_tac_id: k, ten_hang: 'Ấm điện', tinh_trang: 'Không nóng', phi: 0 });
    await chu.post('/api/voucher/phat-hanh', { dot_id: d, so_luong: 2, khach_id: k });
    expect(await co(k)).toEqual({ don_cho: 1, coc_con: 30_000, dang_giao: 1, dang_sua: 1, voucher_con: 2 });
    expect(await tong(`/api/chung-tu?loai=DH&doi_tac=${k}&trang_thai=cho,mot_phan`)).toBe(1);
    expect(await tong(`/api/giao-hang?khach=${k}&trang_thai=cho_giao,dang_giao,dang_hoan`)).toBe(1);
    expect(await tong(`/api/sua-chua?khach=${k}&trang_thai=tiep_nhan,dang_sua,xong`)).toBe(1);
    // Bên giao chỉ có đơn đang giao; nhà cung cấp chỉ có đơn đặt chưa về.
    expect(await co(g)).toEqual({ dang_giao: 1 });
    expect(await tong(`/api/giao-hang?doi_tac=${g}&trang_thai=cho_giao,dang_giao,dang_hoan`)).toBe(1);
    const n = await doiTac('ncc');
    await chu.post('/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: n, dong: [{ don_vi_id: tra.dv, so_luong: 1, don_gia: 60_000 }] });
    expect(await co(n)).toEqual({ don_cho: 1 });
    // Thu ngân chỉ đếm đơn của mình; kế toán không làm giao hàng, sửa chữa thì hai số đó không gửi ra.
    expect(await dangCo(k, await m.vao('thungan'))).toMatchObject({ don_cho: 0, coc_con: 0, dang_giao: 1 });
    const kt = await dangCo(k, await m.vao('ketoan'));
    expect(['dang_giao', 'dang_sua'].some((o) => o in kt)).toBe(false);
    expect((await (await m.vao('thukho')).thu('GET', `/api/doi-tac/${k}/dang-co`)).status).toBe(403);
    expect((await (await m.vao('chu', m.b)).thu('GET', `/api/doi-tac/${k}/dang-co`)).status).toBe(404);
    expect((await chu.thu('GET', `/api/doi-tac/${g}/hang-hoa`)).status).toBe(409);
  });

  test('voucher của khách: được tặng, đã mua, tặng kèm hóa đơn, đã dùng; tình trạng đúng như lúc đưa mã ở quầy', async () => {
    const [k, khac, d, dKem] = [await doiTac('khach'), await doiTac('khach'), await dotVc(), await dotVc({ ten: 'Đợt tặng kèm' })];
    const cua = async (id = k, n = chu) => (await n.get(`/api/doi-tac/${id}/voucher`)) as Record<string, any>[];
    const [t1, t2] = (await chu.post('/api/voucher/phat-hanh', { dot_id: d, so_luong: 2, khach_id: k })).dong as { ma: string }[];
    await chu.post('/api/voucher/phat-hanh', { dot_id: d, so_luong: 1, khach_id: k, gia_ban: 7_000 });
    expect((await cua()).map((v) => [v.tinh_trang, v.gia_ban, !!v.phieu_ban]).sort()).toEqual([
      ['con', 0, false],
      ['con', 0, false],
      ['con', 7_000, true],
    ]);
    // Khách khác đưa mã ra dùng thì mã hiện ở cả hai người, và chỉ người dùng mới thấy hóa đơn của mình.
    const h = await ban(1, { khach_id: khac, voucher: t1!.ma, giam_gia: 10_000 });
    const [cuaKhac] = await cua(khac);
    expect([cuaKhac!.ma, cuaKhac!.tinh_trang, cuaKhac!.dung_o]).toEqual([t1!.ma, 'da_dung', [{ id: h.id, ma: h.ma }]]);
    expect((await cua()).find((v) => v.ma === t1!.ma)).toMatchObject({ tinh_trang: 'da_dung', dung_o: [] });
    const [v2] = await m.db.q<{ id: string }>('select id from voucher where ma = $1', [t2!.ma]);
    await chu.post(`/api/voucher/${v2!.id}/huy`, {});
    expect((await cua()).find((v) => v.ma === t2!.ma)!.tinh_trang).toBe('ngung');
    // Mua đủ 200.000 được tặng một mã; trả bớt hàng thì mã đó hết hiệu lực.
    const tang = await km({ hinh_thuc: 'tang_voucher', bac: [{ tien_tu: 200_000, dot_id: dKem }], tien_tu: 0 });
    const hd = await ban(2, { khach_id: k });
    const kem = async () => (await cua()).find((v) => v.dot === 'Đợt tặng kèm')!;
    expect(await kem()).toMatchObject({ tinh_trang: 'con', tang_kem: { id: hd.id, ma: hd.ma } });
    const goc = (await chu.get(`/api/chung-tu/${hd.id}`)).dong[0].id;
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong: [{ dong_goc_id: goc, so_luong: 1 }] });
    expect((await kem()).tinh_trang).toBe('tra_hang');
    const maKem = (await kem()).ma;
    expect((await chu.thu('GET', `/api/voucher/tra?ma=${maKem}`)).status).toBe(409);
    await m.db.q('update khuyen_mai set hoat_dong = false where id = $1', [tang]);
    // Mã dùng được như tiền: thu ngân chỉ thấy ba chữ cuối.
    const tn = await cua(k, await m.vao('thungan'));
    expect(tn.map((v) => v.ma).every((ma) => /^\*\*\*.{3}$/.test(ma))).toBe(true);
    expect(await cua(await doiTac('ncc'))).toEqual([]);
    // Danh sách voucher chỉ sang khách, hóa đơn được tặng kèm và phiếu thu tiền bán.
    const ds = (await chu.get('/api/voucher?trang_thai=tat_ca&moi_trang=200')).dong as Record<string, any>[];
    const maKhach = (await m.db.q<{ ma: string }>('select ma from doi_tac where id = $1', [k]))[0]!.ma;
    expect(ds.find((v) => v.ma === t1!.ma)).toMatchObject({ nguoi_mua_ma: maKhach, chung_tu_id: h.id, phieu_ban: null });
    expect(ds.find((v) => v.ma === maKem)).toMatchObject({ tang_cho_id: hd.id, tang_kem: hd.ma });
    expect(ds.find((v) => v.gia_ban === 7_000)!.phieu_ban.ma).toMatch(/^PT/);
    // Đứng ở một mã, ở cả đợt đều ra đúng hóa đơn đã dùng.
    const idT1 = ds.find((v) => v.ma === t1!.ma)!.id;
    expect((await chu.get(`/api/chung-tu?loai=HD&voucher=${idT1}`)).dong.map((c: { id: string }) => c.id)).toEqual([h.id]);
    expect((await chu.get(`/api/chung-tu?loai=HD&dot_voucher=${d}`)).dong.map((c: { id: string }) => c.id)).toEqual([h.id]);
  });

  test('hóa đơn cũ chỉ ghi voucher ở ngay hóa đơn vẫn hiện ở mã voucher và ở trang khách', async () => {
    const k = await doiTac('khach');
    const [v] = await m.db.q<{ id: string }>(`insert into voucher (ma, giam, don_tu, den_ngay, so_lan) values ('CU2025', 10000, 0, $1, 0) returning id`, [sau(30)]); // biome-ignore format: gọn
    const [h] = await m.db.q<{ id: string }>(
      `insert into chung_tu (loai, ma, khoa_lap, chi_nhanh_id, doi_tac_id, trang_thai, voucher_id, nguoi_tao_id) select 'HD', 'HDCU0001', gen_random_uuid(), $1, $2, 'hoan_thanh', $3, id from nguoi_dung where ten_dang_nhap = 'chu' returning id`,
      [m.a, k, v!.id],
    );
    expect((await chu.get(`/api/chung-tu?loai=HD&voucher=${v!.id}`)).dong.map((c: { id: string }) => c.id)).toEqual([h!.id]);
    expect(await chu.get(`/api/doi-tac/${k}/voucher`)).toMatchObject([{ ma: 'CU2025', dung_o: [{ id: h!.id, ma: 'HDCU0001' }] }]);
    expect((await chu.get(`/api/chung-tu/${h!.id}`)).voucher).toMatchObject({ ma: 'CU2025' });
  });

  test('sổ nợ: dòng thu hộ, phí giao mở được hóa đơn dù chỉ ghi mã', async () => {
    const [k, g] = [await doiTac('khach'), await doiTac('giao_hang')];
    const h = await ban(1, { khach_id: k, giao: giao(g, { phi: 15_000, thu_ho: true }) });
    await chu.post(`/api/giao-hang/${h.id}/trang-thai`, { trang_thai: 'da_giao' });
    for (const id of [k, g]) {
      const dong = (await chu.get(`/api/doi-tac/${id}/so-no`)).dong as { loai: string; ma: string; mo_phieu_id: string | null }[];
      expect(dong.length).toBeGreaterThan(0);
      expect(dong.map((d) => d.mo_phieu_id)).toEqual(dong.map(() => h.id));
    }
    expect((await chu.get(`/api/doi-tac/${g}/so-no`)).dong.map((d: { loai: string }) => d.loai).sort()).toEqual(['phi_giao', 'thu_ho']);
    await chu.post(`/api/doi-tac/${k}/dieu-chinh`, { no_cu: 0, no_moi: 5_000, ghi_chu: 'Nợ cũ' });
    expect((await chu.get(`/api/doi-tac/${k}/so-no`)).dong[0]).toMatchObject({ loai: 'dieu_chinh', mo_phieu_id: null });
    // Sổ nợ là của chung nên thu ngân thấy cả mã hóa đơn người khác lập. Bấm vào thì phải biết vì sao không xem được.
    const tn = await m.vao('thungan');
    expect((await tn.get(`/api/doi-tac/${k}/so-no`)).dong.some((d: { mo_phieu_id: string | null }) => d.mo_phieu_id === h.id)).toBe(true);
    const cau = 'Phiếu này do người khác lập. Tài khoản của bạn chỉ xem và sửa được phiếu của mình';
    expect(await loi('GET', `/api/chung-tu/${h.id}`, undefined, tn)).toEqual([403, cau]);
    expect(await loi('POST', `/api/chung-tu/${h.id}/huy`, HUY, tn)).toEqual([403, cau]);
  });

  test('đơn giao cho biết mã khách, bên giao, người giao; tài khoản cho biết hồ sơ nhân viên', async () => {
    const [k, g] = [await doiTac('khach'), await doiTac('giao_hang')];
    const nv = (await chu.post('/api/nhan-vien', { ten: 'Anh Giao', chi_nhanh_id: m.a })).id as string;
    const h = await ban(1, { khach_id: k, giao: giao(g, { nguoi_giao_id: nv }) });
    const ma = Object.fromEntries(
      (await m.db.q<{ id: string; ma: string }>('select id, ma from doi_tac union all select id, ma from nhan_vien')).map((d) => [d.id, d.ma]),
    );
    const [d] = (await chu.get(`/api/giao-hang?khach=${k}`)).dong;
    expect([d.khach_ma, d.doi_tac_ma, d.nguoi_giao_ma, d.nguoi_giao]).toEqual([ma[k], ma[g], ma[nv], 'Anh Giao']);
    const ct = await chu.get(`/api/chung-tu/${h.id}`);
    expect([ct.giao.doi_tac_ma, ct.giao.nguoi_giao_ma]).toEqual([ma[g], ma[nv]]);
    const nd = (await chu.get('/api/nguoi-dung')) as { ten_dang_nhap: string; ho_so: object | null }[];
    expect(nd.find((n) => n.ten_dang_nhap === 'thungan')!.ho_so).toMatchObject({ ma: 'thungan', ten: 'thungan' });
  });
});

describe('khuyến mại nối với hóa đơn và hàng hóa', () => {
  test('chương trình đã giảm cho mấy hóa đơn, bao nhiêu tiền: bằng danh sách hóa đơn mở ra, không tính hóa đơn hủy và chi nhánh khác', async () => {
    const id = await km({ kieu: 'phan_tram', muc: 10, tien_tu: 100_000 });
    const goi = async () => {
      const k = (await chu.get('/api/khuyen-mai?moi_trang=200')).dong.find((d: { id: string }) => d.id === id);
      return [k.so_hoa_don, k.da_giam, await tong(`/api/chung-tu?loai=HD&trang_thai=hoan_thanh&khuyen_mai=${id}`)];
    };
    expect(await goi()).toEqual([0, 0, 0]);
    const h1 = await ban(1, { giam_gia: 10_000, thanh_toan: tm(90_000) });
    const h2 = await ban(2, { giam_gia: 20_000, thanh_toan: tm(180_000) });
    expect(await goi()).toEqual([2, 30_000, 2]);
    expect((await chu.get(`/api/chung-tu/${h1.id}`)).noi.khuyen_mai_ds.map((k: { id: string }) => k.id)).toEqual([id]);
    await chu.post(`/api/chung-tu/${h2.id}/huy`, { ...HUY, cho_quy_am: true });
    expect(await goi()).toEqual([1, 10_000, 1]);
    const chuB = await m.vao('chu', m.b);
    const b = (await chuB.get('/api/khuyen-mai?moi_trang=200')).dong.find((d: { id: string }) => d.id === id);
    expect([b.so_hoa_don, b.da_giam]).toEqual([0, 0]);
    await m.db.q('update khuyen_mai set hoat_dong = false where id = $1', [id]);
  });

  test('một mặt hàng cho biết mình nằm trong combo, khuyến mại, đợt voucher, bảng hoa hồng nào và vì sao', async () => {
    const cha = (await chu.post('/api/nhom-hang', { ten: 'Đồ uống' })).id as string;
    const con = (await chu.post('/api/nhom-hang', { ten: 'Nước đóng chai', cha_id: cha })).id as string;
    const h = await taoHang(chu, 'Nước suối', { gia_ban: 5_000, nhom_id: con, don_vi_phu: [{ ten: 'Lốc', quy_doi: 6, gia_ban: 28_000 }] });
    const bo = await taoHang(chu, 'Bộ dã ngoại', { loai: 'combo', gia_ban: 50_000, thanh_phan: [{ hang_hoa_id: h.id, so_luong: 3 }] });
    const [k1, k2, k3, k4] = [
      await km({ pham_vi: 'hang', hang_hoa_id: h.id }),
      await km({ pham_vi: 'nhom', nhom_id: cha }),
      await km({ hinh_thuc: 'tang_hang', bac: [{ tien_tu: 9e10, qua: [h.phu[0]!.id], so_luong: 1 }] }),
      await km({ pham_vi: 'hang', hang_hoa_id: h.id, hoat_dong: false }),
    ];
    await km({ pham_vi: 'hang', hang_hoa_id: tra.id });
    const [d1, d2] = [await dotVc({ hang_ids: [h.id] }), await dotVc({ nhom_ids: [cha] })];
    await chu.post('/api/hoa-hong', {
      ten: 'Bán nước',
      muc_chung: 0,
      dong: [
        { nhom_id: con, kieu: 'phan_tram', muc: 2 },
        { hang_hoa_id: h.id, kieu: 'tien', muc: 100 },
      ],
    });
    await chu.post('/api/hoa-hong', { ten: 'Cả nhóm', muc_chung: 0, dong: [{ nhom_id: cha, kieu: 'phan_tram', muc: 1 }] });
    const d = await chu.get(`/api/hang-hoa/${h.id}/dung-o`);
    expect(d.thanh_phan.map((t: Record<string, unknown>) => [t.id, t.ten, Number(t.so_luong)])).toEqual([[bo.id, 'Bộ dã ngoại', 3]]);
    const cach = (ds: { id: string; cach: string; con_chay: boolean }[]) => Object.fromEntries(ds.map((x) => [x.id, [x.cach, x.con_chay]]));
    expect(cach(d.khuyen_mai)).toEqual({ [k1]: ['hang', true], [k2]: ['nhom', true], [k3]: ['qua', true], [k4]: ['hang', false] });
    expect(cach(d.dot_voucher)).toEqual({ [d1]: ['hang', true], [d2]: ['nhom', true] });
    expect(d.hoa_hong.map((x: Record<string, unknown>) => [x.ten, x.cach])).toEqual([
      ['Bán nước', 'hang'],
      ['Cả nhóm', 'nhom'],
    ]);
    // Người không làm khuyến mại, không xem lương thì chỉ thấy combo.
    const tn = await (await m.vao('thungan')).get(`/api/hang-hoa/${h.id}/dung-o`);
    expect([tn.thanh_phan.length, 'khuyen_mai' in tn, 'dot_voucher' in tn, 'hoa_hong' in tn]).toEqual([1, false, false, false]);
    expect((await chu.thu('GET', `/api/hang-hoa/${khoa()}/dung-o`)).status).toBe(404);
  });

  test('gõ đủ mã thì hàng đó đứng đầu danh sách, để bấm từ nơi khác sang luôn trúng', async () => {
    await taoHang(chu, 'Kẹo dừa', { ma: 'KEO1' });
    for (let i = 0; i < 3; i++) await taoHang(chu, `Kẹo dừa hộp ${i}`, { ma: `KEO1${i}` });
    const ds = (await chu.get('/api/hang-hoa?q=keo1')).dong.map((h: { ma: string }) => h.ma);
    expect([ds[0], ds.length]).toEqual(['KEO1', 4]);
  });
});

describe('soát trước khi xóa', () => {
  const NGUNG = 'nên không xóa được. Hãy bỏ khỏi đó trước, hoặc chọn Ngừng bán';

  test('hàng đang ở khuyến mại, quà tặng, đợt voucher, bảng hoa hồng còn hiệu lực thì chưa xóa được; hết hiệu lực thì xóa được', async () => {
    const h = await taoHang(chu, 'Hàng thử xóa', { gia_ban: 1000 });
    const [k, q, d] = [
      await km({ ten: 'KM theo hàng', pham_vi: 'hang', hang_hoa_id: h.id }),
      await km({ ten: 'KM tặng hàng', hinh_thuc: 'tang_hang', bac: [{ tien_tu: 9e10, qua: [h.dv], so_luong: 1 }] }),
      await dotVc({ ten: 'VC theo hàng', hang_ids: [h.id] }),
    ];
    const hh = (await chu.post('/api/hoa-hong', { ten: 'HH thử', muc_chung: 0, dong: [{ hang_hoa_id: h.id, kieu: 'tien', muc: 100 }] })).id;
    const [ma, cau] = await loi('DELETE', `/api/hang-hoa/${h.id}`);
    // Thứ tự kể tên theo cách xếp chữ của từng máy chủ dữ liệu, nên chỉ kiểm là kể ba nơi rồi đếm phần còn lại.
    const noi = ['bảng hoa hồng HH thử', 'đợt voucher VC theo hàng', 'khuyến mại KM tặng hàng', 'khuyến mại KM theo hàng'];
    const ke = noi.filter((n) => cau.includes(n)).sort((x, y) => cau.indexOf(x) - cau.indexOf(y));
    expect([ma, ke.length, cau]).toEqual([409, 3, `Hàng đang dùng ở ${ke.join(', ')} và 1 nơi khác ${NGUNG}`]);
    await chu.put(`/api/hoa-hong/${hh}`, { ten: 'HH thử', muc_chung: 0, dong: [] });
    await m.db.q(`update khuyen_mai set den_ngay = current_date - 2, tu_ngay = current_date - 9 where id = any($1::uuid[])`, [[k, q]]);
    expect(await loi('DELETE', `/api/hang-hoa/${h.id}`)).toEqual([409, `Hàng đang dùng ở đợt voucher VC theo hàng ${NGUNG}`]);
    await m.db.q('update dot_voucher set hoat_dong = false where id = $1', [d]);
    expect((await loi('DELETE', `/api/hang-hoa/${h.id}`))[0]).toBe(200);
  });

  test('nhóm hàng, nhóm khách đang được chọn ở nơi khác thì chưa xóa được; đổi tên thì nơi khác đổi theo', async () => {
    const n = (await chu.post('/api/nhom-hang', { ten: 'Nhóm thử xóa' })).id as string;
    const k = await km({ ten: 'KM nhóm hàng', pham_vi: 'nhom', nhom_id: n });
    expect(await loi('DELETE', `/api/nhom-hang/${n}`)).toEqual([
      409,
      'Nhóm đang dùng ở khuyến mại KM nhóm hàng nên chưa xóa được. Hãy bỏ khỏi đó trước',
    ]);
    await m.db.q('update khuyen_mai set hoat_dong = false where id = $1', [k]);
    expect((await loi('DELETE', `/api/nhom-hang/${n}`))[0]).toBe(200);
    const nk = (await chu.post('/api/nhom-khach', { ten: 'Khách sỉ' })).id as string;
    const [kk, dd] = [await km({ ten: 'KM khách sỉ', nhom_khach: ['Khách sỉ'] }), await dotVc({ ten: 'VC khách sỉ', nhom_khach: ['Khách sỉ'] })];
    const dk = (await chu.post('/api/nhom-dieu-kien', { ten: 'Sỉ nợ nhiều', dieu_kien: { nhom: 'Khách sỉ', no_tu: 1 }, ghi_chu: '' })).id;
    await chu.put(`/api/nhom-khach/${nk}`, { ten: 'Khách buôn' });
    // Trang Nhóm khách kể ưu đãi riêng của nhóm; chương trình chỉ chạy ở chi nhánh khác thì ở đây không kể.
    const noiKhac = await km({ ten: 'KM ở chi nhánh Hai', nhom_khach: ['Khách buôn'], chi_nhanh_id: m.b });
    const uuDai = async (n = chu) => (await n.get('/api/nhom-khach')).find((x: { id: string }) => x.id === nk).uu_dai.map((u: { loai: string; ten: string }) => `${u.loai} ${u.ten}`); // biome-ignore format: gọn
    expect(await uuDai()).toEqual(['km KM khách sỉ', 'dot VC khách sỉ']);
    expect(await uuDai(await m.vao('thungan'))).toEqual([]);
    await m.db.q('update khuyen_mai set hoat_dong = false where id = $1', [noiKhac]);
    const [ma, cau] = await loi('DELETE', `/api/nhom-khach/${nk}`);
    expect([ma, cau.startsWith('Nhóm Khách buôn đang dùng ở ')]).toEqual([409, true]);
    for (const o of ['đợt voucher VC khách sỉ', 'khuyến mại KM khách sỉ', 'nhóm theo điều kiện Sỉ nợ nhiều']) expect(cau).toContain(o);
    await m.db.q('update khuyen_mai set hoat_dong = false where id = $1', [kk]);
    await m.db.q('update dot_voucher set hoat_dong = false where id = $1', [dd]);
    expect((await loi('DELETE', `/api/nhom-khach/${nk}`))[0]).toBe(409);
    await chu.thu('DELETE', `/api/nhom-dieu-kien/${dk}`);
    expect((await loi('DELETE', `/api/nhom-khach/${nk}`))[0]).toBe(200);
    // Không lưu được điều kiện trỏ vào nhóm, người đã xóa.
    const luu = (dieu_kien: object) => loi('POST', '/api/nhom-dieu-kien', { ten: `Lạ ${++dem}`, dieu_kien, ghi_chu: '' });
    expect(await luu({ nhom: 'Khách buôn' })).toEqual([400, 'Nhóm khách đã chọn không còn. Hãy chọn nhóm khác']);
    expect(await luu({ phu_trach: khoa() })).toEqual([400, 'Người phụ trách hoặc người tạo đã chọn không còn. Hãy chọn người khác']);
  });

  test('khách, bên giao, nhân viên đang có việc dở thì báo đúng việc đó', async () => {
    const XOA = 'nên không xóa được. Muốn ẩn đi thì bấm Sửa rồi bỏ chọn ô Đang giao dịch';
    const k = await doiTac('khach');
    const s = await chu.post('/api/sua-chua', { doi_tac_id: k, ten_hang: 'Quạt', tinh_trang: 'Kêu', phi: 0 });
    await chu.post('/api/voucher/phat-hanh', { dot_id: await dotVc(), so_luong: 2, khach_id: k });
    const maSua = (await chu.get(`/api/sua-chua/${s.id}`)).ma;
    expect(await loi('DELETE', `/api/doi-tac/${k}`)).toEqual([409, `Đang có phiếu sửa chữa ${maSua}, 2 voucher ${XOA}`]);
    const [g, g2] = [await doiTac('giao_hang'), await doiTac('giao_hang')];
    await ban(1, { thanh_toan: tm(100_000), giao: giao(g) });
    expect(await loi('DELETE', `/api/doi-tac/${g}`)).toEqual([409, `Đang có 1 đơn giao hàng ${XOA}`]);
    const nv = (await chu.post('/api/nhan-vien', { ten: 'Anh Chở', chi_nhanh_id: m.a })).id as string;
    const nv2 = (await chu.post('/api/nhan-vien', { ten: 'Anh Đưa', chi_nhanh_id: m.a })).id as string;
    const khach = await doiTac('khach');
    const d = await dat({ doi_tac_id: khach, giao_dat: { doi_tac_id: g2, nguoi_giao_id: nv, nguoi_nhan: 'A', dia_chi: 'B' } });
    const maDon = (await chu.get(`/api/chung-tu/${d}`)).ma;
    expect(await loi('DELETE', `/api/doi-tac/${g2}`)).toEqual([409, `Đang có đơn đặt hẹn giao ${maDon} ${XOA}`]);
    expect(await loi('DELETE', `/api/nhan-vien/${nv}`)).toEqual([
      409,
      `Người này đang được ghi ở đơn đặt hẹn giao ${maDon} nên không xóa được. Hãy đổi người giao trên đơn, hoặc bấm Sửa rồi chuyển sang Đã nghỉ`,
    ]);
    await ban(1, { thanh_toan: tm(100_000), giao: giao(null, { nguoi_giao_id: nv2 }) });
    expect(await loi('DELETE', `/api/nhan-vien/${nv2}`)).toEqual([
      409,
      'Người này đã đi giao 1 đơn nên không xóa được. Hãy bấm Sửa rồi chuyển sang Đã nghỉ',
    ]);
    // Đơn đã hủy thì không giữ ai lại nữa.
    await chu.post(`/api/chung-tu/${d}/huy`, HUY);
    expect((await loi('DELETE', `/api/doi-tac/${g2}`))[0]).toBe(200);
    expect((await loi('DELETE', `/api/nhan-vien/${nv}`))[0]).toBe(200);
  });

  test('tài khoản chưa dùng lần nào nhưng đã được giao khách, giao việc thì phải đổi người trước', async () => {
    await chu.post('/api/nguoi-dung', {
      ten_dang_nhap: 'nguoimoi',
      ten: 'Người mới',
      vai_tro: 'thu_ngan',
      chi_nhanh: [m.a],
      mat_khau: 'matkhau-thu-1',
    });
    const [{ id }] = (await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'nguoimoi'`)) as [{ id: string }];
    const k = await doiTac('khach', { phu_trach_id: id });
    const s = await chu.post('/api/sua-chua', { doi_tac_id: k, ten_hang: 'Loa', tinh_trang: 'Rè', phi: 0, ky_thuat_id: id });
    const maSua = (await chu.get(`/api/sua-chua/${s.id}`)).ma;
    const kmNguoi = await km({ ten: 'KM theo người bán', nguoi_ban_ids: [id] });
    const dk = (await chu.post('/api/nhom-dieu-kien', { ten: 'Khách của người mới', dieu_kien: { phu_trach: id }, ghi_chu: '' })).id;
    const xoa = () => loi('DELETE', `/api/nguoi-dung/${id}`);
    expect(await xoa()).toEqual([409, `Đang có 1 khách do người này phụ trách, phiếu sửa chữa ${maSua}, khuyến mại KM theo người bán và 1 nơi khác nên không xóa được. Hãy đổi sang người khác trước, hoặc bỏ dấu Được đăng nhập`]); // biome-ignore format: gọn
    await chu.post('/api/doi-tac/phu-trach', { khach: [k], phu_trach_id: null });
    await chu.put(`/api/sua-chua/${s.id}`, { doi_tac_id: k, ten_hang: 'Loa', tinh_trang: 'Rè', phi: 0, ky_thuat_id: null });
    await m.db.q('update khuyen_mai set hoat_dong = false where id = $1', [kmNguoi]);
    expect(await xoa()).toEqual([409, 'Đang có nhóm theo điều kiện Khách của người mới nên không xóa được. Hãy đổi sang người khác trước, hoặc bỏ dấu Được đăng nhập']); // biome-ignore format: gọn
    await chu.thu('DELETE', `/api/nhom-dieu-kien/${dk}`);
    expect((await xoa())[0]).toBe(200);
  });

  test('xóa chi nhánh: thứ chỉ dùng ở đó phải chọn nơi khác trước, thứ dùng ở nhiều nơi thì bỏ chi nhánh đó ra', async () => {
    const cn = (await chu.post('/api/chi-nhanh', { ten: 'Mở nhầm' })).id as string;
    const [rieng, chung] = [
      await taoHang(chu, 'Chỉ bán ở đó', { chi_nhanh_ids: [cn] }),
      await taoHang(chu, 'Bán hai nơi', { chi_nhanh_ids: [m.a, cn] }),
    ];
    const tk = (await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'Ngân hàng hai nơi', chi_nhanh_ids: [cn, m.a] })).id as string;
    const kk = await km({ ten: 'KM ở đó', chi_nhanh_id: cn });
    const het = { ten: 'Đợt cũ ở đó', giam: 10_000, tu_ngay: sau(-9), den_ngay: sau(-1), chi_nhanh_ids: [cn] };
    const dot = await dotVc(het);
    const nguoi = { ten_dang_nhap: 'nguoiodo', ten: 'Người ở đó', vai_tro: 'thu_ngan', chi_nhanh: [cn], mat_khau: 'matkhau-thu-1' };
    await chu.post('/api/nguoi-dung', nguoi);
    const xoa = () => loi('DELETE', `/api/chi-nhanh/${cn}`);
    const CAU = 'nên chưa xóa được. Hãy chọn chi nhánh khác cho các mục đó trước';
    expect(await xoa()).toEqual([409, `Chỉ chi nhánh này có hàng Chỉ bán ở đó, khuyến mại KM ở đó, người dùng Người ở đó ${CAU}`]);
    // Báo rồi thì chưa có gì bị xóa.
    const [con] = await m.db.q('select (select count(*)::int from khuyen_mai where id = $1) as km, (select count(*)::int from chi_nhanh where id = $2) as cn', [kk, cn]); // biome-ignore format: gọn
    expect(con).toEqual({ km: 1, cn: 1 });
    await chu.put(`/api/hang-hoa/${rieng.id}`, { ten: 'Chỉ bán ở đó', ma: rieng.ma, don_vi: 'cái', gia_ban: 0, chi_nhanh_ids: null });
    await m.db.q('update khuyen_mai set hoat_dong = false where id = $1', [kk]);
    expect(await xoa()).toEqual([409, `Chỉ chi nhánh này có người dùng Người ở đó ${CAU}`]);
    const [nd] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'nguoiodo'`);
    await chu.thu('DELETE', `/api/nguoi-dung/${nd!.id}`);
    expect((await xoa())[0]).toBe(200);
    const [r] = await m.db.q(
      'select (select chi_nhanh_ids from hang_hoa where id = $1) as hang, (select chi_nhanh_ids from tai_khoan_quy where id = $2) as tk',
      [chung.id, tk],
    );
    expect(r).toEqual({ hang: [m.a], tk: [m.a] });
    // Đợt voucher đã hết hạn thì không cản. Nơi duy nhất dùng nó mất rồi, danh sách rỗng chứ không thành mọi chi nhánh, và muốn gia hạn thì phải chọn lại nơi dùng.
    const noi = async () => (await chu.get('/api/voucher/dot?q=Đợt cũ ở đó')).dong.map((d: { chi_nhanh_ids: string[] | null }) => d.chi_nhanh_ids);
    expect(await noi()).toEqual([[]]);
    const giaHan = (chi_nhanh_ids: string[] | null) => loi('PUT', `/api/voucher/dot/${dot}`, { ...het, den_ngay: sau(9), chi_nhanh_ids });
    expect(await giaHan([])).toEqual([400, 'Chọn ít nhất một chi nhánh']);
    expect((await giaHan([m.a]))[0]).toBe(200);
    expect(await noi()).toEqual([[m.a]]);
    // Chi nhánh đã có chứng từ thì báo ngay điều đó, dù ở đó cũng có người dùng chỉ làm một nơi.
    const [ma, cau] = await loi('DELETE', `/api/chi-nhanh/${m.a}`, undefined, await m.vao('chu', m.b));
    expect([ma, cau.includes('dữ liệu liên quan')]).toEqual([409, true]);
  });

  test('bỏ đơn vị đang là quà của khuyến mại thì báo; xóa tài khoản ngân hàng thì cài đặt tiền chuyển khoản bỏ theo', async () => {
    const h = await taoHang(chu, 'Sữa hộp', { gia_ban: 8_000, don_vi_phu: [{ ten: 'Vỉ', quy_doi: 4, gia_ban: 30_000 }] });
    const k = await km({ ten: 'Tặng vỉ sữa', hinh_thuc: 'tang_hang', bac: [{ tien_tu: 9e10, qua: [h.phu[0]!.id], so_luong: 1 }] });
    const bo = () => loi('PUT', `/api/hang-hoa/${h.id}`, { ten: 'Sữa hộp', ma: h.ma, don_vi: 'cái', gia_ban: 8_000, don_vi_phu: [] });
    expect(await bo()).toEqual([
      409,
      'Đơn vị Vỉ đang là món được tặng, được giảm ở khuyến mại Tặng vỉ sữa nên chưa bỏ được. Hãy sửa chương trình đó trước',
    ]);
    await m.db.q('update khuyen_mai set hoat_dong = false where id = $1', [k]);
    expect((await bo())[0]).toBe(200);
    const tk = (await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'Ngân hàng sẽ xóa' })).id as string;
    await chu.put('/api/tien-ve/cau-hinh', { kenh: 'tay', nguoi_gui: ['Ngân hàng'], khong_theo_doi: [tk], cho_phut: 30 });
    expect((await loi('DELETE', `/api/tai-khoan-quy/${tk}`))[0]).toBe(200);
    expect((await chu.get('/api/tien-ve/cau-hinh')).khong_theo_doi).toEqual([]);
  });
});

test('dấu sao trên phiếu tạm còn nguyên khi lưu tạm lại và khi hoàn thành, của mọi người đã đánh', async () => {
  const quanly = await m.vao('quanly');
  const lap = async (o: object) => (await chu.post('/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: false, cho_quy_am: true, da_tra: 60_000, dong: [{ don_vi_id: tra.dv, so_luong: 1, don_gia: 60_000 }], ...o })).id as string; // biome-ignore format: gọn
  let id = await lap({});
  for (const n of [chu, quanly]) await n.put('/api/dau-sao', { loai: 'phieu', id, co: true });
  const sao = async (n: Nguoi) => (await n.get('/api/chung-tu?loai=PN&sao=1')).dong.map((d: { id: string }) => d.id);
  id = await lap({ id });
  expect([await sao(chu), await sao(quanly)]).toEqual([[id], [id]]);
  id = await lap({ id, hoan_thanh: true });
  expect([await sao(chu), await sao(quanly)]).toEqual([[id], [id]]);
});
