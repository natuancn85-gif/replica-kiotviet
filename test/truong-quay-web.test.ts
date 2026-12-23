// Phần tính ở quầy bán: thêm hàng vào giỏ, khoản thu khác, cân nặng, đặt quá tồn, tệp Excel, chữ in ra hóa đơn.
import { describe, expect, it, vi } from 'vitest';
import type { GiaoCuaPhieu, HangTim } from '../shared/kieu.ts';
import type { Toi } from '../web/src/api.ts';
import { diaChiDu, GIAO_TRONG, type Giao, guiGiao, guiGiaoDat, oNgayGio, taGoi, tuGiao, tuGiaoDat, tuNgayGio } from '../web/src/giao.ts';
import { mauIn, type PhieuIn } from '../web/src/in.ts';
import { docBan, ghepBan } from '../web/src/trang/ban-excel.ts';
import { type DongGio, type DonVi, type HoaDon, moi, nangGio, quaConDat, themDong, tinh } from '../web/src/trang/gio-hang.ts';
import { datCua, thuocTinhCua } from '../web/src/trang/VeHangBan.tsx';

// Tệp web đọc localStorage ngay lúc nạp, nên phải có trước khi import.
vi.hoisted(() => {
  globalThis.localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } as never;
});

const hang = (o: Partial<HangTim> = {}): HangTim => ({
  don_vi_id: 'dv1',
  hang_hoa_id: 'h1',
  nhom_id: null,
  ma: 'SP01',
  ten: 'Phân thử',
  loai: 'hang',
  theo_doi: 'khong',
  san_xuat: false,
  bao_hanh: 0,
  thue: '',
  co_anh: false,
  don_vi: 'kg',
  don_vi_goc: 'kg',
  quy_doi: '1',
  la_goc: true,
  gia_ban: 1000,
  ma_vach: null,
  ton: '100',
  thuoc_tinh: [],
  mau_ghi_chu: '',
  tich_diem: true,
  ban_duoc: true,
  dat_khach: '0',
  dat_ncc: '0',
  lo: null,
  trung_ma: false,
  tong_so: 1,
  ...o,
});
const gon = (ds: DongGio[]) => ds.map((d) => [d.dv, d.sl, d.gia, d.giam, d.ghiChu]);
const hd = (o: Partial<HoaDon> = {}): HoaDon => ({ ...moi(1), dong: themDong([], hang({ gia_ban: 100_000 })), ...o });

describe('thêm hàng vào giỏ', () => {
  it('quét lại cùng món thì cộng số lượng; mẫu ghi chú tự điền không làm tách dòng', () => {
    const h = hang({ mau_ghi_chu: 'Dặn khách để nơi khô' });
    const mot = themDong([], h);
    expect(gon(mot)).toEqual([['dv1', 1, 1000, 0, 'Dặn khách để nơi khô']]);
    expect(gon(themDong(mot, h, { sl: 0.2 }))).toEqual([['dv1', 1.2, 1000, 0, 'Dặn khách để nơi khô']]);
    expect(gon(themDong(themDong([], h, { sl: 0.1 }), h, { sl: 0.2 }))[0]![1]).toBe(0.3);
  });
  it('người bán đã sửa ghi chú, sửa giá, giảm giá thì lần quét sau ra dòng mới', () => {
    const h = hang({ mau_ghi_chu: 'Mẫu' });
    for (const o of [{ ghiChu: 'Khác' }, { ghiChu: '' }, { suaGia: true }, { giam: 5 }, { dongDat: { id: 'a', sl: 1, giam: 0 } }])
      expect(themDong([{ ...themDong([], h)[0]!, ...o }], h)).toHaveLength(2);
  });
  it('dòng Excel có giá, giảm giá, ghi chú riêng thì đứng riêng và được coi là đã sửa tay', () => {
    const r = themDong(themDong([], hang()), hang(), { sl: 2, gia: 900, giam: 100, ghiChu: 'Hàng xả' });
    expect(gon(r)).toEqual([
      ['dv1', 1, 1000, 0, ''],
      ['dv1', 2, 900, 100, 'Hàng xả'],
    ]);
    expect(r[1]).toMatchObject({ suaGia: true, giamTay: true });
    expect(gon(themDong(themDong([], hang()), hang(), { sl: 2, gia: 1000 }))).toEqual([['dv1', 3, 1000, 0, '']]);
  });
});

describe('khoản thu khác', () => {
  const TU_DONG = [
    { ten: 'Bốc vác', loai: 'thu_khac' as const, so_tien: 5000 },
    { ten: 'Phí dịch vụ', loai: 'thu_khac' as const, so_tien: 0, pt: 1.5 },
  ];
  it('hóa đơn mới tự có khoản đặt sẵn; phần trăm tính trên tiền hàng sau giảm rồi làm tròn đồng', () => {
    const r = tinh(hd({ giam: 9999, giamTay: true }), [], [], 0, TU_DONG);
    expect(r.khoan).toEqual([
      { ten: 'Bốc vác', loai: 'thu_khac', so_tien: 5000 },
      { ten: 'Phí dịch vụ', loai: 'thu_khac', so_tien: 1350 },
    ]);
    expect([r.thuKhac, r.tong]).toEqual([6350, 90_001 + 6350]);
  });
  it('gõ thẳng số, bỏ hết khoản, hoặc giỏ trống thì không tự thêm; không có danh mục thì y như cũ', () => {
    expect(tinh(hd({ thuKhac: 7000 }), [], [], 0, TU_DONG)).toMatchObject({ khoan: [], thuKhac: 7000, tong: 107_000 });
    expect(tinh(hd({ khoan: [] }), [], [], 0, TU_DONG)).toMatchObject({ khoan: [], thuKhac: 0, tong: 100_000 });
    expect(tinh(moi(1), [], [], 0, TU_DONG)).toMatchObject({ khoan: [], thuKhac: 0, tong: 0 });
    expect(tinh(hd(), [], [], 0)).toMatchObject({ khoan: [], thuKhac: 0, tong: 100_000 });
  });
});

describe('cân nặng và đặt quá tồn', () => {
  const dv = (o: Partial<DonVi>): DonVi => ({
    don_vi_id: 'dv1',
    hang_hoa_id: 'h1',
    don_vi: 'kg',
    quy_doi: '1',
    gia_ban: 0,
    ton: '10',
    nhom_id: null,
    ...o,
  });
  const gio = [...themDong([], hang(), { sl: 0.3 }), ...themDong([], hang({ don_vi_id: 'dv2', quy_doi: '50', don_vi: 'Bao' }), { sl: 2 })];
  it('cộng cân nặng theo đơn vị cơ bản, hàng chưa ghi cân nặng tính là 0', () => {
    expect(nangGio(gio, [dv({ trong_luong: '100.1' }), dv({ don_vi_id: 'dv2', quy_doi: '50', trong_luong: '100.1' })])).toBe(10_040.03);
    expect(nangGio(gio, [])).toBe(0);
  });
  it('số còn đặt được là tồn trừ phần khách khác đã đặt, gộp mọi dòng cùng hàng; dịch vụ không tính', () => {
    expect(quaConDat(gio, [dv({ ton: '110', dat_khach: '9.7' })])).toEqual([]);
    expect(quaConDat(gio, [dv({ ton: '110', dat_khach: '9.8' })])).toEqual([{ ten: 'Phân thử', con: 100.2, goc: 'kg' }]);
    expect(quaConDat(gio, [dv({ ton: '1', dat_khach: '5' })])[0]!.con).toBe(0);
    expect(quaConDat(gio, [dv({ ton: '0', loai: 'dich_vu' })])).toEqual([]);
  });
});

describe('đưa hàng vào giỏ từ Excel', () => {
  const DAU = ['mã hàng', 'Mã vạch', 'Số lượng', 'Đơn giá', 'Giảm giá', 'Ghi chú'];
  const DS = [
    hang(),
    hang({ don_vi_id: 'dv2', ma_vach: '893001', don_vi: 'Bao', quy_doi: '50', la_goc: false, gia_ban: 45_000 }),
    hang({ don_vi_id: 'dv3', hang_hoa_id: 'h3', ma: 'SP03', ten: 'Hàng tắt', ban_duoc: false }),
  ];
  it('mã hàng ra đơn vị cơ bản, mã vạch ra đúng đơn vị; ô trống lấy giá đang bán', () => {
    const r = ghepBan(docBan([DAU, ['sp01', null, '1,5'], [], [null, 893001, 2, '40.000', 1000, ' Giao trước ']]), DS, true);
    expect(r.loi).toEqual([]);
    expect(r.duoc.map((x) => [x.r.don_vi, x.sl, x.gia, x.giam, x.ghiChu])).toEqual([
      ['kg', 1.5, undefined, undefined, undefined],
      ['Bao', 2, 40_000, 1000, 'Giao trước'],
    ]);
  });
  it('dòng sai được liệt kê kèm số dòng và lý do', () => {
    const r = ghepBan(
      docBan([DAU, ['XX', '', 1], ['', '99', 1], ['', '', 1], ['SP03', '', 1], ['SP01', '', 0], ['SP01', '', 1, 'abc'], ['SP01', '', 1, '', -5], ['SP01', '', 1, '', 1001], ['SP01', '', 1, 1.5]]), // biome-ignore format: gọn
      DS,
      true,
    );
    expect(r.duoc).toEqual([]);
    expect(r.loi.map((x) => x.so)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(r.loi.map((x) => x.loi)).toEqual([
      'Không có hàng đang bán nào mang mã này',
      'Không có hàng đang bán nào mang mã vạch này',
      'Chưa có mã hàng hoặc mã vạch',
      'Hàng tắt không bán ở quầy này theo kg',
      'Số lượng phải là số lớn hơn 0, tối đa 3 số lẻ',
      'Đơn giá phải là số nguyên từ 0 trở lên',
      'Giảm giá phải là số nguyên từ 0 trở lên',
      'Giảm giá lớn hơn tiền của dòng',
      'Đơn giá phải là số nguyên từ 0 trở lên',
    ]);
  });
  it('không có quyền giảm giá: đổi giá, giảm giá bị từ chối, giá đúng bằng giá đang bán thì được', () => {
    const r = ghepBan(docBan([DAU, ['SP01', '', 1, 900], ['SP01', '', 1, '', 10], ['SP01', '', 1, 1000, 0]]), DS, false);
    expect(r.loi.map((x) => x.so)).toEqual([2, 3]);
    expect(r.duoc).toHaveLength(1);
  });
  it('file thiếu cột, trống, quá dài thì báo', () => {
    expect(() => docBan([['Tên', 'Số lượng'], ['a', 1]])).toThrow(/Mã hàng/); // biome-ignore format: gọn
    expect(() => docBan([DAU])).toThrow(/không có dòng/);
    expect(() => docBan([DAU, ...Array.from({ length: 1001 }, () => ['SP01', '', 1])])).toThrow(/1\.000/);
  });
});

describe('gợi ý hàng', () => {
  it('chỉ hiện số đặt khác 0, quy về đơn vị đang bán', () => {
    expect(datCua(hang())).toEqual([]);
    expect(datCua(hang({ dat_khach: '100', dat_ncc: '75', quy_doi: '50' }))).toEqual(['Khách đặt 2', 'Đặt nhà cung cấp 1,5']);
    expect(thuocTinhCua(hang({ thuoc_tinh: [{ ten: 'Màu', gia_tri: 'Đỏ' }, { ten: 'Cỡ', gia_tri: 'L' }] }))).toBe('Màu Đỏ, Cỡ L'); // biome-ignore format: gọn
  });
});

describe('giao hàng', () => {
  it('nháp cũ thiếu ô vẫn gửi đủ; cân nặng để trống thì lấy theo giỏ', () => {
    const { khu_vuc: _, trong_luong: __, dich_vu: ___, nguoi_giao_id: ____, ...cu } = { ...GIAO_TRONG, nguoi_nhan: 'A', dia_chi: 'B' };
    const g = guiGiao(cu as Giao, 0, 250.5);
    expect(g).toMatchObject({
      khu_vuc: '',
      dich_vu: 'thuong',
      nguoi_giao_id: null,
      trong_luong: 250.5,
      doi_tac_id: null,
      hen_giao: null,
      thu_ho: false,
    });
    expect(g).not.toHaveProperty('ten');
    expect(guiGiao({ ...GIAO_TRONG, trong_luong: 0 }, 5, 250).trong_luong).toBe(0);
  });
  it('mở lại hóa đơn cũ giữ đúng từng ô', () => {
    const luu = { doi_tac_id: null, nguoi_nhan: 'A', sdt: '', dia_chi: 'B', phi: 0, thu_ho: 0, hen_giao: null, ma_van_don: '', ghi_chu: '', khu_vuc: 'Huế', phuong_xa: 'P1', trong_luong: '0.000', dai: '1.5', rong: '0.0', cao: '0.0', khai_gia: 9, dich_vu: 'nhanh', nguoi_giao_id: 'n' } as unknown as GiaoCuaPhieu; // biome-ignore format: gọn
    expect(tuGiao(luu)).toMatchObject({
      khu_vuc: 'Huế',
      phuong_xa: 'P1',
      trong_luong: null,
      dai: 1.5,
      khai_gia: 9,
      dich_vu: 'nhanh',
      nguoi_giao_id: 'n',
    });
    expect(tuGiao({ ...luu, trong_luong: '12.500' }).trong_luong).toBe(12.5);
  });
  it('đơn đặt chỉ gửi ô đã điền; không điền gì thì không ghi nơi giao', () => {
    expect(guiGiaoDat(GIAO_TRONG)).toBeNull();
    const noi = { nguoi_nhan: '', sdt: '', dia_chi: '', khu_vuc: '', phuong_xa: '' };
    expect(guiGiaoDat({ ...GIAO_TRONG, dai: 5, dich_vu: 'nhanh' })).toEqual({ ...noi, dai: 5, dich_vu: 'nhanh' });
    expect(tuGiaoDat({ ...noi, doi_tac: 'Xe A', doi_tac_id: 'b' })).toEqual({ ...noi, ten: 'Xe A', doi_tac_id: 'b', nguoi_giao_id: '' });
  });
  it('địa chỉ không lặp phường, tỉnh đã có sẵn trong ô địa chỉ; ô trống không hiện', () => {
    expect(diaChiDu({ dia_chi: 'Số 1', phuong_xa: 'Phường 2', khu_vuc: 'Huế' })).toBe('Số 1, Phường 2, Huế');
    expect(diaChiDu({ dia_chi: 'Số 1, Phường 2, Huế', phuong_xa: 'Phường 2', khu_vuc: 'Huế' })).toBe('Số 1, Phường 2, Huế');
    expect(taGoi({ trong_luong: '0.000', dai: '0.0', dich_vu: 'thuong', khai_gia: 0 })).toEqual([]);
    expect(taGoi({ trong_luong: '1500.000', dai: 30, rong: '20.5', cao: 0, dich_vu: 'nhanh', khai_gia: 1000, nguoi_giao: 'Tí' })).toEqual([
      ['Dịch vụ', 'Giao nhanh'],
      ['Người giao', 'Tí'],
      ['Trọng lượng', '1,5 kg'],
      ['Kích thước', '30 × 20,5 × 0 cm'],
      ['Khai giá', '1.000 đ'],
    ]);
  });
  it('ô ngày giờ luôn theo giờ Việt Nam', () => {
    expect(oNgayGio('2026-01-01T20:30:45.000Z')).toBe('2026-01-02T03:30');
    expect(new Date(tuNgayGio('2026-01-02T03:30')).toISOString()).toBe('2026-01-01T20:30:00.000Z');
    expect(oNgayGio(null)).toBe('');
  });
});

describe('in hóa đơn', () => {
  const tl = { ten_cua_hang: 'Cửa hàng', dia_chi: '', sdt: '', kho_in: 'K80', loi_cam_on: '', in_qr: false } as unknown as Toi['thiet_lap'];
  const p: PhieuIn = {
    loai: 'HD',
    ma: 'HD1',
    nguoi_tao: 'A',
    ghi_chu: '',
    tien_hang: 1000,
    giam_gia: 0,
    phu_phi: 700,
    tong: 1700,
    da_tra: 1700,
    dong: [],
  };
  it('in tên từng khoản thu khác; không tách khoản thì vẫn một dòng Thu khác', () => {
    const khoan_phu = [{ ten: 'Phí <chở>', so_tien: 500, loai: 'thu_khac' as const }, { ten: 'Bốc vác', so_tien: 200, loai: 'thu_khac' as const }]; // biome-ignore format: gọn
    const r = mauIn({ ...p, khoan_phu }, tl);
    expect(r).toContain('Phí &#60;chở&#62;</td><td class="p">500');
    expect(r).toContain('Bốc vác</td><td class="p">200');
    expect(r).not.toContain('Thu khác');
    expect(mauIn({ ...p, khoan_phu: [] }, tl)).toContain('Thu khác</td><td class="p">700');
  });
  it('in nơi giao và gói hàng; đơn đặt in nơi giao ghi trên đơn', () => {
    const noi = { nguoi_nhan: 'Bà Tư', sdt: '0900', dia_chi: 'Số 1', phuong_xa: 'Phường 2', khu_vuc: 'Huế' };
    const r = mauIn(
      { ...p, giao: { ...noi, thu_ho: 0, trong_luong: 1200, dich_vu: 'nhanh', nguoi_giao: 'Tí', khai_gia: 5000, dai: 1, rong: 2, cao: 3 } },
      tl,
    );
    for (const x of ['Số 1, Phường 2, Huế', 'Dịch vụ: Giao nhanh', 'Người giao: Tí', 'Trọng lượng: 1,2 kg', 'Kích thước: 1 × 2 × 3 cm', 'Khai giá: 5.000 đ']) expect(r).toContain(x); // biome-ignore format: gọn
    expect(mauIn({ ...p, loai: 'DH', giao_dat: noi }, tl)).toContain('Giao đến: Bà Tư 0900<br>Số 1, Phường 2, Huế');
    const don = mauIn({ ...p, loai: 'DH', giao_dat: { ...noi, doi_tac: 'Xe A', ma_van_don: 'V1', trong_luong: 1200 } }, tl);
    for (const x of ['Bên giao: Xe A, vận đơn V1', 'Trọng lượng: 1,2 kg']) expect(don).toContain(x);
    expect(mauIn({ ...p, loai: 'DH', giao_dat: { ...noi, dia_chi: '', phuong_xa: '', khu_vuc: '' } }, tl)).not.toContain('Giao đến');
  });
});
