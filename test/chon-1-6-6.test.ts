// Bốn luật chủ cửa hàng chọn cho bản 1.6.6: sửa hóa đơn tính lại khuyến mại, thu hộ không tính vào hạn mức nợ,
// nhập hàng quá quỹ thì hỏi lại, phiếu lương ghi cách tính làm thêm.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { quaHanMuc } from '../web/src/trang/gio-hang.ts';
import { dung, homNay, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm } from './giup.ts';

let m: May;
let chu: Nguoi;
let thuNgan: Nguoi;
type Hang = Awaited<ReturnType<typeof taoHang>>;
const khach = async (o: object = {}) => (await chu.post('/api/doi-tac', { loai: 'khach', ten: `Khách ${khoa().slice(0, 6)}`, ...o })).id as string;
const no = async (id: string) => (await m.db.q<{ no: number }>('select no from doi_tac where id = $1', [id]))[0]!.no;
const xem = (id: string) => chu.get(`/api/chung-tu/${id}`);
const dong = (h: Hang, so_luong: number, giam_gia = 0, don_gia = 100_000) => ({ don_vi_id: h.dv, so_luong, don_gia, giam_gia });
const hang = (ten: string) => taoHang(chu, `${ten} ${khoa().slice(0, 6)}`, { gia_ban: 100_000, ton_dau: 1000, gia_von_dau: 60_000 });

beforeAll(async () => {
  m = await dung();
  // Thu ngân được sửa hóa đơn, cho nợ nhưng không được giảm giá.
  await m.db.q(`update nguoi_dung set quyen_them = '{chung_tu.huy,ban.no}' where ten_dang_nhap = 'thungan'`);
  [chu, thuNgan] = [await m.vao('chu'), await m.vao('thungan')];
});
afterAll(async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
  await m.don();
});

describe('sửa hóa đơn thì tính lại khuyến mại theo số lượng mới', () => {
  const taoKm = async (o: object) =>
    (await chu.post('/api/khuyen-mai', { ten: 'Giảm thử', pham_vi: 'hoa_don', tu_ngay: homNay(), den_ngay: homNay(), ...o })).id as string;
  const ngung = (id: string) => m.db.q('update khuyen_mai set hoat_dong = false where id = $1', [id]);
  const ban = (d: object[], tong: number, o: object = {}, n = chu) =>
    n.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: d, thanh_toan: tm(tong), ...o });
  const tuTinh = async (sua: string) => (await thuNgan.get(`/api/khuyen-mai/cua-khach?sua=${sua}`)).tu_tinh;
  const daAp = (id: string) => m.db.q('select khuyen_mai_id as id, giam from chung_tu_khuyen_mai where chung_tu_id = $1', [id]);

  it('giảm % theo hàng: chương trình đã hết vẫn tính cho hóa đơn cũ, thu ngân sửa được, giảm quá mức thì chặn', async () => {
    const h = await hang('KM hàng');
    const km = await taoKm({ pham_vi: 'hang', hang_hoa_id: h.id, muc: 10 });
    const a = await ban([dong(h, 2, 20_000)], 180_000, {}, thuNgan);
    expect(await tuTinh(a.body.id)).toEqual({ dong: [true], hoa_don: 0 });
    await ngung(km);
    expect(await tuTinh(a.body.id)).toEqual({ dong: [true], hoa_don: 0 });
    // Hóa đơn mới thì không còn được giảm.
    expect((await ban([dong(h, 5, 50_000)], 450_000, {}, thuNgan)).status).toBe(403);
    const sua = { thay_cho_id: a.body.id };
    expect((await ban([dong(h, 5, 50_001)], 449_999, sua, thuNgan)).status).toBe(403);
    const b = await ban([dong(h, 5, 50_000)], 450_000, sua, thuNgan);
    expect([b.status, (await xem(b.body.id)).tong, (await xem(b.body.id)).khuyen_mai]).toEqual([200, 450_000, 'Giảm thử']);
    expect(await daAp(b.body.id)).toEqual([{ id: km, giam: 50_000 }]);
    // Đổi sang khách khác là một lần mua khác: chương trình đã hết không đi theo.
    expect((await ban([dong(h, 5, 50_000)], 450_000, { thay_cho_id: b.body.id, khach_id: await khach() }, thuNgan)).status).toBe(403);
  });

  it('giảm % cả hóa đơn và nhóm khách tính lại; mức người bán tự gõ thì giữ nguyên', async () => {
    await chu.post('/api/nhom-khach', { ten: 'Nhóm sửa', giam: 5 });
    const h = await hang('KM hóa đơn');
    const k = await khach({ nhom: 'Nhóm sửa' });
    const km = await taoKm({ muc: 10, tien_tu: 200_000 });
    // 300.000: chương trình 30.000, nhóm 15.000.
    const a = await ban([dong(h, 3)], 255_000, { khach_id: k, giam_gia: 45_000 }, thuNgan);
    expect(await tuTinh(a.body.id)).toEqual({ dong: [true], hoa_don: 45_000 });
    await ngung(km);
    const b = await ban([dong(h, 4)], 340_000, { khach_id: k, giam_gia: 60_000, thay_cho_id: a.body.id }, thuNgan);
    expect([b.status, (await xem(b.body.id)).tong]).toEqual([200, 340_000]);
    // Gõ tay 7.000 ở dòng, 50.000 ở hóa đơn: không khớp chương trình nào.
    const c = await ban([dong(h, 3, 7_000), dong(h, 1)], 343_000, { khach_id: k, giam_gia: 50_000 });
    expect(await tuTinh(c.body.id)).toEqual({ dong: [false, true], hoa_don: 19_650 });
  });

  it('chương trình đổi mức sau ngày bán: mở hóa đơn cũ ra không tự đổi số tiền', async () => {
    const h = await hang('KM đổi mức');
    const km = await taoKm({ pham_vi: 'hang', hang_hoa_id: h.id, muc: 10 });
    const a = await ban([dong(h, 2, 20_000)], 180_000);
    await m.db.q('update khuyen_mai set muc = 20 where id = $1', [km]);
    expect((await tuTinh(a.body.id)).dong).toEqual([false]);
    await ngung(km);
    // Hóa đơn chưa hề được giảm thì chương trình chạy sau đó không tự áp vào.
    const b = await ban([dong(h, 2)], 200_000);
    const sau = await taoKm({ pham_vi: 'hang', hang_hoa_id: h.id, muc: 10 });
    expect((await tuTinh(b.body.id)).dong).toEqual([false]);
    await ngung(sau);
  });

  it('mua kèm giảm giá: dòng giảm tay không giữ suất của dòng khác', async () => {
    const [h, kem] = [await hang('Mua'), await hang('Kèm')];
    const km = await taoKm({ pham_vi: 'hang', hang_hoa_id: h.id, hinh_thuc: 'giam_hang', bac: [{ sl_tu: 2, qua: [kem.dv], so_luong: 1, kieu: 'phan_tram', muc: 50 }] }); // biome-ignore format: gọn
    const a = await ban([dong(h, 2), dong(kem, 1, 50_000), dong(kem, 1)], 350_000);
    expect((await tuTinh(a.body.id)).dong).toEqual([true, true, true]);
    const b = await ban([dong(h, 2), dong(kem, 1, 10_000), dong(kem, 1, 50_000)], 340_000);
    expect((await tuTinh(b.body.id)).dong).toEqual([true, false, true]);
    await ngung(km);
  });
});

describe('tiền nhờ thu hộ không tính vào hạn mức nợ', () => {
  let h: Hang;
  let ben: string;
  beforeAll(async () => {
    h = await hang('Giao');
    ben = (await chu.post('/api/doi-tac', { loai: 'giao_hang', ten: 'Bên giao hạn mức' })).id;
  });
  const giao = (o: object = {}) => ({ doi_tac_id: ben, nguoi_nhan: 'A', sdt: '', dia_chi: 'B', phi: 0, thu_ho: true, ...o });
  const ban = (k: string, sl: number, o: object = {}) =>
    chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), khach_id: k, dong: [dong(h, sl)], thanh_toan: [], ...o });
  const doi = (id: string, trang_thai: string) => chu.post(`/api/giao-hang/${id}/trang-thai`, { trang_thai });

  it('gần hết hạn mức vẫn đặt giao thu hộ được, đơn đang giao không chiếm hạn mức của lần mua chịu', async () => {
    const k = await khach({ no_toi_da: 250_000 });
    expect((await ban(k, 2)).status).toBe(200); // tự nợ 200.000
    expect((await ban(k, 1)).body.loi).toContain('vượt hạn mức 250.000');
    const x = await ban(k, 4, { giao: giao() });
    expect([x.status, await no(k)]).toEqual([200, 600_000]);
    // Không nhờ thu hộ thì phần nợ thêm vẫn bị chặn, câu báo nói rõ phần không tính.
    const r = await ban(k, 1, { giao: giao({ thu_ho: false }) });
    expect([r.status, r.body.loi]).toEqual([409, expect.stringMatching(/đang nợ 200\.000 đ \(không kể 400\.000 đ đang nhờ thu hộ\)/)]);
    expect((await ban(k, 1, { thanh_toan: tm(50_000) })).status).toBe(200); // vừa đúng 250.000
    // Màn hình quầy và bản lưu lúc mất mạng cùng biết số này.
    const tim = await chu.get(`/api/doi-tac?loai=khach&id=${k}`);
    expect(tim.dong[0]).toMatchObject({ no: 650_000, cho_thu_ho: 400_000 });
    expect((await chu.get('/api/ban-luu/khach')).dong.find((d: { id: string }) => d.id === k)).toMatchObject({ no: 650_000, cho_thu_ho: 400_000 });
    // Bên giao thu xong: khách hết phần đó, hạn mức không đổi.
    await doi(x.body.id, 'da_giao');
    expect((await chu.get(`/api/doi-tac?loai=khach&id=${k}`)).dong[0]).toMatchObject({ no: 250_000, cho_thu_ho: 0 });
    expect((await ban(k, 1, { thanh_toan: tm(99_999) })).status).toBe(409);
  });

  it('màn hình quầy xét hạn mức giống máy chủ, kể cả khi đang sửa hóa đơn cũ', () => {
    const k = (no_: number, choThuHo?: number, noToiDa = 100_000) => ({ id: 'a', ten: 'A', sdt: '', no: no_, choThuHo, noToiDa });
    expect(quaHanMuc({ khach: k(400_000, 300_000) }, 1)).toBe(true);
    expect(quaHanMuc({ khach: k(399_999, 300_000) }, 1)).toBe(false);
    expect(quaHanMuc({ khach: k(400_000, 300_000) }, 0)).toBe(false);
    expect(quaHanMuc({ khach: k(400_000, 0, 0) }, 1)).toBe(false);
    expect(quaHanMuc({ khach: null }, 1)).toBe(false);
    expect(quaHanMuc({ khach: k(50_000) }, 50_001)).toBe(true);
    // Hóa đơn cũ 300.000 đang nhờ thu hộ: bỏ cả nợ lẫn phần thu hộ của nó ra. Đổi sang khách khác thì không bỏ gì.
    const thayCho = { id: 'hd', ma: 'HD1', no: 300_000, thuHo: 300_000, khach: 'a' };
    expect(quaHanMuc({ khach: k(400_000, 300_000), thayCho }, 1)).toBe(true);
    expect(quaHanMuc({ khach: k(400_000, 400_000), thayCho }, 100_000)).toBe(false);
    expect(quaHanMuc({ khach: k(60_000, 60_000), thayCho: { ...thayCho, khach: 'b' } }, 100_000)).toBe(false);
  });

  it('hàng bị hoàn về thì không ai thu nữa, khoản đó lại tính vào hạn mức', async () => {
    const k = await khach({ no_toi_da: 100_000 });
    const x = await ban(k, 3, { giao: giao() });
    expect((await ban(k, 1)).status).toBe(200);
    await doi(x.body.id, 'dang_hoan');
    expect((await ban(k, 1, { thanh_toan: tm(99_000) })).status).toBe(409);
  });

  it('khách đã trả trước thì chỉ thu hộ phần thiếu; khách trả bớt nợ thì phần không tính cũng bớt theo', async () => {
    const k = await khach({ no_toi_da: 100_000 });
    await ban(k, 3, { giao: giao() });
    await chu.post(`/api/doi-tac/${k}/thanh-toan`, { khoa_lap: khoa(), so_tien: 250_000 });
    expect((await ban(k, 1)).status).toBe(200); // nợ 50.000 đều là tiền đang nhờ thu
    expect((await ban(k, 2)).status).toBe(409);
  });

  it('ghi thu hộ rồi sửa bớt đi: quá hạn mức thì cần người có quyền điều chỉnh nợ', async () => {
    const k = await khach({ no_toi_da: 100_000 });
    const x = await ban(k, 3, { giao: giao() });
    const sua = (n: Nguoi, thu_ho: number) => n.thu('PUT', `/api/giao-hang/${x.body.id}`, giao({ thu_ho }));
    expect((await sua(thuNgan, 200_000)).status).toBe(200); // còn tự nợ 100.000, vừa đủ
    const r = await sua(thuNgan, 199_999);
    expect([r.status, r.body.loi]).toEqual([403, expect.stringContaining('nợ quá hạn mức 100.000')]);
    expect((await xem(x.body.id)).giao.thu_ho).toBe(200_000);
    expect((await sua(chu, 0)).status).toBe(200);
  });

  it('sửa hóa đơn đang nhờ thu hộ thành tự nợ thì xét lại hạn mức', async () => {
    const k = await khach({ no_toi_da: 100_000 });
    const x = await ban(k, 3, { giao: giao() });
    expect((await ban(k, 3, { thay_cho_id: x.body.id })).status).toBe(409);
    expect((await ban(k, 4, { thay_cho_id: x.body.id, giao: giao() })).status).toBe(200);
    expect(await no(k)).toBe(400_000);
  });

  it('bán lúc mất mạng: đơn đang giao thu hộ không làm hóa đơn bị báo vượt hạn mức', async () => {
    const k = await khach({ no_toi_da: 100_000 });
    await ban(k, 3, { giao: giao() });
    const gui = (sl: number) => thuNgan.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), khach_id: k, dong: [dong(h, sl)], thanh_toan: [], mat_mang_luc: new Date().toISOString() }); // biome-ignore format: gọn
    const r = await gui(1);
    expect([r.status, r.body.loi]).toEqual([200, undefined]);
    expect((await gui(1)).body.loi).toContain('nợ vượt hạn mức');
  });

  it('bán lúc mất mạng: đơn thu hộ mới lập không che khoản nợ đã hết hạn mức từ trước', async () => {
    const k = await khach({ no_toi_da: 100_000 });
    const cu = await ban(k, 1);
    await luiNgay(m.db, `update so_no set thoi_gian = now() - interval '10 days' where chung_tu_id = $1`, [cu.body.id]);
    await ban(k, 3, { giao: giao() });
    const gui = (o: object = {}) => thuNgan.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), khach_id: k, dong: [dong(h, 1)], thanh_toan: [], mat_mang_luc: new Date().toISOString(), ...o }); // biome-ignore format: gọn
    const r = await gui();
    expect([r.status, r.body.loi]).toEqual([403, expect.stringContaining('nợ vượt hạn mức 100.000')]);
    expect(await no(k)).toBe(400_000);
    // Chính hóa đơn mất mạng nhờ thu hộ thì không thêm nợ tự chịu, và cũng không che được hóa đơn gửi sau.
    expect((await gui({ giao: giao() })).status).toBe(200);
    expect((await gui()).status).toBe(403);
  });

  it('khách trả bớt hàng của đơn thu hộ: phần không tính vào hạn mức chỉ còn số hóa đơn còn thiếu', async () => {
    const k = await khach({ no_toi_da: 100_000 });
    await ban(k, 1);
    const x = await ban(k, 3, { giao: giao() });
    const dongGoc = (await xem(x.body.id)).dong[0].id;
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: x.body.id, dong: [{ dong_goc_id: dongGoc, so_luong: 2 }] });
    expect((await chu.get(`/api/doi-tac?loai=khach&id=${k}`)).dong[0]).toMatchObject({ no: 200_000, cho_thu_ho: 100_000 });
    expect((await ban(k, 1)).status).toBe(409);
    // Ghi lại Tiền thu hộ cho đúng số còn thiếu thì không phải là bớt.
    expect((await thuNgan.thu('PUT', `/api/giao-hang/${x.body.id}`, giao({ thu_ho: 100_000 }))).status).toBe(200);
    expect((await thuNgan.thu('PUT', `/api/giao-hang/${x.body.id}`, giao({ thu_ho: 99_999 }))).status).toBe(403);
  });

  it('hàng hoàn về mà giữ hóa đơn: quá hạn mức thì cần người duyệt nợ; đang chuyển hoàn thì ghi được nhưng báo An ninh', async () => {
    const dem = async (ma: string) =>
      (await m.db.q<{ n: number }>(`select count(*)::int as n from su_kien where loai = 'qua_han_muc' and nang and mo_ta like $1`, [`%${ma}%`]))[0]!
        .n;
    const sang = (n: Nguoi, id: string, trang_thai: string, o: object = {}) => n.thu('POST', `/api/giao-hang/${id}/trang-thai`, { trang_thai, ...o });
    const k = await khach({ no_toi_da: 100_000 });
    const x = await thuNgan.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), khach_id: k, dong: [dong(h, 10)], thanh_toan: [], giao: giao() });
    const r = await sang(thuNgan, x.body.id, 'da_hoan');
    expect([r.status, r.body.loi]).toEqual([403, expect.stringContaining('nợ quá hạn mức 100.000')]);
    expect((await xem(x.body.id)).giao.trang_thai).toBe('cho_giao');
    expect((await sang(thuNgan, x.body.id, 'dang_hoan')).status).toBe(200);
    expect(await dem(x.body.ma)).toBe(1);
    expect((await sang(thuNgan, x.body.id, 'da_hoan')).status).toBe(403);
    expect((await sang(thuNgan, x.body.id, 'da_hoan', { huy_hoa_don: true })).status).toBe(200);
    expect(await no(k)).toBe(0);
    // Trong hạn mức thì không hỏi, không báo. Người được duyệt nợ thì giữ hóa đơn được.
    const y = await ban(k, 1, { giao: giao() });
    expect((await sang(thuNgan, y.body.id, 'dang_hoan')).status).toBe(200);
    expect((await sang(thuNgan, y.body.id, 'da_hoan')).status).toBe(200);
    const z = await ban(k, 5, { giao: giao() });
    expect((await sang(chu, z.body.id, 'da_hoan')).status).toBe(200);
    expect([await dem(y.body.ma), await dem(z.body.ma)]).toEqual([0, 0]);
  });

  it.skipIf(!process.env.TEST_DATABASE_URL)('hai máy cùng lúc: một máy bớt thu hộ, một máy bán chịu thì chỉ một bên được', async () => {
    for (let i = 0; i < 15; i++) {
      const k = await khach({ no_toi_da: 100_000 });
      const x = await ban(k, 2, { giao: giao() });
      const [a, b] = await Promise.all([thuNgan.thu('PUT', `/api/giao-hang/${x.body.id}`, giao({ thu_ho: 100_000 })), ban(k, 1)]);
      expect([a.status, b.status].filter((s) => s === 200)).toHaveLength(1);
    }
  });
});

describe('nhập hàng trả tiền quá số trong quỹ thì hỏi lại', () => {
  it('chưa xác nhận thì không ghi gì; hỏi một lần cho cả tiền hàng và chi phí khác; xác nhận rồi mới ghi', async () => {
    const h = await hang('Nhập quá quỹ');
    const con = async () => (await chu.get('/api/so-quy?quy=tien_mat')).tong.ton as number;
    const quy = await con();
    const dem = async () => (await m.db.q<{ n: number }>(`select count(*)::int as n from chung_tu where loai = 'PN'`))[0]!.n;
    const truoc = await dem();
    const phieu = { khoa_lap: khoa(), hoan_thanh: true, dong: [dong(h, 1, 0, quy + 1_000)], da_tra: quy + 1_000, chi_phi_khac: 500 };
    const r = await chu.thu('POST', '/api/nhap-hang', phieu);
    const vn = (n: number) => n.toLocaleString('vi-VN');
    expect([r.status, r.body.quy_am]).toEqual([409, 1_500]);
    expect(r.body.loi).toContain(`theo sổ chỉ còn ${vn(quy)} đ. Chi ${vn(quy + 1_500)} đ thì quỹ sẽ âm 1.500 đ`);
    expect([await dem(), await con()]).toEqual([truoc, quy]);
    // Thủ kho lập được phiếu nhập nhưng không được xem sổ quỹ: chỉ biết là không đủ.
    const thuKho = await m.vao('thukho');
    const kin = await thuKho.thu('POST', '/api/nhap-hang', { ...phieu, khoa_lap: khoa() });
    expect([kin.status, kin.body.quy_am, kin.body.loi]).toEqual([409, true, `Quỹ Tiền mặt theo sổ không đủ để chi ${vn(quy + 1_500)} đ`]);
    // Lưu tạm chưa chi đồng nào nên không hỏi.
    expect((await chu.thu('POST', '/api/nhap-hang', { ...phieu, khoa_lap: khoa(), hoan_thanh: false })).status).toBe(200);
    const x = await chu.post('/api/nhap-hang', { ...phieu, cho_quy_am: true });
    expect([(await xem(x.id)).da_tra, await con()]).toEqual([quy + 1_000, -1_500]);
    await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 2_000, dien_giai: 'Thu bù' });
    // Vừa đủ tiền thì không hỏi.
    expect((await chu.thu('POST', '/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, dong: [dong(h, 1, 0, 500)], da_tra: 500 })).status).toBe(
      200,
    );
  });
});

it('chốt lương giữ lại số giờ và cách tính làm thêm, đổi giờ chuẩn về sau phiếu cũ không đổi', async () => {
  const { id } = await chu.post('/api/nhan-vien', { ten: 'NV làm thêm', chi_nhanh_id: m.a, chi_nhanh: [m.a] });
  await chu.put(`/api/nhan-vien/${id}/muc`, { loai_luong: 'cong', muc_luong: 240_000, he_so_them: 150 });
  const thang = homNay().slice(0, 7);
  const luong = async () => (await chu.get(`/api/nhan-vien/luong?thang=${thang}`)).find((n: { id: string }) => n.id === id);
  await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: id, ngay: homNay(), loai: 'lam', ca_id: null, vao: '08:00', ra: '17:30' });
  const cach = { mot_gio: 30_000, he_so_them: 150, gio_chuan: 8, cong_chuan: 26, phut: [{ phut: 90, he_so_le: 1 }] };
  expect(await luong()).toMatchObject({ trang_thai: 'tam_tinh', lam_them: 67_500, cach_them: cach });
  await chu.post(`/api/nhan-vien/${id}/chot-luong`, { thang });
  await chu.put('/api/thiet-lap', { gio_chuan: 10 });
  try {
    expect(await luong()).toMatchObject({ trang_thai: 'da_chot', lam_them: 67_500, cach_them: cach });
    // Bảng lương chốt từ bản trước không có cách tính: hiện như cũ, không lấy số tính lại hôm nay.
    await m.db.q('update bang_luong set cach_them = null where nhan_vien_id = $1', [id]);
    expect(await luong()).toMatchObject({ lam_them: 67_500, cach_them: null });
  } finally {
    await chu.put('/api/thiet-lap', { gio_chuan: 8 });
  }
});
