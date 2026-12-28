// Con số mở ra được nguồn của nó: phiếu tiền mặt với ca giữ tiền, doanh thu tính hoa hồng với hóa đơn, khách đồng ý nhận tin Zalo, hóa đơn thuế với hóa đơn thay cho nó. Số mong đợi tính tay.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm } from './giup.ts';

let m: May;
let chu: Nguoi;
let thungan: Nguoi;
let vai: Awaited<ReturnType<typeof taoHang>>;
const THANG = homNay().slice(0, 7);
beforeAll(async () => {
  m = await dung();
  [chu, thungan] = await Promise.all([m.vao('chu'), m.vao('thungan')]);
  vai = await taoHang(chu, 'Vải bố', { gia_ban: 10_000, ton_dau: 1000, gia_von_dau: 4_000, thue: '10' });
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});
const ban = (n: Nguoi, sl = 1, o: object = {}) =>
  n.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: vai.dv, so_luong: sl, don_gia: 10_000 }], thanh_toan: tm(sl * 10_000), ...o }) as Promise<{ id: string; ma: string }>; // biome-ignore format: gọn
const idNguoi = async (ten: string) => (await m.db.q<{ id: string }>('select id from nguoi_dung where ten_dang_nhap = $1', [ten]))[0]!.id;
const goc = async (id: string) => (await chu.get(`/api/chung-tu/${id}`)).dong[0].id as string;
const tra = async (hd: string, so_luong = 1) =>
  (await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd, dong: [{ dong_goc_id: await goc(hd), so_luong }] })) as { id: string; ma: string }; // biome-ignore format: gọn

describe('phiếu tiền mặt nằm trong ca nào', () => {
  /** Các phiếu thu chi của một chứng từ, cũ trước mới sau, và ca của từng phiếu như người `n` thấy. */
  const caCua = async (n: Nguoi, chungTu: string) => {
    const ds = await m.db.q<{ id: string }>('select id from phieu_quy where chung_tu_id = $1 order by thoi_gian, ma', [chungTu]);
    return Promise.all(ds.map(async (p) => (await n.get(`/api/so-quy/${p.id}`)).noi.trong_ca as { nguoi: string; ket_luc: string | null } | null));
  };

  test('bán trong ca thì chỉ về ca đó, lúc còn mở và cả sau khi kết; chuyển khoản, bán ngoài ca thì không có ca', async () => {
    const ngoai = await ban(thungan);
    await thungan.post('/api/ca', { tien_dau_ca: 50_000 });
    const [mat, ck] = [await ban(thungan, 2), await ban(thungan, 1, { thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: 10_000 }] })];
    expect(await caCua(chu, ngoai.id)).toEqual([null]);
    expect(await caCua(chu, ck.id)).toEqual([null]);
    expect(await caCua(chu, mat.id)).toEqual([expect.objectContaining({ nguoi: 'thungan', nguoi_dung_id: await idNguoi('thungan'), ket_luc: null })]);
    // Đường bấm mở màn Kết ca lọc đúng người, đúng ngày: phải ra đúng ca ấy, và số Tiền mặt phải có gồm phiếu này.
    const mo = await chu.get(`/api/ca/danh-sach?nguoi=${await idNguoi('thungan')}&trang_thai=dang_mo`);
    expect(mo.dong.map((a: { tien_phai_co: number }) => a.tien_phai_co)).toEqual([70_000]);
    await thungan.post('/api/ca/ket', { tien_dem: 70_000 });
    const [xong] = await caCua(chu, mat.id);
    expect(xong!.ket_luc).not.toBeNull();
    const ngay = `tu=${homNay()}&den=${homNay()}`;
    expect((await chu.get(`/api/ca/danh-sach?nguoi=${await idNguoi('thungan')}&${ngay}`)).dong[0]).toMatchObject({ ket_luc: xong!.ket_luc, tien_phai_co: 70_000 }); // biome-ignore format: gọn
    // Phiếu bán sau lúc kết không thuộc ca đã kết.
    expect(await caCua(chu, (await ban(thungan)).id)).toEqual([null]);
  });

  test('chủ hủy hóa đơn khi thu ngân chưa kết ca: phiếu hoàn tiền nằm trong ca của thu ngân, không phải của chủ', async () => {
    await thungan.post('/api/ca', { tien_dau_ca: 0 });
    await chu.post('/api/ca', { tien_dau_ca: 0 });
    const hd = await ban(thungan, 3);
    await chu.post(`/api/chung-tu/${hd.id}/huy`, HUY);
    expect((await caCua(chu, hd.id)).map((a) => a?.nguoi)).toEqual(['thungan', 'thungan']);
    await thungan.post('/api/ca/ket', { tien_dem: 0 });
    await chu.post('/api/ca/ket', { tien_dem: 0 });
  });

  test('phiếu ghi tiền thiếu của ca chỉ về ca bị thiếu, không tính là tiền trong ca nào', async () => {
    const { id } = await thungan.post('/api/ca', { tien_dau_ca: 9_000 });
    await thungan.post('/api/ca/ket', { tien_dem: 5_000, ly_do: 'Thối nhầm' });
    const p = await chu.post(`/api/ca/${id}/ghi-lech`, { cho_quy_am: true });
    const { noi } = await chu.get(`/api/so-quy/${p.id}`);
    expect([noi.trong_ca, noi.ca.id, noi.ca.nguoi_dung_id]).toEqual([null, id, await idNguoi('thungan')]);
  });

  test('người chỉ xem được ca của mình thì không thấy ca của người khác, ca của mình thì thấy', async () => {
    const { ma } = await chu.post('/api/vai-tro', { ten: 'Giữ két' });
    await chu.put(`/api/vai-tro/${ma}`, { quyen: ['ban.tao', 'quy.lap', 'quy.xem'] });
    await m.db.q('update nguoi_dung set vai_tro = $1 where ten_dang_nhap = $2', [ma, 'thungan2']);
    const giuKet = await m.vao('thungan2');
    for (const n of [thungan, giuKet]) await n.post('/api/ca', { tien_dau_ca: 0 });
    const [cuaBan, cuaMinh] = [await ban(thungan), await ban(giuKet)];
    expect(await caCua(giuKet, cuaBan.id)).toEqual([null]);
    expect((await caCua(giuKet, cuaMinh.id)).map((a) => a?.nguoi)).toEqual(['thungan2']);
    expect((await caCua(chu, cuaBan.id)).map((a) => a?.nguoi)).toEqual(['thungan']);
    for (const n of [thungan, giuKet]) await n.post('/api/ca/ket', { tien_dem: 10_000 });
  });
});

test('doanh thu trong phiếu lương bằng tiền các hóa đơn trừ các phiếu khách trả, đúng người bán và đúng tháng', async () => {
  const nguoi = await idNguoi('quanly');
  const quanly = await m.vao('quanly');
  const [nv] = await m.db.q<{ id: string }>('update nhan_vien set hoa_hong = 2 where nguoi_dung_id = $1 returning id', [nguoi]);
  const [a, b, huy, cu] = [
    await ban(quanly, 5, { giam_gia: 3_000, thanh_toan: tm(47_000) }),
    await ban(quanly, 4),
    await ban(quanly, 7),
    await ban(quanly, 9),
  ];
  await tra(b.id, 1);
  await chu.post(`/api/chung-tu/${huy.id}/huy`, HUY);
  // Bán từ tháng trước rồi khách trả trong tháng này: tháng này chỉ trừ phần trả.
  await luiNgay(m.db, `update chung_tu set thoi_gian = thoi_gian - interval '40 days' where id = $1`, [cu.id]);
  await tra(cu.id, 2);
  const [y, th] = THANG.split('-').map(Number);
  const cuoi = `${THANG}-${new Date(Date.UTC(y!, th!, 0)).getUTCDate()}`;
  const phieu = async (loai: string) => {
    const r = await chu.get(`/api/bao-cao/phieu-ban?loai=${loai}&nguoi_ban=${nguoi}&tu=${THANG}-01&den=${cuoi}&co_tinh=1`);
    return { ma: r.dong.map((d: { ma: string }) => d.ma).sort(), tien: r.tong.tien_hang - r.tong.giam_gia };
  };
  const [hd, th2] = [await phieu('HD'), await phieu('TH')];
  expect([hd.ma, hd.tien]).toEqual([[a.ma, b.ma].sort(), 47_000 + 40_000]);
  expect([th2.ma.length, th2.tien]).toEqual([2, 10_000 + 20_000]);
  const cua = async () => (await chu.get(`/api/nhan-vien/luong?thang=${THANG}`)).find((n: { id: string }) => n.id === nv!.id);
  expect(await cua()).toMatchObject({ nguoi_dung_id: nguoi, doanh_thu: hd.tien - th2.tien, hoa_hong: Math.round((57_000 * 2) / 100) });
  // Chốt lương rồi bán thêm: phiếu lương giữ số lúc chốt, nên màn hình ghi rõ là tính đến lúc chốt.
  await chu.post(`/api/nhan-vien/${nv!.id}/chot-luong`, { thang: THANG });
  await ban(quanly, 1);
  expect((await cua()).doanh_thu).toBe(57_000);
  expect((await phieu('HD')).tien).toBe(97_000);
});

test('khách đã đồng ý nhận tin Zalo: số ở trang Zalo bằng đúng danh sách mở ra, không kể khách nơi khác và khách đã ngừng', async () => {
  const chuHai = await m.vao('chu', m.b);
  const tao = async (n: Nguoi, ten: string, dong_y?: boolean) => {
    const { id } = await n.post('/api/doi-tac', { loai: 'khach', ten });
    if (dong_y !== undefined) await n.put(`/api/zalo/khach/${id}/dong-y`, { dong_y });
    return id as string;
  };
  const [co, roi, thoi, chua, ngung] = [await tao(chu, 'Zalo có', true), await tao(chu, 'Zalo rồi', true), await tao(chu, 'Zalo thôi', false), await tao(chu, 'Zalo chưa'), await tao(chu, 'Zalo ngừng', true)]; // biome-ignore format: gọn
  await tao(chuHai, 'Zalo nơi khác', true);
  await chu.put(`/api/doi-tac/${ngung}`, { loai: 'khach', ten: 'Zalo ngừng', hoat_dong: false });
  const ds = async (zalo: string) =>
    (await chu.get(`/api/doi-tac?loai=khach&zalo=${zalo}&co=5000`)).dong.map((d: { id: string }) => d.id) as string[];
  const z = await chu.get('/api/zalo');
  expect(await ds('co')).toHaveLength(z.khach_o_day);
  expect(new Set(await ds('co'))).toEqual(new Set([co, roi]));
  expect([z.khach_dong_y, z.khach_o_day]).toEqual([4, 2]);
  const khong = await ds('khong');
  expect([khong.includes(thoi), khong.includes(chua), khong.includes(co)]).toEqual([true, true, false]);
  expect((await chu.thu('GET', '/api/doi-tac?loai=khach&zalo=xx')).status).toBe(400);
  // Lọc ra ai đồng ý cũng là biết thông tin riêng của khách, nên người không được xem đủ hồ sơ thì không lọc được.
  const thukho = await m.vao('thukho');
  expect((await thukho.thu('GET', '/api/doi-tac?loai=khach&zalo=co')).status).toBe(403);
});

describe('hóa đơn điện tử phải điều chỉnh', () => {
  type Dong = Record<string, any>;
  let so = 100;
  const KY_HIEU = '1C26TNN';
  const ghi = (id: string, n = chu, o: object = {}) =>
    n.thu('PUT', `/api/thue/hoa-don/${id}`, { ky_hieu: KY_HIEU, so: String(++so), ngay: homNay(), ...o });
  const dong = async (id: string, chua = '') => ((await chu.get(`/api/thue/dieu-chinh${chua}`)) as Dong[]).find((d) => d.id === id);
  const nhac = async () => {
    const { canh_bao } = await chu.get(`/api/bao-cao/tong-quan?tu=${homNay()}&den=${homNay()}`);
    const ds = (await chu.get('/api/thue/dieu-chinh?chua=1')) as Dong[];
    // Số nhắc ở Tổng quan luôn bằng số dòng mở ra khi bấm vào nó.
    expect(canh_bao.thue_dieu_chinh).toBe(ds.length);
    expect(ds.every((d) => d.chua)).toBe(true);
    expect(ds.map((d) => d.id).sort()).toEqual(((await chu.get('/api/thue/dieu-chinh')) as Dong[]).filter((d) => d.chua).map((d) => d.id).sort()); // biome-ignore format: gọn
    return ds.map((d) => d.ma as string).sort();
  };
  const suaHd = async (hd: { id: string }, sl: number) =>
    (await chu.post('/api/ban-hang', { khoa_lap: khoa(), thay_cho_id: hd.id, dong: [{ don_vi_id: vai.dv, so_luong: sl, don_gia: 10_000 }], thanh_toan: tm(sl * 10_000) })) as { id: string; ma: string }; // biome-ignore format: gọn
  const xem = (id: string) => chu.get(`/api/chung-tu/${id}`);
  beforeAll(() => chu.put('/api/thiet-lap', { dung_thue: true }));

  test('sửa hóa đơn đã phát hành: chỉ ra hóa đơn thay cho nó, sửa hai lần thì ra hóa đơn sau cùng, ghi số cho hóa đơn đó là xong', async () => {
    const mot = await ban(chu, 1);
    expect((await ghi(mot.id)).status).toBe(200);
    expect([(await xem(mot.id)).phai_dieu_chinh, await nhac()]).toEqual([false, []]);
    const hai = await suaHd(mot, 2);
    expect((await dong(mot.id))!.thay).toMatchObject({ id: hai.id, ma: hai.ma, trang_thai: 'hoan_thanh', so: null });
    const ba = await suaHd(hai, 3);
    expect((await dong(mot.id))!.thay).toMatchObject({ id: ba.id, ma: ba.ma, so: null });
    // Bản ở giữa chưa phát hành hóa đơn điện tử nên không phải điều chỉnh gì.
    expect([await nhac(), (await xem(mot.id)).phai_dieu_chinh, (await xem(hai.id)).phai_dieu_chinh]).toEqual([[mot.ma], true, false]);
    expect((await ghi(ba.id)).status).toBe(200);
    expect(await dong(mot.id)).toMatchObject({ chua: false, thay: { id: ba.id, so: String(so), ky_hieu: KY_HIEU } });
    expect([await nhac(), (await xem(mot.id)).phai_dieu_chinh]).toEqual([[], false]);
    // Hóa đơn thay thế đã có số lại được sửa tiếp: hóa đơn đầu vẫn xong, đến lượt hóa đơn vừa bị thay.
    const bon = await suaHd(ba, 4);
    expect([(await dong(mot.id))!.thay.id, (await dong(ba.id))!.thay.id, await nhac()]).toEqual([ba.id, bon.id, [ba.ma]]);
    expect((await ghi(bon.id)).status).toBe(200);
    expect(await nhac()).toEqual([]);
  });

  test('hủy hẳn, không có hóa đơn thay: ghi được số hóa đơn điều chỉnh vào chính hóa đơn đã hủy, số cũ còn nguyên', async () => {
    const hd = await ban(chu, 2);
    await ghi(hd.id);
    const cu = String(so);
    // Chưa hủy thì không có gì để điều chỉnh.
    expect((await ghi(hd.id, chu, { sau_huy: true })).body.loi).toBe(`${hd.ma} chưa hủy, hoặc chưa có số hóa đơn điện tử nên không phải điều chỉnh`);
    await chu.post(`/api/chung-tu/${hd.id}/huy`, HUY);
    expect(await nhac()).toEqual([hd.ma]);
    // Màn hình mở từ trước lúc hủy bấm Lưu thì bị từ chối, không âm thầm ghi vào chỗ của hóa đơn điều chỉnh.
    expect([(await ghi(hd.id)).status, (await ghi(hd.id)).body.loi]).toEqual([409, 'Hóa đơn đã hủy nên không ghi số hóa đơn điện tử được']);
    expect((await ghi(hd.id, chu, { sau_huy: true, so: cu })).body.loi).toBe(`Số hóa đơn này đã ghi cho ${hd.ma}`);
    expect((await ghi(hd.id, chu, { sau_huy: true })).status).toBe(200);
    const moi = String(so);
    expect(await dong(hd.id)).toMatchObject({ so_goc: cu, huy_so: moi, huy_ky_hieu: KY_HIEU, huy_ngay: homNay(), chua: false, thay: null });
    expect((await xem(hd.id)).hoa_don_dt).toEqual({
      ky_hieu: KY_HIEU,
      so: cu,
      ngay: homNay(),
      huy_ky_hieu: KY_HIEU,
      huy_so: moi,
      huy_ngay: homNay(),
    });
    expect(await nhac()).toEqual([]);
    // Dòng trừ lại ở bảng kê mang số của hóa đơn điều chỉnh.
    const ke = (await chu.get(`/api/thue/bang-ke?tu=${homNay()}&den=${homNay()}`)).dong.filter((d: Dong) => d.id === hd.id);
    expect(ke.map((d: Dong) => [!!d.la_huy, d.so, d.huy_so, d.tong])).toEqual([[false, cu, moi, 20_000], [true, cu, moi, -20_000]]); // biome-ignore format: gọn
    // Số đã dùng ở đây thì không ghi được cho hóa đơn khác, và ngược lại.
    const khac = await ban(chu);
    expect((await ghi(khac.id, chu, { so: moi })).body.loi).toBe(`Số hóa đơn này đã ghi cho ${hd.ma}`);
    await ghi(khac.id);
    expect((await ghi(hd.id, chu, { sau_huy: true, so: String(so) })).body.loi).toBe(`Số hóa đơn này đã ghi cho ${khac.ma}`);
    // Ghi sai thì sửa được, lịch sử nói rõ từ số nào sang số nào.
    expect((await ghi(hd.id, chu, { sau_huy: true, so: moi })).status).toBe(200);
    expect((await ghi(hd.id, chu, { sau_huy: true, so: '900' })).status).toBe(200);
    const [cuoi] = await m.db.q<{ mo_ta: string; chung_tu_id: string }>('select mo_ta, chung_tu_id from nhat_ky order by stt desc limit 1');
    expect(cuoi).toEqual({
      mo_ta: `Sửa số hóa đơn điều chỉnh sau khi hủy của ${hd.ma} từ ${KY_HIEU} số ${moi} thành ${KY_HIEU} số 900`,
      chung_tu_id: hd.id,
    });
  });

  test('sửa hóa đơn rồi hủy luôn hóa đơn thay thế khi nó chưa có số: vẫn phải điều chỉnh hóa đơn đầu', async () => {
    const mot = await ban(chu, 1);
    await ghi(mot.id);
    const hai = await suaHd(mot, 2);
    await chu.post(`/api/chung-tu/${hai.id}/huy`, HUY);
    expect([await nhac(), (await dong(mot.id))!.thay]).toEqual([[mot.ma], expect.objectContaining({ id: hai.id, trang_thai: 'huy', so: null })]);
    expect((await ghi(hai.id, chu, { sau_huy: true })).status).toBe(409);
    expect((await ghi(mot.id, chu, { sau_huy: true })).status).toBe(200);
    expect(await nhac()).toEqual([]);
  });

  test('khách trả hàng: nhắc tới khi ghi số cho phiếu trả; hủy phiếu trả đã có số thì phải lập lại lần nữa', async () => {
    const hd = await ban(chu, 5);
    await ghi(hd.id);
    const [th, bo] = [await tra(hd.id), await tra(hd.id)];
    expect([await nhac(), (await xem(th.id)).phai_dieu_chinh]).toEqual([[th.ma, bo.ma].sort(), true]);
    // Phiếu trả bị hủy khi chưa phát hành gì thì không còn việc phải làm.
    await chu.post(`/api/chung-tu/${bo.id}/huy`, HUY);
    expect(await nhac()).toEqual([th.ma]);
    await ghi(th.id);
    const cu = String(so);
    expect([await nhac(), (await xem(th.id)).phai_dieu_chinh]).toEqual([[], false]);
    await chu.post(`/api/chung-tu/${th.id}/huy`, HUY);
    expect([await nhac(), await dong(th.id)]).toEqual([[th.ma], expect.objectContaining({ so: cu, so_goc: String(Number(cu) - 1), huy_so: null, chua: true })]); // biome-ignore format: gọn
    expect((await ghi(th.id, chu, { sau_huy: true })).status).toBe(200);
    expect(await dong(th.id)).toMatchObject({ so: cu, huy_so: String(so), chua: false });
    expect(await nhac()).toEqual([]);
  });

  test('tắt Thuế GTGT thì Tổng quan không nhắc; người không xem được báo cáo thì không mở được danh sách, không ghi được số', async () => {
    const hd = await ban(chu, 1);
    await ghi(hd.id);
    await chu.post(`/api/chung-tu/${hd.id}/huy`, HUY);
    expect((await thungan.thu('GET', '/api/thue/dieu-chinh?chua=1')).status).toBe(403);
    expect((await ghi(hd.id, thungan, { sau_huy: true })).status).toBe(403);
    // Chi nhánh khác không thấy và không ghi được.
    const chuHai = await m.vao('chu', m.b);
    expect(await chuHai.get('/api/thue/dieu-chinh')).toEqual([]);
    expect((await ghi(hd.id, chuHai, { sau_huy: true })).status).toBe(404);
    await chu.put('/api/thiet-lap', { dung_thue: false });
    const { canh_bao } = await chu.get(`/api/bao-cao/tong-quan?tu=${homNay()}&den=${homNay()}`);
    expect(canh_bao.thue_dieu_chinh).toBeUndefined();
    await chu.put('/api/thiet-lap', { dung_thue: true });
    // Các bài khác đếm cả danh sách, nên làm nốt việc của hóa đơn này.
    expect((await ghi(hd.id, chu, { sau_huy: true })).status).toBe(200);
  });
});

describe('thuế mua vào', () => {
  type Ke = { dong: { ma: string; loai: string; la_huy: boolean; thue_suat: string; so_ngoai: string; ncc: string | null; ma_so_thue: string | null; chua_thue: number; thue: number; tong: number }[]; theo_thue_suat: { thue_suat: string; tong: number; thue: number; chua_thue: number }[]; tong: { tong: number; thue: number; chua_thue: number } }; // biome-ignore format: gọn
  const ke = (tu = homNay(), den = homNay(), n = chu): Promise<Ke> => n.get(`/api/thue/mua-vao?tu=${tu}&den=${den}`);
  const nhap = (o: object) => chu.post('/api/nhap-hang', { khoa_lap: khoa(), cho_quy_am: true, hoan_thanh: true, da_tra: 0, ...o }) as Promise<{ id: string; ma: string }>; // biome-ignore format: gọn
  /** Phần của riêng bài đang chạy: các bài dùng chung một sổ và chạy theo thứ tự nào cũng được. */
  const them = (sau: Ke['tong'], truoc: Ke['tong']) => ({ tong: sau.tong - truoc.tong, thue: sau.thue - truoc.thue, chua_thue: sau.chua_thue - truoc.chua_thue }); // biome-ignore format: gọn
  let ncc: string;
  let den: Awaited<ReturnType<typeof taoHang>>;
  beforeAll(async () => {
    ncc = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Đại lý có hóa đơn', ma_so_thue: '0101234567' })).id;
    den = await taoHang(chu, 'Đèn bàn', { gia_ban: 200_000 });
  });

  test('cộng đúng hàng có thuế suất sau khi chia phần giảm giá, trừ hàng trả nhà cung cấp, phiếu tạm thì chưa tính', async () => {
    const dau = (await ke()).tong;
    // Vải 110.000 đã gồm thuế 10%, đèn 10.000 không có hóa đơn thuế, giảm cả phiếu 12.000 là 10%: vải còn 99.000, trong đó thuế 9.000.
    const pn = await nhap({ ncc_id: ncc, giam_gia: 12_000, so_ngoai: 'AA/25E 0000123', dong: [{ don_vi_id: vai.dv, so_luong: 10, don_gia: 11_000, thue: '10' }, { don_vi_id: den.dv, so_luong: 5, don_gia: 2_000 }] }); // biome-ignore format: gọn
    const tam = await nhap({ ncc_id: ncc, hoan_thanh: false, dong: [{ don_vi_id: den.dv, so_luong: 1, don_gia: 500_000, thue: '8' }] });
    const k1 = await ke();
    expect(them(k1.tong, dau)).toEqual({ tong: 99_000, thue: 9_000, chua_thue: 90_000 });
    expect(k1.dong.filter((d) => [pn.ma, tam.ma].includes(d.ma))).toEqual([expect.objectContaining({ ma: pn.ma, thue_suat: '10', so_ngoai: 'AA/25E 0000123', ncc: 'Đại lý có hóa đơn', ma_so_thue: '0101234567', tong: 99_000, la_huy: false })]); // biome-ignore format: gọn
    const tn = await chu.post('/api/tra-nhap', { khoa_lap: khoa(), phieu_nhap_id: pn.id, dong: [{ dong_goc_id: await goc(pn.id), so_luong: 5 }] });
    const k2 = await ke();
    expect(them(k2.tong, dau)).toEqual({ tong: 49_500, thue: 4_500, chua_thue: 45_000 });
    expect(k2.dong.find((d) => d.ma === tn.ma)).toMatchObject({ loai: 'TN', tong: -49_500, thue: -4_500 });
    // Thuế trên từng phiếu bằng đúng số ở bảng kê.
    const [cPn, cTn] = await Promise.all([chu.get(`/api/chung-tu/${pn.id}`), chu.get(`/api/chung-tu/${tn.id}`)]);
    expect([cPn.tien_thue, cTn.tien_thue]).toEqual([9_000, 4_500]);
    // Phiếu tạm bị bỏ: chưa vào kho lần nào nên không có dòng cộng, cũng không có dòng trừ.
    await chu.post(`/api/chung-tu/${tam.id}/huy`, HUY);
    expect((await ke()).tong).toEqual(k2.tong);
  });

  test('phiếu nhập tháng trước bị hủy hôm nay: tháng trước giữ nguyên, hôm nay trừ lại; chi nhánh khác không thấy; không xem được giá nhập thì không mở được', async () => {
    const k0 = await ke();
    const truoc = k0.tong;
    const pn = await nhap({ ncc_id: ncc, dong: [{ don_vi_id: den.dv, so_luong: 1, don_gia: 108_000, thue: '8' }, { don_vi_id: vai.dv, so_luong: 1, don_gia: 20_000, thue: 'KCT' }, { don_vi_id: vai.dv, so_luong: 1, don_gia: 11_000, thue: '10' }] }); // biome-ignore format: gọn
    const san = new Map(k0.theo_thue_suat.map((r) => [r.thue_suat, r.thue]));
    expect((await ke()).theo_thue_suat.map((r) => [r.thue_suat, r.thue - (san.get(r.thue_suat) ?? 0)])).toEqual([['10', 1_000], ['8', 8_000], ['KCT', 0]]); // biome-ignore format: gọn
    await luiNgay(m.db, `update chung_tu set thoi_gian = thoi_gian - interval '40 days' where id = $1`, [pn.id]);
    const cu = new Date(Date.now() + 7 * 3600_000 - 40 * 86_400_000).toISOString().slice(0, 10);
    expect((await ke()).tong).toEqual(truoc);
    await chu.post(`/api/chung-tu/${pn.id}/huy`, HUY);
    expect((await ke(cu, cu)).tong).toEqual({ tong: 139_000, thue: 9_000, chua_thue: 130_000 });
    const nay = await ke();
    expect(them(nay.tong, truoc)).toEqual({ tong: -139_000, thue: -9_000, chua_thue: -130_000 });
    expect(nay.dong.filter((d) => d.ma === pn.ma).map((d) => [d.thue_suat, d.la_huy, d.tong])).toEqual([['10', true, -11_000], ['8', true, -108_000], ['KCT', true, -20_000]]); // biome-ignore format: gọn
    expect((await ke(cu, homNay(), await m.vao('chu', m.b))).dong).toEqual([]);
    for (const ten of ['thungan', 'thukho'])
      expect((await (await m.vao(ten)).thu('GET', `/api/thue/mua-vao?tu=${cu}&den=${cu}`)).status, ten).toBe(403);
  });
});
