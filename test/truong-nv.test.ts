// Trường bổ sung ở Nhân viên, Lịch làm, Bảng lương, Hoa hồng và số người dùng của chi nhánh.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { gomLuot, laiMotDonVi, luongDuKien, type MucLuong } from '../shared/cong.ts';
import type { DuKienLuong, KyLuong, MauLuong, NhanVien } from '../shared/kieu.ts';
import { dung, homNay, khoa, kiemSo, type May, type Nguoi, taoHang } from './giup.ts';

const ANH = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const KIN = {
  cccd: '012345678901',
  so_tai_khoan: '19001234567',
  ngan_hang: 'Vietcombank',
  chu_tai_khoan: 'NGUYEN VAN THU',
};
const CHUNG = {
  ma_cham_cong: 'MC-07',
  ngay_sinh: '1990-05-17',
  gioi_tinh: 'nu',
  dia_chi: 'Số 3 ngõ Thử',
  khu_vuc: 'Hà Nội',
  phuong_xa: 'Phường Thử',
  facebook: 'fb.com/thu',
};
const THANG = homNay().slice(0, 7);

let m: May;
let chu: Nguoi;
let quanly: Nguoi;
let ketoan: Nguoi;
let kia: Nguoi;
const them = async (o: object = {}, n = chu) =>
  (await n.post('/api/nhan-vien', { ten: `Người ${khoa().slice(0, 6)}`, chi_nhanh_id: m.a, ...o })).id as string;
const mot = async (id: string, n = chu): Promise<NhanVien> => (await n.get('/api/nhan-vien')).find((x: NhanVien) => x.id === id);
const sua = async (id: string, o: object, n = chu) => {
  const c = await mot(id);
  return n.thu('PUT', `/api/nhan-vien/${id}`, { ten: c.ten, chi_nhanh_id: c.chi_nhanh_id, chi_nhanh: c.chi_nhanh, ...o });
};
const muc = (id: string, o: object = {}) => chu.put(`/api/nhan-vien/${id}/muc`, { muc_luong: 300_000, loai_luong: 'cong', ...o });
const luong = async (id: string) => (await chu.get(`/api/nhan-vien/luong?thang=${THANG}`)).find((x: { id: string }) => x.id === id);

beforeAll(async () => {
  m = await dung();
  await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'chu'`, [m.b]);
  chu = await m.vao('chu');
  quanly = await m.vao('quanly');
  ketoan = await m.vao('ketoan');
  kia = await m.vao('chu', m.b);
  await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 50_000_000, dien_giai: 'Vốn', hach_toan: false });
});
afterAll(async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).filter((x) => x.lech.length)).toEqual([]);
  await m.don();
});

describe('hồ sơ', () => {
  it('lưu rồi đọc lại đủ mọi ô mới, kể cả ảnh; bỏ trống lại được', async () => {
    const id = await them({ ...CHUNG, ...KIN, anh: ANH, ghi_chu: 'Làm sáng' });
    expect(await mot(id)).toMatchObject({ ...CHUNG, ...KIN, co_anh: true, ghi_chu: 'Làm sáng', no_ung: 0, mau_luong: null });
    expect(await mot(id)).not.toHaveProperty('anh');
    expect((await chu.thu('GET', `/api/nhan-vien/${id}/anh`)).status).toBe(200);
    const trong = { ma_cham_cong: '', ngay_sinh: null, gioi_tinh: '', dia_chi: '', khu_vuc: '', phuong_xa: '', facebook: '', cccd: '', so_tai_khoan: '', ngan_hang: '', chu_tai_khoan: '' }; // biome-ignore format: gọn
    expect((await sua(id, { ...trong, anh: '' })).status).toBe(200);
    expect(await mot(id)).toMatchObject({ ...trong, co_anh: false });
    expect((await chu.thu('GET', `/api/nhan-vien/${id}/anh`)).status).toBe(404);
  });
  it('nơi gọi không gửi ô mới thì hồ sơ giữ nguyên các ô đó', async () => {
    const id = await them({ ...CHUNG, ma_cham_cong: 'GIU', ...KIN, anh: ANH });
    expect((await sua(id, { sdt: '0901' })).status).toBe(200);
    expect(await mot(id)).toMatchObject({ ...CHUNG, ma_cham_cong: 'GIU', ...KIN, co_anh: true, sdt: '0901' });
  });
  it('số tài khoản, căn cước được bỏ dấu cách; giá trị sai bị trả 400', async () => {
    const id = await them({ cccd: '012 345 678 902', so_tai_khoan: '1900 111 222' });
    expect(await mot(id)).toMatchObject({ cccd: '012345678902', so_tai_khoan: '1900111222' });
    for (const o of [
      { cccd: '123' },
      { ngay_sinh: '2999-01-01' },
      { ngay_sinh: 'hôm qua' },
      { gioi_tinh: 'khac' },
      { so_tai_khoan: '12/34' },
      { anh: 'data:image/png;base64,AAAA' },
      { dia_chi: 'x'.repeat(301) },
      { ma_cham_cong: 'x'.repeat(41) },
    ])
      expect((await sua(id, o)).status, JSON.stringify(o).slice(0, 60)).toBe(400);
  });
  it('mã chấm công không trùng trong cả cửa hàng, không phân biệt hoa thường; để trống thì nhiều người được', async () => {
    const id = await them({ ten: 'Chủ mã', ma_cham_cong: 'A12' });
    await them({ ma_cham_cong: '' });
    await them({ ma_cham_cong: '' });
    const r = await chu.thu('POST', '/api/nhan-vien', { ten: 'Trùng', chi_nhanh_id: m.a, ma_cham_cong: 'a12' });
    expect([r.status, r.body.loi]).toEqual([409, 'Mã chấm công a12 đã dùng cho Chủ mã']);
    const o_kia = await kia.thu('POST', '/api/nhan-vien', { ten: 'Trùng', chi_nhanh_id: m.b, ma_cham_cong: 'A12' });
    expect([o_kia.status, o_kia.body.loi]).toEqual([409, 'Mã chấm công A12 đã dùng cho một người ở chi nhánh khác']);
    expect((await sua(id, { ma_cham_cong: 'A12' })).status).toBe(200);
    const hai = await Promise.all([1, 2].map(() => chu.thu('POST', '/api/nhan-vien', { ten: 'Cùng lúc', chi_nhanh_id: m.a, ma_cham_cong: 'CL1' })));
    expect(hai.map((x) => x.status).sort()).toEqual([200, 409]);
  });
  it('người chỉ có quyền chấm công không thấy, không sửa được căn cước, tài khoản, lương, tiền ứng; kế toán xem lương thì thấy', async () => {
    const id = await them({ ...CHUNG, ma_cham_cong: 'Q1', ...KIN });
    await muc(id);
    const thay = await mot(id, quanly);
    expect(thay).toMatchObject({ ...CHUNG, ma_cham_cong: 'Q1' });
    for (const k of [...Object.keys(KIN), 'muc_luong', 'no_ung', 'mau_luong', 'mau_luong_id', 'hoa_hong', 'phu_cap'])
      expect(thay, k).not.toHaveProperty(k);
    expect(JSON.stringify(await quanly.get('/api/nhan-vien'))).not.toMatch(/19001234567|012345678901/);
    expect((await sua(id, { so_tai_khoan: '666' }, quanly)).status).toBe(403);
    expect((await sua(id, { cccd: '' }, quanly)).status).toBe(403);
    expect((await sua(id, { dia_chi: 'Chỗ mới' }, quanly)).status).toBe(200);
    expect(await mot(id, ketoan)).toMatchObject({ ...KIN, dia_chi: 'Chỗ mới' });
    for (const ten of ['thungan', 'thukho']) {
      const x = await m.vao(ten);
      expect((await x.thu('GET', '/api/nhan-vien')).status).toBe(403);
      expect((await x.thu('GET', `/api/nhan-vien/${id}/anh`)).status).toBe(403);
    }
  });
  it('bảng lương không kéo theo căn cước, địa chỉ, ngày sinh, ảnh', async () => {
    const id = await them({ ...CHUNG, ma_cham_cong: 'BL', ...KIN, anh: ANH });
    const l = await luong(id);
    expect(l.so_tai_khoan).toBe(KIN.so_tai_khoan);
    for (const k of ['cccd', 'dia_chi', 'ngay_sinh', 'anh', 'facebook']) expect(l, k).not.toHaveProperty(k);
  });
  it('đổi tài khoản nhận lương có trong nhật ký mà không lộ số; ảnh của người chi nhánh khác không mở được', async () => {
    const id = await them({ ...KIN, anh: ANH });
    await sua(id, { so_tai_khoan: '555666777' });
    const [n] = await m.db.q<{ mo_ta: string }>(`select mo_ta from nhat_ky where viec = 'nhan_vien' order by stt desc limit 1`);
    expect(n!.mo_ta).toContain('đổi tài khoản nhận lương');
    expect(n!.mo_ta).not.toContain('555666777');
    expect((await kia.thu('GET', `/api/nhan-vien/${id}/anh`)).status).toBe(404);
  });
  it('nợ và tạm ứng: đúng số ứng chưa trừ của từng người, riêng từng chi nhánh, chốt lương thì giảm', async () => {
    const [a, b] = [await them({ chi_nhanh: [m.a, m.b] }), await them()];
    await muc(a);
    await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: a, ngay: homNay(), cong: 1 });
    const ung = (id: string, so_tien: number, n = chu) => n.post(`/api/nhan-vien/${id}/tam-ung`, { khoa_lap: khoa(), so_tien, cho_quy_am: true });
    await ung(a, 500_000);
    await ung(b, 70_000);
    await ung(a, 11_000, kia);
    expect([(await mot(a)).no_ung, (await mot(b)).no_ung, (await mot(a, kia)).no_ung]).toEqual([500_000, 70_000, 11_000]);
    await chu.post(`/api/nhan-vien/${a}/chot-luong`, { thang: THANG });
    expect([(await mot(a)).no_ung, (await mot(b)).no_ung, (await mot(a, kia)).no_ung]).toEqual([200_000, 70_000, 11_000]);
  });
});

describe('mẫu lương', () => {
  const MUC = {
    loai_luong: 'ca',
    muc_luong: 250_000,
    he_so_them: 200,
    hoa_hong: 1.5,
    bang_hoa_hong_id: null,
    phu_cap: [{ ten: 'Ăn trưa', kieu: 'cong', so: 20_000 }],
    giam_tru: [{ ten: 'Đi muộn', kieu: 'lan_muon', so: 10_000 }],
    thuong_muc: [{ tu: 10_000_000, thuong: 100_000 }],
  };
  const mauCua = async (id: string, n = chu): Promise<MauLuong> => (await n.get('/api/mau-luong')).find((x: MauLuong) => x.id === id);

  it('thêm, sửa, xóa; tên không trùng; cần quyền xem lương; bảng hoa hồng phải có thật', async () => {
    const { id } = await chu.post('/api/mau-luong', { ten: 'Bán hàng', ghi_chu: 'Ca sáng', muc: MUC });
    expect(await mauCua(id)).toMatchObject({ ten: 'Bán hàng', ghi_chu: 'Ca sáng', muc: MUC, so_nguoi: 0, so_lech: 0, so_noi_khac: 0 });
    expect((await chu.thu('POST', '/api/mau-luong', { ten: 'Bán hàng', muc: MUC })).status).toBe(409);
    expect((await chu.thu('POST', '/api/mau-luong', { ten: '', muc: MUC })).status).toBe(400);
    expect((await chu.thu('POST', '/api/mau-luong', { ten: 'Sai', muc: { ...MUC, bang_hoa_hong_id: khoa() } })).status).toBe(400);
    expect((await quanly.thu('GET', '/api/mau-luong')).status).toBe(403);
    expect((await quanly.thu('POST', '/api/mau-luong', { ten: 'Lén', muc: MUC })).status).toBe(403);
    const hh = await chu.post('/api/hoa-hong', { ten: 'Bảng của mẫu', muc_chung: 1, dong: [] });
    await chu.put(`/api/mau-luong/${id}`, { ten: 'Bán hàng 2', muc: { ...MUC, bang_hoa_hong_id: hh.id } });
    expect(await mauCua(id)).toMatchObject({ ten: 'Bán hàng 2', bang_hoa_hong: 'Bảng của mẫu' });
    expect((await chu.thu('DELETE', `/api/hoa-hong/${hh.id}`)).status).toBe(409);
    expect((await chu.thu('DELETE', `/api/mau-luong/${id}`)).status).toBe(200);
    expect((await chu.thu('DELETE', `/api/hoa-hong/${hh.id}`)).status).toBe(200);
    expect((await chu.thu('PUT', `/api/mau-luong/${id}`, { ten: 'x', muc: MUC })).status).toBe(404);
  });
  it('sửa mẫu không đổi lương của ai; Áp lại mới đổi, chỉ ở chi nhánh này, không đụng người đã nghỉ và lương đã chốt', async () => {
    const { id } = await chu.post('/api/mau-luong', { ten: 'Theo mẫu', muc: MUC });
    const [a, chot, nghi, rieng] = [await them(), await them(), await them(), await them()];
    const b = await them({ chi_nhanh_id: m.b }, kia);
    for (const n of [a, chot, nghi]) await muc(n, { ...MUC, mau_luong_id: id });
    await kia.put(`/api/nhan-vien/${b}/muc`, { ...MUC, mau_luong_id: id });
    await muc(rieng, MUC);
    await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: chot, ngay: homNay(), cong: 1 });
    await chu.post(`/api/nhan-vien/${chot}/chot-luong`, { thang: THANG });
    await sua(nghi, { hoat_dong: false, van_nghi: true });
    expect((await mot(a)).mau_luong).toBe('Theo mẫu');
    expect(await mauCua(id)).toMatchObject({ so_nguoi: 2, so_lech: 0, so_noi_khac: 1 });
    const daChot = await luong(chot);

    await chu.put(`/api/mau-luong/${id}`, { ten: 'Theo mẫu', muc: { ...MUC, muc_luong: 280_000 } });
    expect((await mot(a)).muc_luong).toBe(250_000);
    expect(await mauCua(id)).toMatchObject({ so_nguoi: 2, so_lech: 2 });

    const r = await chu.post(`/api/mau-luong/${id}/ap-lai`);
    expect(r.doi).toHaveLength(2);
    expect((await mot(a)).muc_luong).toBe(280_000);
    expect([(await mot(nghi)).muc_luong, (await mot(rieng)).muc_luong, (await mot(b, kia)).muc_luong]).toEqual([250_000, 250_000, 250_000]);
    expect(await luong(chot)).toMatchObject({ muc_luong: daChot.muc_luong, thuc_nhan: daChot.thuc_nhan, luong_chinh: daChot.luong_chinh });
    expect((await chu.thu('POST', `/api/mau-luong/${id}/ap-lai`, {})).status).toBe(400);
    expect((await quanly.thu('POST', `/api/mau-luong/${id}/ap-lai`, {})).status).toBe(403);
  });
  it('chỉnh riêng thì báo khác mẫu; không gửi mẫu thì giữ, gửi trống thì bỏ; xóa mẫu vẫn giữ lương', async () => {
    const { id } = await chu.post('/api/mau-luong', { ten: 'Sẽ xóa', muc: MUC });
    const a = await them();
    await muc(a, { ...MUC, muc_luong: 260_000, mau_luong_id: id });
    expect(await mauCua(id)).toMatchObject({ so_nguoi: 1, so_lech: 1 });
    await muc(a, MUC);
    expect(await mot(a)).toMatchObject({ mau_luong_id: id, muc_luong: 250_000 });
    expect((await chu.thu('PUT', `/api/nhan-vien/${a}/muc`, { ...MUC, mau_luong_id: khoa() })).status).toBe(400);
    await chu.thu('DELETE', `/api/mau-luong/${id}`);
    expect(await mot(a)).toMatchObject({ mau_luong_id: null, mau_luong: null, muc_luong: 250_000 });
    const { id: k } = await chu.post('/api/mau-luong', { ten: 'Bỏ theo', muc: MUC });
    await muc(a, { ...MUC, mau_luong_id: k });
    await muc(a, { ...MUC, mau_luong_id: null });
    expect((await mot(a)).mau_luong_id).toBeNull();
  });
});

describe('lương dự kiến trên lịch làm', () => {
  it('theo ca đã xếp, đúng bằng lương thật khi làm đủ; khoản theo tháng chỉ tính khi xem trọn tháng', async () => {
    const ca = await chu.post('/api/ca-truc', { ten: 'Dự kiến', bat_dau: '08:00', ket_thuc: '12:00', cong: 0.5 });
    const id = await them();
    await muc(id, { phu_cap: [{ ten: 'Xăng', kieu: 'thang', so: 200_000 }, { ten: 'Ăn', kieu: 'cong', so: 30_000 }] }); // biome-ignore format: gọn
    await chu.post('/api/lich-lam', { nhan_vien: [id], ca_id: ca.id, ngay: ['2025-03-03', '2025-03-04', '2025-03-12'] });
    const xem = async (tu: string, den: string, n = chu): Promise<DuKienLuong> =>
      (await n.get(`/api/lich-lam/du-kien?tu=${tu}&den=${den}`)).find((x: DuKienLuong) => x.nhan_vien_id === id);
    expect(await xem('2025-03-03', '2025-03-09')).toEqual({ nhan_vien_id: id, so_ca: 2, tong: 330_000, con_khoan_thang: true });
    const thang = await xem('2025-03-01', '2025-03-31');
    expect(thang).toEqual({ nhan_vien_id: id, so_ca: 3, tong: 695_000, con_khoan_thang: false });
    await chu.post('/api/nhan-vien/cham-hang-loat', { tu: '2025-03-01', den: '2025-03-31' });
    const that = (await chu.get('/api/nhan-vien/luong?thang=2025-03')).find((x: { id: string }) => x.id === id);
    expect(that.gop).toBe(thang.tong);
    expect((await quanly.thu('GET', '/api/lich-lam/du-kien?tu=2025-03-03&den=2025-03-09')).status).toBe(403);
    expect((await quanly.get('/api/lich-lam?tu=2025-03-03&den=2025-03-09')).lich.length).toBeGreaterThan(0);
    expect((await kia.get('/api/lich-lam/du-kien?tu=2025-03-01&den=2025-03-31')).some((x: DuKienLuong) => x.nhan_vien_id === id)).toBe(false);
    for (const q of ['tu=2025-03-09&den=2025-03-01', 'tu=2025-01-01&den=2025-12-31', 'tu=x&den=y'])
      expect((await chu.thu('GET', `/api/lich-lam/du-kien?${q}`)).status, q).toBe(400);
  });
  it('lương tháng: có công chuẩn thì chia theo công, không có thì tuần không cộng, ngày lễ nhân hệ số', () => {
    const m1: MucLuong = { loai_luong: 'thang', muc_luong: 2_600_000, he_so_them: 150, hoa_hong: 0, phu_cap: [], giam_tru: [], thuong_muc: [] };
    const ca = ['2025-03-03', '2025-03-04'].map((ngay) => ({ ngay, ca_id: 'c', bat_dau: '08:00', ket_thuc: '17:00', cong: 1 }));
    const o = { muon_tu: 5, som_tu: 5, them_tu: 30, gio_chuan: 8, cong_chuan: 26, ngay_le: [], noi_tra: true };
    expect(luongDuKien(m1, ca, o, false)).toEqual({ so_ca: 2, tong: 200_000, con_khoan_thang: false });
    expect(luongDuKien(m1, ca, { ...o, cong_chuan: 0 }, false)).toEqual({ so_ca: 2, tong: 0, con_khoan_thang: true });
    expect(luongDuKien(m1, ca, { ...o, cong_chuan: 0 }, true).tong).toBe(2_600_000);
    expect(luongDuKien(m1, ca, { ...o, noi_tra: false }, true).tong).toBe(0);
    expect(luongDuKien(m1, ca, { ...o, ngay_le: [{ ngay: '2025-03-03', he_so: 3 }] }, false).tong).toBe(400_000);
  });
});

describe('hàng đếm chấm công', () => {
  it('mỗi buổi rơi đúng tình trạng; đã chấm cả ngày hoặc chưa tới ngày thì không là chưa chấm', () => {
    const lich = (ngay: string, ca_id: string) => ({ nhan_vien_id: 'n', ngay, ca_id });
    const k = (ngay: string, o: object = {}) => ({ nhan_vien_id: 'n', ngay, ca_id: 'c' as string | null, loai: 'lam' as const, vao: '08:00', ra: '17:00', phut_muon: 0, phut_som: 0, ...o }); // biome-ignore format: gọn
    const r = gomLuot(
      [lich('01', 'c'), lich('02', 'c'), lich('03', 'c'), lich('04', 'c'), lich('09', 'c')],
      [k('01'), k('02', { ca_id: null }), k('05', { phut_muon: 9, phut_som: 7 }), k('06', { ra: null }), k('07', { loai: 'phep' }), k('08', { vao: null, ra: null })], // biome-ignore format: gọn
      '04',
    );
    expect(Object.fromEntries(r.map((x) => [x.ngay, x.tt]))).toEqual({
      '01': ['dung_gio'],
      '02': ['dung_gio'],
      '05': ['muon', 'som'],
      '06': ['thieu_gio'],
      '07': ['nghi'],
      '08': ['dung_gio'],
      '03': ['chua_cham'],
      '04': ['chua_cham'],
    });
  });
  it('bảng công tháng trả về các buổi của đúng tháng, đúng chi nhánh', async () => {
    const ca = await chu.post('/api/ca-truc', { ten: 'Đếm', bat_dau: '08:00', ket_thuc: '17:00', cong: 1 });
    const id = await them();
    await chu.post('/api/lich-lam', { nhan_vien: [id], ca_id: ca.id, ngay: ['2025-05-05', '2025-05-06', '2025-06-02'] });
    await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: id, ngay: '2025-05-05', ca_id: ca.id, vao: '08:30', ra: '17:00' });
    const xem = async (t: string, n = chu) =>
      (await n.get(`/api/nhan-vien/cham-cong?thang=${t}`)).luot.filter((l: { nhan_vien_id: string }) => l.nhan_vien_id === id);
    expect((await xem('2025-05')).map((l: { ngay: string; tt: string[] }) => [l.ngay, ...l.tt]).sort()).toEqual([
      ['2025-05-05', 'muon'],
      ['2025-05-06', 'chua_cham'],
    ]);
    expect(await xem('2025-06')).toHaveLength(1);
    expect(await xem('2025-05', kia)).toEqual([]);
  });
});

describe('bảng lương theo kỳ', () => {
  it('mã, tên theo tháng và chi nhánh; bỏ chốt vẫn còn vết', async () => {
    const id = await them({ ten: 'Lan tháng 01/2020' });
    await muc(id);
    await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: id, ngay: '2025-02-10', cong: 1 });
    const ky = (n = chu, t = '2025-02'): Promise<KyLuong> => n.get(`/api/nhan-vien/luong/ky?thang=${t}`);
    expect(await ky()).toEqual({ ma: 'BL2025-02-CN1', ten: 'Bảng lương tháng 02/2025, Một', tu: '2025-02-01', den: '2025-02-28', lich_su: [] });
    expect(await ky(kia)).toMatchObject({ ma: 'BL2025-02-CN2', ten: 'Bảng lương tháng 02/2025, Hai' });
    await chu.post(`/api/nhan-vien/${id}/chot-luong`, { thang: '2025-02' });
    await chu.post(`/api/nhan-vien/${id}/bo-chot`, { thang: '2025-02' });
    expect((await ky()).lich_su.map((d) => [d.viec, d.ten, d.nguoi, d.thuc_nhan])).toEqual([
      ['bo_chot', 'Lan tháng 01/2020', 'chu', ''],
      ['chot', 'Lan tháng 01/2020', 'chu', '300.000 đ'],
    ]);
    expect((await ky(chu, '2025-01')).lich_su).toEqual([]);
    expect((await ky(chu, '2020-01')).lich_su).toEqual([]);
    expect((await ky(kia)).lich_su).toEqual([]);
    expect((await quanly.thu('GET', '/api/nhan-vien/luong/ky?thang=2025-02')).status).toBe(403);
  });
  it('cửa hàng một chi nhánh thì mã gọn', async () => {
    const x = await dung();
    await x.db.q(`delete from chi_nhanh where ten = 'Hai'`);
    expect(await (await x.vao('chu')).get('/api/nhan-vien/luong/ky?thang=2026-12')).toMatchObject({
      ma: 'BL2026-12',
      ten: 'Bảng lương tháng 12/2026',
    });
    await x.don();
  });
});

describe('hoa hồng', () => {
  it('giá vốn, giá bán của từng hàng và trung bình nhóm; người không xem giá vốn thì máy chủ không gửi', async () => {
    const nhom = (await chu.post('/api/nhom-hang', { ten: 'Nhóm hoa hồng' })).id;
    const h1 = await taoHang(chu, 'HH một', { gia_ban: 100_000, ton_dau: 10, gia_von_dau: 60_000, nhom_id: nhom });
    await taoHang(chu, 'HH hai', { gia_ban: 50_000, ton_dau: 10, gia_von_dau: 30_000, nhom_id: nhom });
    const { id } = await chu.post('/api/hoa-hong', {
      ten: 'Có giá',
      muc_chung: 0,
      dong: [{ nhom_id: nhom, kieu: 'phan_tram', muc: 10 }, { hang_hoa_id: h1.id, kieu: 'tien', muc: 5000 }], // biome-ignore format: gọn
    });
    const dong = async (n: Nguoi) => {
      const b = (await n.get('/api/hoa-hong')).find((x: { id: string }) => x.id === id);
      return [b.dong.find((d: { nhom_id: string }) => d.nhom_id), b.dong.find((d: { hang_hoa_id: string }) => d.hang_hoa_id)];
    };
    const [n, h] = await dong(chu);
    expect(h).toMatchObject({ ten: 'HH một', ma: h1.ma, don_vi: 'cái' });
    expect(n.gia).toEqual({ gia_ban: 75_000, gia_von: 45_000, so_hang: 2 });
    expect(h.gia).toEqual({ gia_ban: 100_000, gia_von: 60_000, so_hang: 1 });
    expect([laiMotDonVi(75_000, 45_000, n), laiMotDonVi(100_000, 60_000, h)]).toEqual([22_500, 35_000]);
    expect(await chu.get(`/api/hoa-hong/gia?hang=${h1.id}`)).toEqual(h.gia);
    expect(await chu.get(`/api/hoa-hong/gia?nhom=${nhom}`)).toEqual(n.gia);
    expect((await chu.thu('GET', '/api/hoa-hong/gia')).status).toBe(400);

    await m.db.q(`update nguoi_dung set quyen_bot = '{gia_von.xem}' where ten_dang_nhap = 'ketoan'`);
    const x = await m.vao('ketoan');
    expect((await dong(x)).map((d) => d.gia)).toEqual([{ gia_ban: 75_000, so_hang: 2 }, { gia_ban: 100_000, so_hang: 1 }]); // biome-ignore format: gọn
    expect(await x.get(`/api/hoa-hong/gia?hang=${h1.id}`)).not.toHaveProperty('gia_von');
    await m.db.q(`update nguoi_dung set quyen_bot = '{}' where ten_dang_nhap = 'ketoan'`);
  });
});

it('danh sách chi nhánh đếm người dùng đang hoạt động, chỉ người sửa thiết lập thấy', async () => {
  const dem = async (n: Nguoi) => (await n.get('/api/chi-nhanh')).map((c: { so_nguoi_dung?: number }) => c.so_nguoi_dung);
  expect(await dem(chu)).toEqual([6, 1]);
  await m.db.q(`update nguoi_dung set hoat_dong = false where ten_dang_nhap = 'thungan2'`);
  expect(await dem(chu)).toEqual([5, 1]);
  await m.db.q(`update nguoi_dung set hoat_dong = true where ten_dang_nhap = 'thungan2'`);
  expect(await dem(quanly)).toEqual([undefined, undefined]);
});
