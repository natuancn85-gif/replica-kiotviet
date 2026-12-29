// Lỗi tìm được khi dùng thử mỗi tính năng 50 lần, nhóm nhân viên và thiết lập. Số mong đợi tính tay ở chú thích.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { THIET_LAP_MAC_DINH } from '../server/ngu-canh.ts';
import { nhatKyThayDoi } from '../server/phien-ban.ts';
import { mauIn } from '../web/src/in.ts';
import { dung, homNay, khoa, kiemSo, type May, type Nguoi, taoHang, tm } from './giup.ts';

// Tệp in của giao diện đọc chi nhánh đang chọn từ bộ nhớ trình duyệt.
vi.hoisted(() => {
  globalThis.localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } as never;
});

let m: May;
let chu: Nguoi;
let chuHai: Nguoi;
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  chuHai = await m.vao('chu', m.b);
  // Có sẵn tiền trong quỹ, bài quỹ âm tự làm cạn.
  await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 50_000_000, dien_giai: 'Vốn' });
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});

const thang = homNay().slice(0, 7);
const lui = (n: number) => new Date(Date.parse(homNay()) - n * 86400_000).toISOString().slice(0, 10);
const nv = async (o: object = {}) => {
  const ten = `NV ${khoa().slice(0, 6)}`;
  const { id } = await chu.post('/api/nhan-vien', { ten, chi_nhanh_id: m.a, chi_nhanh: [m.a, m.b], ...o });
  const [{ ma }] = (await m.db.q<{ ma: string }>('select ma from nhan_vien where id = $1', [id])) as [{ ma: string }];
  await chu.put(`/api/nhan-vien/${id}/muc`, { loai_luong: 'cong', muc_luong: 200_000 });
  return { id: id as string, ma, ten };
};
const ca = async (bat_dau = '08:00', ket_thuc = '17:00', cong = 1) => {
  const ten = `Ca ${khoa().slice(0, 6)}`;
  return { ten, id: (await chu.post('/api/ca-truc', { ten, bat_dau, ket_thuc, cong })).id as string };
};
const cham = (id: string, o: object = {}, ai = chu) => ai.thu('PUT', '/api/nhan-vien/cham-cong', { nhan_vien_id: id, ngay: homNay(), ...o });
const xep = (id: string, ca_id: string, ngay = [homNay()]) => chu.post('/api/lich-lam', { nhan_vien: [id], ca_id, ngay });
const hangLoat = (tu = homNay(), ai = chu) => ai.post('/api/nhan-vien/cham-hang-loat', { tu, den: homNay() });
const luong = async (id: string, t = thang) => (await chu.get(`/api/nhan-vien/luong?thang=${t}`)).find((n: { id: string }) => n.id === id);
const nhatKy = async () => (await chu.get('/api/nhat-ky?co=1')).dong[0].mo_ta as string;

describe('một ngày không tính công hai lần', () => {
  // Chấm hàng loạt đi qua lịch của mọi người, nên mỗi bài bắt đầu với lịch trống.
  beforeEach(() => m.db.q('delete from lich_lam'));
  it('chấm 1 công cả ngày rồi chấm hàng loạt theo lịch: vẫn 1 công, báo đã bỏ qua ai', async () => {
    const [n, k, c] = [await nv(), await nv(), await ca()];
    expect((await cham(n.id, { cong: 1 })).status).toBe(200);
    await xep(n.id, c.id);
    await xep(k.id, c.id);
    expect(await hangLoat()).toEqual({ cham: 1, bo_qua: [{ ma: n.ma, ten: n.ten, so: 1 }] });
    // 1 công × 200.000.
    expect([(await luong(n.id)).cong, (await luong(n.id)).luong_chinh]).toEqual([1, 200_000]);
    expect((await luong(k.id)).luong_chinh).toBe(200_000);
    expect(await hangLoat()).toEqual({ cham: 0, bo_qua: [{ ma: n.ma, ten: n.ten, so: 1 }] });
    await cham(n.id, { xoa: true });
    expect((await hangLoat()).cham).toBe(1);
  });

  it('chấm tay kiểu kia thì hỏi trước, đồng ý mới thay; hai ca khác nhau vẫn cộng', async () => {
    const [n, sang, chieu] = [await nv(), await ca('07:00', '11:00', 0.5), await ca('13:00', '18:00', 1)];
    await cham(n.id, { cong: 1 });
    const r = await cham(n.id, { ca_id: sang.id });
    expect([r.status, r.body.trung_cong]).toEqual([409, true]);
    expect(r.body.loi).toContain('đã được chấm chung cả ngày, 1 công');
    expect((await luong(n.id)).cong).toBe(1);
    expect((await cham(n.id, { ca_id: sang.id, thay_the: true })).status).toBe(200);
    expect(await nhatKy()).toContain('Bỏ lần chấm trước: chung cả ngày, 1 công');
    expect((await luong(n.id)).cong).toBe(0.5);
    // Ca sáng 0,5 cộng ca chiều 1.
    expect((await cham(n.id, { ca_id: chieu.id })).status).toBe(200);
    expect((await luong(n.id)).cong).toBe(1.5);
    const nguoc = await cham(n.id, { cong: 1 });
    expect([nguoc.status, nguoc.body.trung_cong]).toEqual([409, true]);
    expect(nguoc.body.loi).toContain(`ca ${sang.ten}, 0,5 công; ca ${chieu.ten}, 1 công`);
    expect((await cham(n.id, { cong: 1, thay_the: true })).status).toBe(200);
    expect((await luong(n.id)).cong).toBe(1);
  });

  it('cùng người cùng ca ở chi nhánh khác: xếp lịch thì báo ra, chấm thêm thì chặn và nói rõ nơi đã chấm', async () => {
    const [n, c] = [await nv(), await ca()];
    await xep(n.id, c.id);
    const lap = { nhan_vien: [n.id], ca_id: c.id, ngay: [homNay()] };
    expect(await chuHai.post('/api/lich-lam', lap)).toEqual({ them: 0, trung: [{ ma: n.ma, ten: n.ten, chi_nhanh: 'Một', so: 1 }] });
    expect(await chu.post('/api/lich-lam', lap)).toEqual({ them: 0, trung: [] });
    expect((await cham(n.id, { ca_id: c.id }, chuHai)).status).toBe(200);
    const r = await cham(n.id, { ca_id: c.id });
    expect([r.status, r.body.trung_cong]).toEqual([409, undefined]);
    expect(r.body.loi).toContain('ở Hai');
    expect(await hangLoat()).toEqual({ cham: 0, bo_qua: expect.arrayContaining([{ ma: n.ma, ten: n.ten, so: 1 }]) });
    expect((await luong(n.id)).cong).toBe(0);
    // Nghỉ không lương ở một nơi không cản đi làm ở nơi kia.
    await cham(n.id, { ca_id: c.id, loai: 'nghi' }, chuHai);
    expect((await cham(n.id, { ca_id: c.id })).status).toBe(200);
  });

  it('chấm chung cả ngày ở hai chi nhánh: nửa ngày mỗi nơi được, quá 1 công thì chặn', async () => {
    const n = await nv();
    expect((await cham(n.id, { cong: 0.5 }, chuHai)).status).toBe(200);
    const r = await cham(n.id, { cong: 1 });
    expect([r.status, r.body.con_cong]).toEqual([409, 0.5]);
    expect(r.body.loi).toContain('0,5 công ở Hai');
    expect((await cham(n.id, { cong: 0.5 })).status).toBe(200);
    expect((await cham(n.id, { cong: 1 }, chuHai)).status).toBe(409);
    expect((await luong(n.id)).cong).toBe(0.5);
  });

  it('chấm tay và chấm hàng loạt cùng lúc: mỗi ngày đúng 1 công', async () => {
    const [ds, c] = [[await nv(), await nv(), await nv()], await ca()];
    const ngay = [0, 1, 2, 3].map(lui).filter((d) => d.startsWith(thang));
    for (const n of ds) await xep(n.id, c.id, ngay);
    await Promise.all([
      ...ds.flatMap((n) => ngay.map((d) => cham(n.id, { ngay: d, cong: 1 }))),
      hangLoat(ngay.at(-1)),
      hangLoat(ngay.at(-1)),
      ...ds.flatMap((n) => ngay.map((d) => cham(n.id, { ngay: d, cong: 1 }))),
    ]);
    for (const n of ds) expect((await luong(n.id)).cong).toBe(ngay.length);
  });
});

describe('nhân viên đã nghỉ mà còn lương', () => {
  const nghi = (n: { id: string; ten: string }, o: object = {}) =>
    chu.thu('PUT', `/api/nhan-vien/${n.id}`, { ten: n.ten, chi_nhanh_id: m.a, chi_nhanh: [m.a], hoat_dong: false, ...o });

  it('chuyển Đã nghỉ thì nhắc, vẫn còn trong bảng lương để chốt và trả; trả xong không nhắc nữa', async () => {
    const n = await nv();
    await cham(n.id, { cong: 1 });
    const r = await nghi(n);
    expect([r.status, r.body.con_luong]).toEqual([409, true]);
    expect(r.body.loi).toContain(`tháng ${thang.slice(5)}/${thang.slice(0, 4)} 200.000 đ ở Một`);
    expect((await nghi(n, { van_nghi: true })).status).toBe(200);
    expect(await luong(n.id)).toMatchObject({ hoat_dong: false, thuc_nhan: 200_000, trang_thai: 'tam_tinh' });
    const { nguoi } = await chu.get(`/api/nhan-vien/cham-cong?thang=${thang}`);
    expect(nguoi).toContainEqual(expect.objectContaining({ id: n.id, ten: n.ten, hoat_dong: false }));
    await chu.post(`/api/nhan-vien/${n.id}/chot-luong`, { thang });
    await nghi(n, { hoat_dong: true });
    // Đã chốt mà chưa trả thì vẫn nhắc.
    expect((await nghi(n)).status).toBe(409);
    await chu.post(`/api/nhan-vien/${n.id}/tra-luong`, { thang, cho_quy_am: true });
    expect((await nghi(n)).status).toBe(200);
    expect(await luong(n.id)).toMatchObject({ hoat_dong: false, da_tra: 200_000, trang_thai: 'da_tra' });
  });

  it('chốt cả bảng gồm cả người đã nghỉ còn công, còn tiền ứng; người nghỉ không còn gì thì không hiện', async () => {
    const [coCong, coUng, sach] = [await nv(), await nv(), await nv()];
    await cham(coCong.id, { cong: 1 });
    await chu.post(`/api/nhan-vien/${coUng.id}/tam-ung`, { khoa_lap: khoa(), so_tien: 50_000, cho_quy_am: true });
    for (const n of [coCong, coUng, sach]) await nghi(n, { van_nghi: true });
    expect(await luong(sach.id)).toBeUndefined();
    expect((await luong(coUng.id)).no_ung).toBe(50_000);
    expect((await chu.thu('POST', `/api/nhan-vien/${sach.id}/chot-luong`, { thang })).status).toBe(409);
    const het = await chu.post('/api/nhan-vien/chot-het', { thang });
    expect(het.bo_qua).toContainEqual({
      ma: coUng.ma,
      ten: coUng.ten,
      ly_do: 'Đã nghỉ việc, tháng này không có công, chỉ còn tiền ứng',
    });
    const s = await m.db.q('select nhan_vien_id as id, thuc_nhan from bang_luong where nhan_vien_id = any($1::uuid[])', [
      [coCong.id, coUng.id, sach.id],
    ]);
    expect(s).toEqual([{ id: coCong.id, thuc_nhan: 200_000 }]);
    await chu.post(`/api/nhan-vien/${coCong.id}/bo-chot`, { thang });
  });

  it('người nghỉ hưởng lương, phụ cấp theo tháng: chỉ ứng thì không có lương; có công thì để chủ chốt riêng', async () => {
    const [ung, lam] = [await nv(), await nv()];
    const muc = { loai_luong: 'thang', muc_luong: 6_000_000, phu_cap: [{ ten: 'Ăn trưa', kieu: 'thang', so: 500_000 }] };
    for (const n of [ung, lam]) await chu.put(`/api/nhan-vien/${n.id}/muc`, muc);
    await chu.post(`/api/nhan-vien/${ung.id}/tam-ung`, { khoa_lap: khoa(), so_tien: 300_000, cho_quy_am: true });
    await cham(lam.id, { cong: 1 });
    for (const n of [ung, lam]) await nghi(n, { van_nghi: true });
    expect(await luong(ung.id)).toMatchObject({ gop: 0, thuc_nhan: 0, no_ung: 300_000 });
    const { bo_qua } = await chu.post('/api/nhan-vien/chot-het', { thang });
    expect(bo_qua.map((n: { ten: string }) => n.ten)).toEqual(expect.arrayContaining([ung.ten, lam.ten]));
    expect((await luong(lam.id)).trang_thai).toBe('tam_tinh');
    // Chủ tự chốt: 6.500.000 trừ 6.250.000 chủ gõ.
    expect(await chu.post(`/api/nhan-vien/${lam.id}/chot-luong`, { thang, phat: 6_250_000 })).toEqual({ thuc_nhan: 250_000 });
  });
});

describe('bảng lương và quỹ', () => {
  it('chốt cả bảng: người bị trừ quá lương được liệt kê, những người khác vẫn chốt', async () => {
    const [a, am] = [await nv(), await nv()];
    await cham(a.id, { cong: 1 });
    await chu.put(`/api/nhan-vien/${am.id}/muc`, { muc_luong: 200_000, giam_tru: [{ ten: 'Bảo hiểm', kieu: 'thang', so: 150_000 }] });
    const r = await chu.post('/api/nhan-vien/chot-het', { thang });
    expect(r.bo_qua).toContainEqual({ ma: am.ma, ten: am.ten, ly_do: 'Giảm trừ lớn hơn lương 150.000 đ' });
    expect(r.chot).toBeGreaterThan(0);
    expect((await luong(a.id)).trang_thai).toBe('da_chot');
    expect((await luong(am.id)).trang_thai).toBe('tam_tinh');
  });

  it('ứng tiền, trả lương quá số trong quỹ thì hỏi lại, xác nhận thì ghi đúng một phiếu', async () => {
    const quy = async () =>
      (await m.db.q(`select coalesce(sum(case chieu when 'thu' then so_tien else -so_tien end), 0)::bigint as n from phieu_quy where phuong_thuc = 'tien_mat' and chi_nhanh_id = $1`, [m.a]))[0]!.n as number; // biome-ignore format: gọn
    const n = await nv();
    await chu.put(`/api/nhan-vien/${n.id}/muc`, { muc_luong: 300_000_000 });
    await cham(n.id, { cong: 1 });
    const dau = await quy();
    const ung = { khoa_lap: khoa(), so_tien: dau + 1 };
    const r = await chu.thu('POST', `/api/nhan-vien/${n.id}/tam-ung`, ung);
    expect([r.status, r.body.quy_am]).toEqual([409, 1]);
    expect(await quy()).toBe(dau);
    await chu.post(`/api/nhan-vien/${n.id}/tam-ung`, { ...ung, cho_quy_am: true });
    await chu.post(`/api/nhan-vien/${n.id}/tam-ung`, { ...ung, cho_quy_am: true });
    expect(await quy()).toBe(-1);
    await chu.post(`/api/nhan-vien/${n.id}/chot-luong`, { thang });
    const tra = { thang, so_tien: 1000, khoa_lap: khoa() };
    const t = await chu.thu('POST', `/api/nhan-vien/${n.id}/tra-luong`, tra);
    expect([t.status, t.body.quy_am]).toEqual([409, 1001]);
    await chu.post(`/api/nhan-vien/${n.id}/tra-luong`, { ...tra, cho_quy_am: true });
    expect(await quy()).toBe(-1001);
  });
});

describe('lịch sử thao tác viết cho người đọc', () => {
  it('đổi thiết lập ghi tên trên màn, không ghi tên kỹ thuật', async () => {
    await chu.put('/api/thiet-lap', { han_tra_ngay: 45, cho_ban_am: true, ngay_le: [{ ngay: '2026-09-02', ten: 'Quốc khánh', he_so: 3 }] });
    expect(await nhatKy()).toBe(
      'Đổi thiết lập. Cho bán khi hết hàng: tắt thành bật; Nhận trả hàng trong bao nhiêu ngày: 0 thành 45; Ngày lễ: để trống thành Quốc khánh 02/09/2026 hệ số 3',
    );
    // Lưu lại đúng như cũ thì không ghi là đã đổi.
    await chu.put('/api/thiet-lap', { ngay_le: [{ ngay: '2026-09-02', ten: 'Quốc khánh', he_so: 3 }], han_tra_ngay: 50 });
    expect(await nhatKy()).toBe('Đổi thiết lập. Nhận trả hàng trong bao nhiêu ngày: 45 thành 50');
    await chu.put('/api/thiet-lap', { han_tra_ngay: 0, cho_ban_am: false, ngay_le: THIET_LAP_MAC_DINH.ngay_le });
  });

  it('đổi quyền vai trò ghi rõ thêm, bớt; không đổi gì thì không ghi; không cho trùng tên', async () => {
    const { ma } = await chu.post('/api/vai-tro', { ten: 'Phụ quầy', tu: null });
    await chu.put(`/api/vai-tro/${ma}`, { quyen: ['ban.tao', 'ban.no'] });
    await chu.put(`/api/vai-tro/${ma}`, { quyen: ['ban.tao', 'gia_von.xem'] });
    const cau = 'Đổi quyền vai trò Phụ quầy: thêm Xem giá vốn, lợi nhuận; bớt Cho khách nợ';
    expect(await nhatKy()).toBe(cau);
    const dem = async () => (await chu.get('/api/nhat-ky?co=1')).tong_so;
    const truoc = await dem();
    await chu.put(`/api/vai-tro/${ma}`, { quyen: ['ban.tao', 'gia_von.xem'] });
    expect(await dem()).toBe(truoc);
    expect((await chu.thu('POST', '/api/vai-tro', { ten: ' phụ  QUẦY', tu: null })).status).toBe(409);
    expect((await chu.thu('PUT', '/api/vai-tro/kho', { ten: 'Phụ quầy' })).status).toBe(409);
    expect((await chu.thu('PUT', `/api/vai-tro/${ma}`, { ten: 'Phụ Quầy' })).status).toBe(200);
    const hai = await Promise.all([1, 2, 3].map(() => chu.thu('POST', '/api/vai-tro', { ten: 'Ca đêm', tu: null })));
    expect(hai.map((r) => r.status).sort()).toEqual([200, 409, 409]);
  });

  it('thêm khách hiện kèm tên lấy từ hồ sơ, nên xóa dữ liệu cá nhân thì tên cũng mất khỏi lịch sử', async () => {
    const k = await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Đặng Thị Ngọc $& Ánh' });
    expect(await nhatKy()).toBe(`Thêm khách hàng ${k.ma} Đặng Thị Ngọc $& Ánh`);
    const tim = async (q: string) => (await chu.get(`/api/nhat-ky?q=${encodeURIComponent(q)}`)).dong.map((d: { mo_ta: string }) => d.mo_ta);
    expect(await tim('dang thi ngoc')).toEqual([`Thêm khách hàng ${k.ma} Đặng Thị Ngọc $& Ánh`]);
    await chu.post(`/api/doi-tac/${k.id}/xoa-du-lieu`);
    expect(await tim('dang thi ngoc')).toEqual([]);
    expect(await tim(`them khach ${k.ma}`)).toEqual([`Thêm khách hàng ${k.ma} Khách đã xóa`]);
    expect((await m.db.q(`select 1 from nhat_ky where mo_ta like '%Ngọc%'`)).length).toBe(0);
  });

  it('gõ không dấu cũng tìm ra, kể cả chữ Đ hoa', async () => {
    for (const ngay_le of [[{ ngay: '2026-05-01', ten: 'Lao động', he_so: 3 }], THIET_LAP_MAC_DINH.ngay_le])
      await chu.put('/api/thiet-lap', { ngay_le });
    await chu.put(`/api/chi-nhanh/${m.b}/khoa-so`, { den_ngay: lui(40) });
    await chu.put(`/api/chi-nhanh/${m.b}/khoa-so`, { den_ngay: null });
    const q = async (s: string) => (await chu.get(`/api/nhat-ky?q=${encodeURIComponent(s)}`)).dong[0]?.mo_ta;
    expect(await q('mo khoa so hai')).toContain('Mở khóa sổ Hai');
    expect(await q('Mở khóa SỔ')).toContain('Mở khóa sổ Hai');
    expect(await q('doi thiet lap ngay le')).toContain('Đổi thiết lập');
    expect(await q('100%')).toBeUndefined();
  });
});

it('phiếu kho in giấy cuộn không có chữ nào về tiền; hóa đơn vẫn in giảm giá', async () => {
  const h = await taoHang(chu, 'In thử', { gia_ban: 65_000, ton_dau: 10 });
  const { id } = await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 65_000, giam_gia: 10_000 }], thanh_toan: tm(120_000) }); // biome-ignore format: gọn
  const hd = await chu.get(`/api/chung-tu/${id}`);
  const tl = { ...THIET_LAP_MAC_DINH, ten_cua_hang: 'Thử' };
  for (const kho of ['K80', 'K58'] as const) {
    const mau = { kho, co_chu: 12, tieu_de: '', dau: '', cuoi: '', hien: ['don_gia', 'giam_gia'] as never[] };
    expect(mauIn(hd, tl, { mau })).toContain('− 10.000');
    for (const loai of ['KK', 'CH', 'XH', 'SX']) expect(mauIn({ ...hd, loai }, tl, { mau })).not.toMatch(/10\.000|65\.000/);
  }
});

it('màn phiên bản không còn dấu định dạng và tên tệp', () => {
  const chuDai = nhatKyThayDoi()
    .flatMap((b) => b.dong)
    .join('\n');
  expect(chuDai.length).toBeGreaterThan(200);
  expect(chuDai).not.toMatch(/\*\*|`|\.md\b/);
  expect(chuDai).not.toContain('Cách cài:');
});
