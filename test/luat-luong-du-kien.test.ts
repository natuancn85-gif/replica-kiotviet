// 7.11: lương dự kiến theo lịch, hàng đếm chấm công, lãi một đơn vị. Số tính tay, không cần cơ sở dữ liệu.
import { describe, expect, it } from 'vitest';
import { gomLuot, laiMotDonVi, luongDuKien, type MucLuong } from '../shared/cong.ts';

const MUC: MucLuong = { loai_luong: 'cong', muc_luong: 300_000, he_so_them: 150, hoa_hong: 0, phu_cap: [], giam_tru: [], thuong_muc: [] };
const O = { muon_tu: 5, som_tu: 5, them_tu: 30, gio_chuan: 8, cong_chuan: 26, ngay_le: [], noi_tra: true };
const CA = ['2025-03-03', '2025-03-04'].map((ngay) => ({ ngay, ca_id: 'c', bat_dau: '08:00', ket_thuc: '17:00', cong: 1 }));

describe('lương dự kiến', () => {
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
  it('khoản khoán cả tháng chỉ cộng khi xem trọn tháng và ở nơi trả lương; xem một tuần thì báo còn khoản tháng', () => {
    const m: MucLuong = {
      ...MUC,
      phu_cap: [{ ten: 'Xăng', kieu: 'thang', so: 100_000 }, { ten: 'Cơm', kieu: 'cong', so: 30_000 }], // biome-ignore format: gọn
      giam_tru: [{ ten: 'Quỹ', kieu: 'thang', so: 50_000 }, { ten: 'Muộn', kieu: 'lan_muon', so: 10_000 }], // biome-ignore format: gọn
      thuong_muc: [{ tu: 1, thuong: 999 }],
    };
    expect(luongDuKien(m, CA, O, false)).toEqual({ so_ca: 2, tong: 660_000, con_khoan_thang: true });
    expect(luongDuKien(m, CA, O, true)).toEqual({ so_ca: 2, tong: 710_000, con_khoan_thang: false });
    expect(luongDuKien(m, CA, { ...O, noi_tra: false }, false)).toEqual({ so_ca: 2, tong: 660_000, con_khoan_thang: false });
    expect(luongDuKien(m, CA, { ...O, noi_tra: false }, true)).toEqual({ so_ca: 2, tong: 660_000, con_khoan_thang: false });
  });
  it('khoản tháng 0 đồng, lương tháng 0 đồng, khoản theo công thì không tính là còn khoản tháng', () => {
    const con = (o: Partial<MucLuong>, chuan = 26) => luongDuKien({ ...MUC, ...o }, CA, { ...O, cong_chuan: chuan }, false).con_khoan_thang;
    expect(con({ phu_cap: [{ ten: 'Xăng', kieu: 'thang', so: 0 }] })).toBe(false);
    expect(con({ phu_cap: [{ ten: 'Cơm', kieu: 'cong', so: 9 }] })).toBe(false);
    expect(con({ phu_cap: [{ ten: 'Xăng', kieu: 'thang', so: 1 }] })).toBe(true);
    expect(con({ giam_tru: [{ ten: 'Quỹ', kieu: 'thang', so: 1 }] })).toBe(true);
    expect(con({ loai_luong: 'thang', muc_luong: 0 }, 0)).toBe(false);
    expect(con({ loai_luong: 'thang', muc_luong: 1 }, 0)).toBe(true);
    expect(con({ loai_luong: 'thang', muc_luong: 1 })).toBe(false);
    expect(con({}, 0)).toBe(false);
  });
  it('lương khoán tháng xem theo tuần: vẫn cộng phụ cấp theo công, để riêng tiền khoán', () => {
    const m: MucLuong = { ...MUC, loai_luong: 'thang', muc_luong: 2_600_000, phu_cap: [{ ten: 'Cơm', kieu: 'cong', so: 30_000 }] };
    expect(luongDuKien(m, CA, { ...O, cong_chuan: 0 }, false)).toEqual({ so_ca: 2, tong: 60_000, con_khoan_thang: true });
    expect(luongDuKien(m, CA, { ...O, cong_chuan: 0 }, true)).toEqual({ so_ca: 2, tong: 2_660_000, con_khoan_thang: false });
  });
  it('lương ca, lương giờ, ca nửa công; chưa xếp ca nào thì bằng 0', () => {
    const nua = [{ ...CA[0]!, cong: 0.5 }];
    expect(luongDuKien(MUC, nua, O, false).tong).toBe(150_000);
    expect(luongDuKien({ ...MUC, loai_luong: 'ca' }, CA, O, false).tong).toBe(600_000);
    expect(luongDuKien({ ...MUC, loai_luong: 'gio', muc_luong: 20_000 }, CA, O, false).tong).toBe(360_000);
    expect(luongDuKien(MUC, [], O, true)).toEqual({ so_ca: 0, tong: 0, con_khoan_thang: false });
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
  it('mỗi dòng giữ đúng người, ngày, ca; người khác hoặc ca khác vẫn là chưa chấm; tính cả hôm nay', () => {
    const b = (nhan_vien_id: string, ngay: string, ca_id: string | null) => ({ nhan_vien_id, ngay, ca_id });
    const lam = { loai: 'lam' as const, vao: '08:00', ra: '17:00', phut_muon: 0, phut_som: 0 };
    expect(gomLuot([b('x', '03', 'c'), b('y', '03', 'c'), b('x', '03', 'd'), b('x', '05', 'c')], [{ ...b('x', '03', 'c'), ...lam }], '03')).toEqual([
      { ...b('x', '03', 'c'), tt: ['dung_gio'] },
      { ...b('y', '03', 'c'), tt: ['chua_cham'] },
      { ...b('x', '03', 'd'), tt: ['chua_cham'] },
    ]);
    expect(gomLuot([], [{ ...b('x', '03', null), ...lam, vao: null, phut_muon: 5 }], '03')).toEqual([
      { ...b('x', '03', null), tt: ['muon', 'thieu_gio'] },
    ]);
    expect(gomLuot([], [], '03')).toEqual([]);
  });
});

describe('lãi một đơn vị', () => {
  it('giá bán trừ giá vốn trừ hoa hồng, theo phần trăm, số tiền hoặc theo nhóm', () => {
    expect(laiMotDonVi(75_000, 45_000, { hang_hoa_id: 'a', nhom_id: null, kieu: 'phan_tram', muc: 10 })).toBe(22_500);
    expect(laiMotDonVi(100_000, 60_000, { hang_hoa_id: 'a', nhom_id: null, kieu: 'tien', muc: 5_000 })).toBe(35_000);
    expect(laiMotDonVi(100_000, 60_000, { hang_hoa_id: null, nhom_id: 'g', kieu: 'phan_tram', muc: 1 })).toBe(39_000);
  });
});
