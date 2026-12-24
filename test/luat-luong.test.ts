// 7.11: từng nhánh của luật chấm công, hoa hồng, lương. Số tính tay.
import { describe, expect, it } from 'vitest';
import { type LanCham, type MucLuong, tinhCong, tinhHoaHong, tinhLuong } from '../shared/cong.ts';

const N = { muon_tu: 5, som_tu: 5, them_tu: 30, gio_chuan: 8 };
const CA = { bat_dau: '08:00', ket_thuc: '17:00', cong: 1 };
const DEM = { bat_dau: '22:00', ket_thuc: '06:00', cong: '1.5' };
const kq = (phut_lam: number, phut_muon = 0, phut_som = 0, phut_them = 0, cong = 1) => ({ cong, phut_lam, phut_muon, phut_som, phut_them });

describe('chấm công', () => {
  it('nghỉ, phép, không ghi giờ', () => {
    expect(tinhCong('nghi', CA, '08:00', '17:00', N)).toEqual(kq(0, 0, 0, 0, 0));
    expect(tinhCong('phep', CA, null, null, N)).toEqual(kq(540));
    expect(tinhCong('phep', DEM, null, null, N)).toEqual(kq(480, 0, 0, 0, 1.5));
    expect(tinhCong('phep', null, '08:00', '20:00', N)).toEqual(kq(480));
    expect(tinhCong('lam', CA, null, null, N)).toEqual(kq(540));
    expect(tinhCong('lam', null, '08:00', null, N)).toEqual(kq(480));
    expect(tinhCong('lam', null, null, '17:00', N)).toEqual(kq(480));
  });
  it('theo ngày, không có ca: quá giờ chuẩn từ ngưỡng trở lên mới là làm thêm', () => {
    expect(tinhCong('lam', null, '08:00', '15:30', N)).toEqual(kq(450));
    expect(tinhCong('lam', null, '08:00', '16:29', N)).toEqual(kq(480));
    expect(tinhCong('lam', null, '08:00', '16:30', N)).toEqual(kq(480, 0, 0, 30));
    expect(tinhCong('lam', null, '22:00', '07:00', N)).toEqual(kq(480, 0, 0, 60));
    expect(tinhCong('lam', null, '08:00', '16:00', { ...N, them_tu: 0 })).toEqual(kq(480));
  });
  it('theo ca: muộn, sớm phải quá ngưỡng; làm thêm từ ngưỡng', () => {
    expect(tinhCong('lam', CA, '08:05', '16:55', N)).toEqual(kq(530));
    expect(tinhCong('lam', CA, '08:06', '16:54', N)).toEqual(kq(528, 6, 6));
    expect(tinhCong('lam', CA, '07:00', '17:29', N)).toEqual(kq(540));
    expect(tinhCong('lam', CA, '08:00', '17:30', N)).toEqual(kq(540, 0, 0, 30));
    expect(tinhCong('lam', CA, '08:00', '17:00', { ...N, them_tu: 0 })).toEqual(kq(540));
    expect(tinhCong('lam', CA, '08:10', null, N)).toEqual(kq(530, 10));
    expect(tinhCong('lam', CA, null, '16:00', N)).toEqual(kq(480, 0, 60));
    // Tới lúc ca đã hết: không có phút nào trong ca, làm thêm chỉ tính từ lúc tới.
    expect(tinhCong('lam', CA, '18:00', '19:00', N)).toEqual(kq(0, 600, 0, 60));
    expect(tinhCong('lam', CA, '17:10', '17:45', N)).toEqual(kq(0, 550, 0, 35));
    expect(tinhCong('lam', CA, '17:10', '17:39', N)).toEqual(kq(0, 550));
    expect(tinhCong('lam', { bat_dau: '08:00', ket_thuc: '12:00', cong: 0.5 }, '13:00', '17:00', N)).toEqual(kq(0, 300, 0, 240, 0.5));
  });
  it('ca qua đêm', () => {
    expect(tinhCong('lam', DEM, '22:00', '06:00', N)).toEqual(kq(480, 0, 0, 0, 1.5));
    expect(tinhCong('lam', DEM, '00:30', '06:00', N)).toEqual(kq(330, 150, 0, 0, 1.5));
    expect(tinhCong('lam', DEM, '21:50', '07:00', N)).toEqual(kq(480, 0, 0, 60, 1.5));
    expect(tinhCong('lam', DEM, '22:00', '23:00', N)).toEqual(kq(60, 0, 420, 0, 1.5));
    expect(tinhCong('lam', { bat_dau: '00:15', ket_thuc: '08:00', cong: 1 }, '23:55', '08:00', N)).toEqual(kq(465));
    expect(tinhCong('lam', { bat_dau: '08:00', ket_thuc: '08:00', cong: 1 }, null, null, N)).toEqual(kq(1440));
  });
});

describe('hoa hồng', () => {
  const ban = (o: object = {}) => ({ doanh_thu: 1000, so_luong: 2, hang_hoa_id: 'A', nhom_id: 'N', ...o });
  it('không có bảng: phần trăm riêng của nhân viên, doanh thu âm thì 0', () => {
    expect(tinhHoaHong([ban(), ban()], null, 5)).toBe(100);
    expect(tinhHoaHong([ban({ doanh_thu: -1000 })], null, 5)).toBe(0);
  });
  it('mức của hàng, rồi nhóm, rồi mức chung', () => {
    const bang = {
      muc_chung: 1,
      dong: [
        { nhom_id: 'N', hang_hoa_id: null, kieu: 'phan_tram' as const, muc: 2 },
        { nhom_id: null, hang_hoa_id: 'A', kieu: 'phan_tram' as const, muc: '3.5' },
        { nhom_id: null, hang_hoa_id: 'C', kieu: 'tien' as const, muc: 700 },
      ],
    };
    expect(tinhHoaHong([ban()], bang, 9)).toBe(35);
    expect(tinhHoaHong([ban({ hang_hoa_id: 'B' })], bang, 9)).toBe(20);
    expect(tinhHoaHong([ban({ hang_hoa_id: 'B', nhom_id: 'M' })], bang, 9)).toBe(10);
    expect(tinhHoaHong([ban({ hang_hoa_id: null, nhom_id: null })], bang, 9)).toBe(10);
    expect(tinhHoaHong([ban({ hang_hoa_id: 'C', so_luong: 1.5 })], bang, 9)).toBe(1050);
    expect(tinhHoaHong([ban(), ban({ hang_hoa_id: 'C' })], bang, 9)).toBe(1435);
    expect(tinhHoaHong([ban({ doanh_thu: -9999 })], bang, 9)).toBe(0);
  });
  it('chỉ làm tròn một lần ở cuối', () => {
    const bang = { muc_chung: 1, dong: [] };
    expect(tinhHoaHong([ban({ doanh_thu: 40 }), ban({ doanh_thu: 40 })], bang, 0)).toBe(1);
    expect(tinhHoaHong([ban({ doanh_thu: 40 })], bang, 0)).toBe(0);
  });
});

describe('lương', () => {
  const muc = (o: Partial<MucLuong> = {}): MucLuong => ({
    loai_luong: 'cong',
    muc_luong: 240_000,
    he_so_them: 150,
    hoa_hong: 0,
    phu_cap: [],
    giam_tru: [],
    thuong_muc: [],
    ...o,
  });
  const cham = (o: Partial<LanCham> = {}): LanCham => ({
    ngay: '2026-01-05',
    loai: 'lam',
    cong: 1,
    phut_lam: 480,
    phut_muon: 0,
    phut_som: 0,
    phut_them: 0,
    ca_id: null,
    ...o,
  });
  const O = { gio_chuan: 8, cong_chuan: 26, ngay_le: [{ ngay: '2026-01-01', he_so: 3 }], noi_tra: true };
  const BA = [cham(), cham({ ngay: '2026-01-01' }), cham({ cong: 0.5, phut_lam: 240 })];
  it('theo công, giờ, ca: ngày lễ nhân hệ số', () => {
    expect(tinhLuong(muc(), BA, 0, O)).toEqual({
      cong: 2.5,
      gio: 20,
      so_ca: 3,
      luong_chinh: 1_080_000,
      lam_them: 0,
      phu_cap: 0,
      thuong_muc: 0,
      giam_tru: 0,
      chi_tiet: [],
      cach_them: null,
    });
    expect(tinhLuong(muc({ loai_luong: 'gio', muc_luong: 30_000 }), BA, 0, O).luong_chinh).toBe(8 * 30_000 + 24 * 30_000 + 4 * 30_000);
    expect(tinhLuong(muc({ loai_luong: 'ca', muc_luong: 200_000 }), BA, 0, O).luong_chinh).toBe(900_000); // 1 + 3 + nửa ca
  });
  it('theo ca: trả theo phần công đã chấm trên công của ca, không quá một ca, làm tròn một lần', () => {
    const tra = (muc_luong: number, ...c: LanCham[]) => tinhLuong(muc({ loai_luong: 'ca', muc_luong }), c, 0, O).luong_chinh;
    expect(tra(200_000, cham({ cong: 0.5, cong_ca: 0.5 }))).toBe(200_000);
    expect(tra(200_000, cham({ cong: 0.5, cong_ca: 1 }))).toBe(100_000);
    expect(tra(300_000, cham({ cong: 0.5, cong_ca: 1.5 }))).toBe(100_000);
    expect(tra(200_000, cham({ cong: 2, cong_ca: 1 }))).toBe(200_000);
    expect(tra(200_000, cham({ cong: 1.5, cong_ca: null }))).toBe(200_000);
    expect(tra(200_000, cham({ cong: 0, cong_ca: 1 }))).toBe(0);
    expect(tra(200_000, cham({ loai: 'phep', ngay: '2026-01-01', cong: 0.5, cong_ca: 1 }))).toBe(100_000);
    expect(tra(200_000, cham({ ngay: '2026-01-01', cong: 0.5, cong_ca: 1 }))).toBe(300_000);
    // Ba lần một phần ba ca là đúng một ca, không hụt đồng nào.
    const motPhanBa = cham({ cong: 0.5, cong_ca: 1.5 });
    expect(tra(100_000, motPhanBa, motPhanBa, motPhanBa)).toBe(100_000);
    expect(tra(100_000, ...Array.from({ length: 31 }, () => motPhanBa))).toBe(1_033_333);
    expect(tra(100_000, motPhanBa, cham({ cong: 0.25, cong_ca: 1 }), cham({ cong_ca: 0.7, cong: 0.35 }))).toBe(108_333);
  });
  it('nghỉ phép ngày lễ không được nhân; ngày nghỉ không tính ca, không tính tiền', () => {
    expect(tinhLuong(muc(), [cham({ ngay: '2026-01-01', loai: 'phep' })], 0, O).luong_chinh).toBe(240_000);
    const nghi = tinhLuong(muc({ loai_luong: 'ca' }), [cham({ loai: 'nghi', cong: 0, phut_lam: 0, phut_muon: 9, phut_them: 60 })], 0, O);
    expect(nghi).toMatchObject({ so_ca: 0, luong_chinh: 0, lam_them: 0, cong: 0 });
  });
  it('lương tháng: đủ công chuẩn là trọn lương, thiếu thì theo tỉ lệ, thừa không cộng', () => {
    const m = muc({ loai_luong: 'thang', muc_luong: 7_800_000 });
    const n = (k: number) => Array.from({ length: k }, () => cham());
    expect(tinhLuong(m, n(26), 0, O).luong_chinh).toBe(7_800_000);
    expect(tinhLuong(m, n(13), 0, O).luong_chinh).toBe(3_900_000);
    expect(tinhLuong(m, n(28), 0, O).luong_chinh).toBe(7_800_000);
    expect(tinhLuong(m, [...n(25), cham({ ngay: '2026-01-01' })], 0, O).luong_chinh).toBe(8_400_000);
    // Không đặt công chuẩn: trả trọn tháng, phần tăng ngày lễ chia cho 26.
    expect(tinhLuong(m, n(3), 0, { ...O, cong_chuan: 0 }).luong_chinh).toBe(7_800_000);
    expect(tinhLuong(m, n(26), 0, { ...O, noi_tra: false }).luong_chinh).toBe(0);
    expect(tinhLuong(m, [cham({ ngay: '2026-01-01' })], 0, { ...O, noi_tra: false }).luong_chinh).toBe(600_000);
  });
  it('làm thêm: quy ra giá một giờ theo từng kiểu lương, nhân hệ số', () => {
    const c = [cham({ phut_them: 60 }), cham({ phut_them: 30 })];
    expect(tinhLuong(muc(), c, 0, O).lam_them).toBe(67_500); // 30.000 đ/giờ × 1,5 giờ × 150%
    expect(tinhLuong(muc({ loai_luong: 'ca' }), c, 0, O).lam_them).toBe(67_500);
    expect(tinhLuong(muc({ loai_luong: 'gio', muc_luong: 20_000 }), c, 0, O).lam_them).toBe(45_000);
    expect(tinhLuong(muc({ loai_luong: 'thang', muc_luong: 6_240_000 }), c, 0, O).lam_them).toBe(67_500);
    // Ngày lễ hệ số 3: 30.000 đ/giờ × (1 giờ × 3 + 0,5 giờ) × 150%.
    const le = [cham({ phut_them: 60, ngay: '2026-01-01' }), cham({ phut_them: 30 })];
    for (const [loai_luong, muc_luong] of [
      ['cong', 240_000],
      ['ca', 240_000],
      ['gio', 30_000],
      ['thang', 6_240_000],
    ] as const)
      expect(tinhLuong(muc({ loai_luong, muc_luong }), le, 0, O).lam_them, loai_luong).toBe(157_500);
  });
  it('làm thêm: ghi lại số phút, tiền một giờ và hệ số để phiếu lương nói rõ', () => {
    const c = [cham({ phut_them: 60, ngay: '2026-01-01' }), cham({ phut_them: 30 }), cham(), cham({ phut_them: 45 })];
    const cach = (m: Partial<MucLuong>, o = O) => tinhLuong(muc(m), c, 0, o).cach_them;
    const phut = [{ phut: 75, he_so_le: 1 }, { phut: 60, he_so_le: 3 }]; // biome-ignore format: gọn
    expect(cach({})).toEqual({ mot_gio: 30_000, he_so_them: 150, gio_chuan: 8, cong_chuan: 26, phut });
    expect(cach({ loai_luong: 'gio', muc_luong: 20_000 })).toMatchObject({ mot_gio: 20_000, phut });
    expect(cach({ loai_luong: 'thang', muc_luong: 10_000_000 })).toMatchObject({ mot_gio: 48_076.92, cong_chuan: 26 });
    expect(cach({ loai_luong: 'thang', muc_luong: 10_000_000 }, { ...O, cong_chuan: 0 })).toMatchObject({ mot_gio: 48_076.92, cong_chuan: 26 });
    // Nghỉ thì không tính giờ làm thêm, nghỉ phép ngày lễ không nhân hệ số.
    const nghi = [cham({ loai: 'nghi', phut_them: 60 }), cham({ loai: 'phep', ngay: '2026-01-01', phut_them: 20 })];
    expect(tinhLuong(muc(), nghi, 0, O).cach_them?.phut).toEqual([{ phut: 20, he_so_le: 1 }]);
    // Tự bấm máy theo phiếu phải ra đúng số tiền.
    const l = tinhLuong(muc(), c, 0, O);
    const k = l.cach_them!;
    expect(k.phut.reduce((a, p) => a + (p.phut / 60) * k.mot_gio * (k.he_so_them / 100) * p.he_so_le, 0)).toBeCloseTo(l.lam_them, 0);
  });
  it('phụ cấp, giảm trừ: theo tháng chỉ ở nơi trả lương; khoản 0 đồng không hiện', () => {
    const m = muc({
      phu_cap: [{ ten: 'Xăng', kieu: 'thang', so: 100_000 }, { ten: 'Cơm', kieu: 'cong', so: 30_000 }, { ten: 'Không', kieu: 'thang', so: 0 }], // biome-ignore format: gọn
      giam_tru: [{ ten: 'Quỹ', kieu: 'thang', so: 50_000 }, { ten: 'Muộn', kieu: 'lan_muon', so: 10_000 }, { ten: 'Phút', kieu: 'phut_muon', so: 1_000 }], // biome-ignore format: gọn
    });
    const c = [cham({ phut_muon: 10 }), cham({ phut_som: 7 }), cham({ cong: 0.5 })];
    expect(tinhLuong(m, c, 0, O)).toMatchObject({
      phu_cap: 175_000,
      giam_tru: 87_000,
      chi_tiet: [{ ten: 'Xăng', so: 100_000 }, { ten: 'Cơm', so: 75_000 }, { ten: 'Quỹ', so: -50_000 }, { ten: 'Muộn', so: -20_000 }, { ten: 'Phút', so: -17_000 }], // biome-ignore format: gọn
    });
    expect(tinhLuong(m, c, 0, { ...O, noi_tra: false })).toMatchObject({ phu_cap: 75_000, giam_tru: 37_000 });
  });
  it('thưởng theo mức doanh thu: lấy mức cao nhất đã đạt', () => {
    const m = muc({ thuong_muc: [{ tu: 0, thuong: 9 }, { tu: 100, thuong: 1 }, { tu: 300, thuong: 3 }, { tu: 200, thuong: 2 }] }); // biome-ignore format: gọn
    expect([99, 100, 250, 300, 999].map((dt) => tinhLuong(m, [], dt, O).thuong_muc)).toEqual([0, 1, 2, 3, 3]);
  });
  it('công và giờ hiện hai số lẻ', () => {
    expect(tinhLuong(muc(), [cham({ cong: 0.335, phut_lam: 100 })], 0, O)).toMatchObject({ cong: 0.34, gio: 1.67 });
  });
});
