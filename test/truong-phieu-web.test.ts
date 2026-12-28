// Phần tính trên màn lập phiếu: ghép tệp Excel kiểm kho, khoản chi phí, giá trước và sau thuế.
import { describe, expect, it } from 'vitest';
import type { HangCuaPhieu, KhoanPhu } from '../shared/kieu.ts';
import { themThue } from '../shared/tinh.ts';
import { congKhoan, lechDong, tinhKhoan, truocThue, tuDanhMuc, tuHang } from '../web/src/trang/dong-phieu.ts';
import { docDong, ghepHang } from '../web/src/trang/kiem-excel.ts';

const hang = (o: Partial<HangCuaPhieu>): HangCuaPhieu => ({
  don_vi_id: 'dv1',
  hang_hoa_id: 'h1',
  ma: 'SP01',
  ten: 'Phân thử',
  ma_vach: null,
  loai: 'hang',
  theo_doi: 'khong',
  co_anh: false,
  anh_ban: 0,
  don_vi: 'kg',
  quy_doi: '1',
  don_vi_goc: 'kg',
  la_goc: true,
  gia_ban: 1000,
  thue: '',
  thuong_hieu: '',
  ton: '100',
  dat_khach: '0',
  dat_ncc: '0',
  ...o,
});
const DS = [
  hang({}),
  hang({ don_vi_id: 'dv2', ma_vach: '893001', don_vi: 'Bao', quy_doi: '50', la_goc: false }),
  hang({ don_vi_id: 'dv3', hang_hoa_id: 'h2', ma: 'SP02', ten: 'Thuốc thử', ma_vach: '893002' }),
  hang({ don_vi_id: 'dv4', hang_hoa_id: 'h3', ma: 'DV01', ten: 'Công chở', loai: 'dich_vu' }),
];
const DAU = ['Mã hàng', 'Mã vạch', 'Số đếm'];

describe('Thêm hàng từ Excel vào phiếu kiểm kho', () => {
  it('mã hàng ra đơn vị cơ bản, mã vạch ra đúng đơn vị của mã', () => {
    const r = ghepHang(docDong([DAU, ['sp02', null, 7], [null, 893001, '1,5']]), DS);
    expect(r.loi).toEqual([]);
    expect(r.duoc.map((d) => [d.dv, d.sl, d.donVi])).toEqual([
      ['dv3', 7, 'kg'],
      ['dv2', 1.5, 'Bao'],
    ]);
    expect(lechDong(r.duoc[1]!)).toBe(-0.5);
  });
  it('dòng sai báo đúng số dòng trong tệp, dòng đúng vẫn vào', () => {
    const r = ghepHang(
      docDong([
        DAU,
        ['SP01', '', 0],
        ['', '893001', 2],
        ['LA', '', 1],
        [null, null, null],
        ['SP02', '', '1.500'],
        ['DV01', '', 1],
        ['', '', 4],
        ['SP02', '', -1],
        ['SP02', '', 1.2345],
      ]),
      DS,
    );
    expect(r.duoc.map((d) => [d.ma, d.sl])).toEqual([['SP01', 0]]);
    expect(r.loi.map((x) => x.so)).toEqual([3, 4, 6, 7, 8, 9, 10]);
    expect(r.loi[0]!.loi).toContain('đã có ở dòng 2');
    expect(r.loi[1]!.loi).toContain('Không có hàng');
    expect(r.loi[3]!.loi).toContain('dịch vụ');
  });
  it('thiếu cột hoặc tệp rỗng thì báo ngay', () => {
    expect(() =>
      docDong([
        ['Tên hàng', 'Số đếm'],
        ['a', 1],
      ]),
    ).toThrow('Mã hàng');
    expect(() => docDong([DAU])).toThrow('không có dòng');
  });
});

describe('Khoản chi phí và thuế đầu vào trên phiếu nhập', () => {
  const k = (o: Partial<KhoanPhu>): KhoanPhu => ({
    id: 'k',
    loai: 'chi_phi_ncc',
    ma: '',
    ten: 'Phí xe',
    kieu: 'tien',
    muc: '50000',
    tu_dong: false,
    hoat_dong: true,
    ...o,
  });
  it('khoản phần trăm đi theo tiền hàng, tổng từng loại cộng riêng', () => {
    const ds = tinhKhoan(
      [tuDanhMuc(k({})), tuDanhMuc(k({ ten: 'Bảo hiểm', kieu: 'phan_tram', muc: '1.50' })), tuDanhMuc(k({ loai: 'chi_phi_khac', muc: '30000.00' }))],
      1_000_001,
    );
    expect(ds.map((x) => x.so_tien)).toEqual([50_000, 15_000, 30_000]);
    expect(ds.every((x) => !('pt' in x))).toBe(true);
    expect(congKhoan(ds, 'chi_phi_ncc', 9)).toBe(65_000);
    expect(congKhoan([], 'chi_phi_ncc', 9)).toBe(9);
  });
  it('giá đã gồm thuế gõ vào thì suy ra giá chưa thuế, đi vòng lại vẫn đúng', () => {
    for (const thue of ['', 'KCT', '0', '5', '8', '10'])
      for (const gia of [0, 1, 999, 13_800, 1_234_567]) expect(truocThue(themThue(gia, thue), thue)).toBe(gia);
    expect(tuHang(hang({})).thue).toBe('');
  });
});
