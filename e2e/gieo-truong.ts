// Dữ liệu bịa để mọi màn đều có thứ mà mở: mỗi loại phiếu một tờ, hồ sơ điền đủ ô, đủ các đợt khuyến mại và voucher.
import { randomUUID as khoa } from 'node:crypto';
import type { Page } from '@playwright/test';
import { goi, taoHang } from './giup.ts';

/** Ảnh một điểm màu. */
const ANH = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const ngay = (them = 0) => new Date(Date.now() + 7 * 3_600_000 + them * 86_400_000).toISOString().slice(0, 10);

/** `truong.spec.ts` tìm các dòng này ở trang đầu của từng danh sách, nên chúng phải mới nhất: tệp nào chạy trước nó theo tên thì đừng gọi hàm này. */
export async function gieo(page: Page) {
  const lay = <T = any>(url: string) => goi<T>(page, 'get', url);
  const gui = <T = any>(url: string, data: unknown) => goi<T>(page, 'post', url, data);
  const { thiet_lap: cu } = await lay('/api/toi');
  // Bật mọi tính năng để không ô nào bị ẩn vì cửa hàng chưa dùng tới.
  const bat = Object.fromEntries(
    Object.keys(cu)
      .filter((k) => k.startsWith('dung_') || k === 'bat_ca')
      .map((k) => [k, k !== 'bat_ca']),
  );
  await goi(page, 'put', '/api/thiet-lap', { ...cu, ...bat, no_canh_bao_ngay: 30 });
  const [cn, cn2] = await lay<{ id: string }[]>('/api/chi-nhanh');
  const nhom = (await lay<{ id: string }[]>('/api/nhom-hang'))[0]!.id;
  const thuong = {
    thuong_hieu: 'Hiệu A',
    vi_tri: 'Kệ 1',
    nhom_id: nhom,
    // Quầy ghép hai ô này thành chữ "Màu Đỏ".
    thuoc_tinh: [{ ten: 'Màu', gia_tri: 'Đỏ' }],
    trong_luong: 250,
    anh: ANH,
    anh_phu: [ANH],
  };
  const hang = await taoHang(page, { ten: 'Xô nhựa thử trường', ma: 'XOTHU', mau_ghi_chu: 'Kèm nắp', mo_ta: 'Xô mười lít', thue: '8', ...thuong });
  const h = await lay(`/api/hang-hoa/${hang.id}`);
  const combo = await taoHang(page, {
    ten: 'Bộ xô thử trường',
    ma: 'BOTHU',
    loai: 'combo',
    ton_dau: 0,
    gia_von_dau: 0,
    thanh_phan: [{ hang_hoa_id: hang.id, so_luong: 2 }],
  });
  await taoHang(page, { ten: 'Xô ghép thử trường', san_xuat: true, ton_dau: 0, gia_von_dau: 0, thanh_phan: [{ hang_hoa_id: hang.id, so_luong: 1 }] });
  await gui('/api/bang-gia', { ten: 'Giá thử trường' });
  await gui('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'Ngân hàng thử trường', so_tai_khoan: '0011223344' });
  await gui('/api/khoan-phu', { loai: 'thu_khac', ten: 'Phí gói quà', ma: 'GOI', muc: 1000 });
  await gui('/api/khoan-phu', { loai: 'chi_phi_ncc', ten: 'Phí bốc xếp', ma: 'BOC', muc: 1000 });
  await gui('/api/nhom-khach', { ten: 'Khách quen thử', giam: 0 });
  await gui('/api/nhom-ncc', { ten: 'Nguồn gần thử' });
  const khach = await gui('/api/doi-tac', {
    loai: 'khach',
    nhom: 'Khách quen thử',
    ten: 'Khách thử trường',
    ma: 'KHTHU',
    sdt: '0900111222',
    email: 'thu@vi-du.test',
    dia_chi: 'Số 3 đường Mẫu',
    khu_vuc: 'Hà Nội',
    phuong_xa: 'Phường Mẫu',
    ngay_sinh: '1990-02-03',
    gioi_tinh: 'nam',
    dia_chi_khac: [{ ten: 'Kho sau', sdt: '0900111333', dia_chi: 'Ngõ 4', khu_vuc: 'Hà Nội', phuong_xa: '' }],
  });
  const ncc = await gui('/api/doi-tac', { loai: 'ncc', ten: 'Nguồn thử trường', ma: 'NCCTHU', nhom: 'Nguồn gần thử' });
  await gui(`/api/doi-tac/${khach.id}/cung-la`, { ncc_id: ncc.id, tao_moi: false });
  const giao = await gui('/api/doi-tac', { loai: 'giao_hang', ten: 'Xe thử trường' });
  const nv = await gui('/api/nhan-vien', { ten: 'Người làm thử trường', ma: 'NVTHU', chi_nhanh_id: cn!.id });
  await goi(page, 'put', `/api/nhan-vien/${nv.id}/muc`, { muc_luong: 300_000 });
  await goi(page, 'put', '/api/nhan-vien/cham-cong', { nhan_vien_id: nv.id, ngay: ngay(), loai: 'lam', cong: 1 });
  const dong = (o: object = {}) => ({ don_vi_id: h.don_vi_id, so_luong: 1, don_gia: 50_000, ...o });
  const goc = async (id: string) => (await lay(`/api/chung-tu/${id}`)).dong[0].id as string;
  const tm = (so_tien: number) => [{ phuong_thuc: 'tien_mat', so_tien }];
  const noiGiao = { nguoi_nhan: 'Người nhận thử', sdt: '0900111222', dia_chi: 'Số 3 đường Mẫu', khu_vuc: 'Hà Nội', phuong_xa: 'Phường Mẫu' };
  const goi1 = { ...noiGiao, trong_luong: 300, dai: 10, rong: 11, cao: 12, khai_gia: 50_000, dich_vu: 'nhanh', nguoi_giao_id: nv.id, ma_van_don: 'VDTHU', phi: 5000 }; // biome-ignore format: gọn
  const bg = (await lay<{ id: string }[]>('/api/bang-gia'))[0]!.id;
  const dn = await gui('/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: ncc.id, dong: [dong({ don_gia: 33_000, so_luong: 5, thue: '10' })], hen_ngay: ngay(3), ghi_chu: 'Đơn thử' }); // biome-ignore format: gọn
  const pn = await gui('/api/nhap-hang', {
    cho_quy_am: true,
    khoa_lap: khoa(),
    hoan_thanh: true,
    ncc_id: ncc.id,
    dong: [dong({ don_gia: 30_000, so_luong: 5, thue: '10' })],
    so_ngoai: 'HDV01',
    chi_phi: 1000,
    khoan_phu: [{ loai: 'chi_phi_ncc', ten: 'Phí bốc xếp', so_tien: 1000 }],
    ghi_chu: 'Nhập thử',
  });
  const tn = await gui('/api/tra-nhap', { khoa_lap: khoa(), phieu_nhap_id: pn.id, dong: [{ dong_goc_id: await goc(pn.id), so_luong: 1 }] });
  const dh = await gui('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: khach.id, dong: [dong()], coc: 5000, kenh: 'Tại quầy', bang_gia_id: bg, giao_dat: { ...goi1, doi_tac_id: giao.id }, hen_ngay: ngay(2), ghi_chu: 'Đặt thử' }); // biome-ignore format: gọn
  const hd = await gui('/api/ban-hang', {
    khoa_lap: khoa(),
    khach_id: khach.id,
    bang_gia_id: bg,
    kenh: 'Tại quầy',
    dong: [dong({ so_luong: 3 })],
    giam_gia: 1000,
    thu_khac: 1000,
    khoan_phu: [{ loai: 'thu_khac', ten: 'Phí gói quà', so_tien: 1000 }],
    giao: { ...goi1, doi_tac_id: giao.id },
    thanh_toan: tm(100_000),
    ghi_chu: 'Bán thử',
  });
  const th = await gui('/api/tra-hang', {
    khoa_lap: khoa(),
    hoa_don_id: hd.id,
    phi_tra: 1000,
    thu_khac_hoan: 500,
    dong: [{ dong_goc_id: await goc(hd.id), so_luong: 1 }],
  });
  await gui(`/api/giao-hang/${hd.id}/trang-thai`, { trang_thai: 'da_giao' });
  const kho = { khoa_lap: khoa(), hoan_thanh: true, ghi_chu: 'Kho thử' };
  const mot = [{ don_vi_id: h.don_vi_id, so_luong: 1 }];
  const ton = Number((await lay(`/api/hang-hoa/${hang.id}`)).ton);
  const kk = await gui('/api/kiem-kho', { ...kho, dong: [{ don_vi_id: h.don_vi_id, so_luong: ton + 1, ton_luc_dem: ton }] });
  const xh = await gui('/api/xuat-huy', { ...kho, khoa_lap: khoa(), ly_do: 'Hàng hỏng', dong: mot });
  const xn = await gui('/api/xuat-huy', { ...kho, khoa_lap: khoa(), ly_do: 'Làm mẫu', loai_xuat: 'noi_bo', nguoi_nhan: 'Tổ trưng bày', dong: mot });
  const ch = await gui('/api/chuyen-hang', { ...kho, khoa_lap: khoa(), chi_nhanh_den_id: cn2!.id, dong: mot });
  const loai = (await lay<{ id: string; chieu: string }[]>('/api/loai-thu-chi')).find((l) => l.chieu === 'chi')!.id;
  const dv = await gui('/api/dich-vu', { khoa_lap: khoa(), loai_thu_chi_id: loai, nguoi_id: ncc.id, tong: 5000, da_tra: 2000, so_ngoai: 'DV01', ghi_chu: 'Dịch vụ thử', cho_quy_am: true }); // biome-ignore format: gọn
  await gui('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 2000, dien_giai: 'Thu thử', ghi_chu: 'Ghi thử', loai_thu_chi_id: null });
  const km = { pham_vi: 'hoa_don', tien_tu: 1e11, kieu: 'tien', muc: 1, tu_ngay: ngay(), den_ngay: ngay(5) };
  await gui('/api/khuyen-mai', { ...km, ten: 'Giảm thử trường', ma: 'KMTHU', ghi_chu: 'Chỉ để thử' });
  const dot = await gui('/api/voucher/dot', { ten: 'Đợt thử trường', ma: 'DOTTHU', giam: 1000, tu_ngay: ngay(), den_ngay: ngay(9), so_luong: 3, ghi_chu: 'Chỉ để thử' }); // biome-ignore format: gọn
  await gui('/api/voucher/phat-hanh', { dot_id: dot.id, so_luong: 1, khach_id: khach.id, gia_ban: 700 });
  await gui('/api/mau-luong', { ten: 'Mẫu thử trường', ghi_chu: '', muc: { muc_luong: 250_000 } });
  return { cn: cn!.id, cn2: cn2!.id, hang: hang.id, combo: combo.id, khach: khach.id, ncc: ncc.id, nv: nv.id, phieu: { HD: hd, DH: dh, DN: dn, PN: pn, TN: tn, TH: th, KK: kk, XH: xh, XN: xn, CH: ch, DV: dv } }; // biome-ignore format: gọn
}
