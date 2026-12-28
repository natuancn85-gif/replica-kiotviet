// Một lệnh mẫu hợp lệ cho MỌI đường dẫn của máy chủ. Các bài quét (vai trò, đổi chi nhánh, gửi hai lần, đứt giữa chừng, dữ liệu xấu)
// đều đọc bảng này. Thêm đường dẫn mới mà quên thêm mẫu thì moiDuong() báo thiếu và bài thử đỏ.
import type { Hono } from 'hono';
import { datGocZalo } from '../server/bot-zalo.ts';
import { ma2Buoc } from '../server/mat-khau.ts';
import { HUY, homNay, khoa, type May, MK, type Nguoi, taoHang, tm } from './giup.ts';
import { KHOA_BOT, moZaloGia } from './zalo-gia.ts';

let dem = 0;
const so = () => ++dem;
const THANG = () => homNay().slice(0, 7);

/** Dữ liệu nền ở một chi nhánh, tạo bằng tài khoản chủ. */
export async function nen(chu: Nguoi, cn: string) {
  const i = so();
  const hang = await taoHang(chu, `Hàng nền ${i}`, { gia_ban: 1000, ton_dau: 100_000, gia_von_dau: 600 });
  const sx = await taoHang(chu, `Hàng sản xuất ${i}`, { gia_ban: 9000, san_xuat: true, thanh_phan: [{ hang_hoa_id: hang.id, so_luong: 2 }] });
  const khach = await chu.post('/api/doi-tac', { loai: 'khach', ten: `Khách ${i}`, sdt: `0900${String(i).padStart(6, '0')}` });
  const ncc = await chu.post('/api/doi-tac', { loai: 'ncc', ten: `Nguồn ${i}` });
  const giao = await chu.post('/api/doi-tac', { loai: 'giao_hang', ten: `Bên giao ${i}` });
  const nv = await chu.post('/api/nhan-vien', { ten: `Người làm ${i}`, chi_nhanh_id: cn });
  await chu.put(`/api/nhan-vien/${nv.id}/muc`, { muc_luong: 300_000, loai_luong: 'cong' });
  const ca = await chu.post('/api/ca-truc', { ten: `Ca ${i}`, bat_dau: '08:00', ket_thuc: '17:00', cong: 1, moi_chi_nhanh: false });
  const bg = await chu.post('/api/bang-gia', { ten: `Giá sỉ ${i}` });
  const nhom = await chu.post('/api/nhom-hang', { ten: `Nhóm ${i}` });
  return { hang, sx, khach: khach.id as string, ncc: ncc.id as string, giao: giao.id as string, nv: nv.id as string, ca: ca.id as string, bg: bg.id as string, nhom: nhom.id as string }; // biome-ignore format: gọn
}
export type Nen = Awaited<ReturnType<typeof nen>>;

export interface Bo {
  m: May;
  chu: Nguoi;
  /** Chi nhánh của dữ liệu và chi nhánh kia. */
  cn: string;
  kia: string;
  /** Tên đăng nhập của người sắp gọi lệnh, cho các lệnh chỉ làm được trên đồ của chính mình. */
  ai?: string;
  n: Nen;
}
export interface Lenh {
  url: string;
  body?: unknown;
}

const dong = (b: Bo, o: object = {}) => ({ don_vi_id: b.n.hang.dv, so_luong: 1, don_gia: 1000, ...o });
export const banMau = (b: Bo, o: object = {}) => ({ khoa_lap: khoa(), dong: [dong(b)], thanh_toan: tm(1000), ...o });
export const nhapMau = (b: Bo, o: object = {}) => ({
  khoa_lap: khoa(),
  cho_quy_am: true,
  hoan_thanh: true,
  ncc_id: b.n.ncc,
  dong: [dong(b, { don_gia: 600 })],
  ...o,
});
const ban = (b: Bo, o: object = {}) => b.chu.post('/api/ban-hang', banMau(b, o));
const banNo = (b: Bo) => ban(b, { khach_id: b.n.khach, thanh_toan: [] });
const nhap = (b: Bo) => b.chu.post('/api/nhap-hang', nhapMau(b));
const chuyen = (b: Bo, kia = false) => ({ khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: kia ? b.cn : b.kia, dong: [{ don_vi_id: b.n.hang.dv, so_luong: 1 }] }); // biome-ignore format: gọn
const giaoMau = (b: Bo, o: object = {}) => ({ doi_tac_id: b.n.giao, nguoi_nhan: 'Người nhận', dia_chi: 'Số 1', phi: 0, thu_ho: false, ...o });
const ghiChu = { ghi_chu: 'Bài thử' };
const nhomNcc = async (b: Bo) => (await b.chu.post('/api/nhom-ncc', { ten: `Nhóm nguồn ${so()}` })).id as string;
const dieuKien = () => ({ ten: `Điều kiện ${so()}`, dieu_kien: { no_tu: 1, sinh_nhat: 'thang', khu_vuc: 'Hà Nội', tao_tu: homNay() }, ghi_chu: '' });
const nhomDk = async (b: Bo) => (await b.chu.post('/api/nhom-dieu-kien', dieuKien())).id as string;
const goc = async (b: Bo, id: string) => (await b.chu.get(`/api/chung-tu/${id}`)).dong[0].id as string;
const nguoiMoi = (b: Bo) => ({ ten_dang_nhap: `nguoi${so()}`, ten: 'Người mới', vai_tro: 'thu_ngan', chi_nhanh: [b.cn], mat_khau: MK });
const themNguoi = async (b: Bo) => {
  const x = nguoiMoi(b);
  const r = await b.chu.post('/api/nguoi-dung', x);
  const [d] = await b.m.db.q('select id from nguoi_dung where ten_dang_nhap = $1', [x.ten_dang_nhap]);
  return { ...x, id: (r.id ?? d!.id) as string };
};
const themNv = async (b: Bo) => {
  const { id } = await b.chu.post('/api/nhan-vien', { ten: `Làm công ${so()}`, chi_nhanh_id: b.cn });
  await b.chu.put(`/api/nhan-vien/${id}/muc`, { muc_luong: 300_000, loai_luong: 'cong' });
  await b.chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: id, ngay: homNay(), loai: 'lam', cong: 1 });
  return id as string;
};
const mauLuong = () => ({
  ten: `Mẫu lương ${so()}`,
  ghi_chu: '',
  muc: { muc_luong: 250_000, loai_luong: 'ca', phu_cap: [{ ten: 'Ăn trưa', kieu: 'cong', so: 20_000 }] },
});
const suaChua = (b: Bo) => ({ doi_tac_id: b.n.khach, ten_hang: 'Máy khoan', tinh_trang: 'Không lên điện', phi: 5000 });
const lam = { nhan: async (b: Bo) => b.chu.post('/api/sua-chua', suaChua(b)) };
const km = () => ({ ten: `Giảm ${so()}`, pham_vi: 'hoa_don', tien_tu: 1e11, kieu: 'tien', muc: 1, tu_ngay: homNay(), den_ngay: homNay() });
const dot = (o: object = {}) => ({ ten: `Đợt ${so()}`, giam: 1000, den_ngay: homNay(), so_luong: 5, ...o });
const mauIn = () => ({ loai: 'HD', ten: `Mẫu ${so()}`, mac_dinh: false, cau_hinh: { kho: 'K80', co_chu: 12, tieu_de: '', dau: '', cuoi: '', hien: [] } }); // biome-ignore format: gọn
const khoanPhu = () => ({ loai: 'chi_phi_ncc', ten: `Bốc vác ${so()}`, muc: 1000 });
const hh = () => ({ ten: `Hoa hồng ${so()}`, muc_chung: 1, dong: [] });
const ma2 = async (b: Bo, bat: boolean) => {
  // Bật cho chính người đang thử thì các lệnh sau bị đòi mã, nên luôn trả về trạng thái tắt trước.
  await b.m.db.q(`update nguoi_dung set ma2_bat = false, ma2_khoa = null, ma2_sai = 0`);
  if (!bat) return '';
  return (await b.chu.post('/api/toi/ma2/bat-dau', { mat_khau: MK })).khoa as string;
};

let zalo: Awaited<ReturnType<typeof moZaloGia>> | undefined;
/** Bot Zalo giả ở đúng bước cần thử: chưa có, đã dán mã, hay đã nối xong. */
const botZalo = async (b: Bo, buoc: 'chua' | 'dan' | 'noi') => {
  zalo ??= await moZaloGia();
  datGocZalo(zalo.goc);
  await b.m.db.q('delete from zalo_bot');
  if (buoc === 'chua') return;
  const { ma_noi } = await b.chu.post('/api/toi/zalo', { mat_khau: MK, khoa_bot: KHOA_BOT });
  zalo.da.den.length = 0;
  for (let i = 0; i < 3; i++) zalo.nhan(ma_noi);
  if (buoc === 'noi') await b.chu.post('/api/toi/zalo/kiem', {});
};

const themLoai = async (b: Bo) => (await b.chu.post('/api/loai-thu-chi', { chieu: 'chi', ten: `Loại ${so()}` })).id as string;
export const loaiChi = async (b: Pick<Bo, 'chu'>) => (await b.chu.get('/api/loai-thu-chi')).find((l: { chieu: string; hach_toan: boolean }) => l.chieu === 'chi' && l.hach_toan).id as string; // biome-ignore format: gọn
/** Phiếu mua dịch vụ 5.000 đ, trả 2.000 đ, còn nợ 3.000 đ. */
export const dvMau = (loai: string, o: object = {}) => ({ khoa_lap: khoa(), loai_thu_chi_id: loai, doi_tuong: 'ncc', tong: 5000, da_tra: 2000, cho_quy_am: true, ...o }); // biome-ignore format: gọn
export async function haiQuy(b: Pick<Bo, 'chu'>) {
  const ds: { id: string; loai: string }[] = await b.chu.get('/api/tai-khoan-quy');
  return { tu_id: ds.find((k) => k.loai === 'tien_mat')!.id, den_id: ds.find((k) => k.loai === 'ngan_hang')!.id };
}

/** Lệnh ghi. Mỗi hàm tự tạo chứng từ tiền đề mới rồi trả về lệnh cần thử. */
export const GHI: Record<string, (b: Bo) => Promise<Lenh> | Lenh> = {
  'POST /api/ban-hang': (b) => ({ url: '/api/ban-hang', body: banMau(b) }),
  'POST /api/tra-hang': async (b) => {
    const h = await ban(b);
    return { url: '/api/tra-hang', body: { khoa_lap: khoa(), hoa_don_id: h.id, dong: [{ dong_goc_id: await goc(b, h.id), so_luong: 1 }] } };
  },
  'POST /api/doi-hang': async (b) => {
    const h = await ban(b);
    const { thanh_toan: _, ...bb } = banMau(b);
    return {
      url: '/api/doi-hang',
      body: { tra: { khoa_lap: khoa(), hoa_don_id: h.id, dong: [{ dong_goc_id: await goc(b, h.id), so_luong: 1 }] }, ban: bb, chenh: 0 },
    };
  },
  'POST /api/san-xuat': (b) => ({
    url: '/api/san-xuat',
    body: { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: b.n.sx.dv, so_luong: 1 }] },
  }),
  'POST /api/nhap-hang': (b) => ({ url: '/api/nhap-hang', body: nhapMau(b) }),
  'POST /api/tra-nhap': async (b) => {
    const p = await nhap(b);
    return { url: '/api/tra-nhap', body: { khoa_lap: khoa(), phieu_nhap_id: p.id, dong: [{ dong_goc_id: await goc(b, p.id), so_luong: 1 }] } };
  },
  'POST /api/kiem-kho': async (b) => {
    const h = await b.chu.get(`/api/hang-hoa/${b.n.hang.id}`);
    return {
      url: '/api/kiem-kho',
      body: { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: b.n.hang.dv, so_luong: Number(h.ton) + 1, ton_luc_dem: Number(h.ton) }] },
    };
  },
  'POST /api/xuat-huy': (b) => ({ url: '/api/xuat-huy', body: { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'Hỏng vỡ', dong: [{ don_vi_id: b.n.hang.dv, so_luong: 1 }] } }), // biome-ignore format: gọn
  'POST /api/chuyen-hang': (b) => ({ url: '/api/chuyen-hang', body: chuyen(b) }),
  'POST /api/chuyen-hang/:id/nhan': async (b) => {
    // Phiếu từ chi nhánh kia gửi tới.
    const p = await (await b.m.vao('chu', b.kia)).post('/api/chuyen-hang', chuyen(b, true));
    return { url: `/api/chuyen-hang/${p.id}/nhan`, body: {} };
  },
  'POST /api/dat-hang': (b) => ({ url: '/api/dat-hang', body: { khoa_lap: khoa(), doi_tac_id: b.n.khach, dong: [dong(b)], coc: 500 } }),
  'POST /api/dat-nhap': (b) => ({ url: '/api/dat-nhap', body: { khoa_lap: khoa(), doi_tac_id: b.n.ncc, dong: [dong(b)] } }),
  'POST /api/chung-tu/:id/ket-thuc': async (b) => {
    const d = await b.chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: b.n.khach, dong: [dong(b)], coc: 500 });
    return { url: `/api/chung-tu/${d.id}/ket-thuc`, body: {} };
  },
  'POST /api/chung-tu/:id/huy': async (b) => ({ url: `/api/chung-tu/${(await banNo(b)).id}/huy`, body: HUY }),
  'POST /api/dat-hang/gop': async (b) => {
    const dat = async () => (await b.chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: b.n.khach, dong: [dong(b)], coc: 100 })).id as string;
    return { url: '/api/dat-hang/gop', body: { khoa_lap: khoa(), don: [await dat(), await dat()] } };
  },
  'POST /api/hoa-don/nguoi-ban': async (b) => {
    const h = await ban(b);
    const [d] = await b.m.db.q('select nguoi_ban_id from chung_tu where id = $1', [h.id]);
    return { url: '/api/hoa-don/nguoi-ban', body: { hoa_don: [h.id], nguoi_ban_id: d!.nguoi_ban_id } };
  },
  'PUT /api/dau-sao': (b) => ({ url: '/api/dau-sao', body: { loai: 'hang', id: b.n.hang.id, co: true } }),
  'POST /api/doi-tac/phu-trach': (b) => ({ url: '/api/doi-tac/phu-trach', body: { khach: [b.n.khach], phu_trach_id: null } }),
  'PUT /api/chung-tu/:id/ghi-chu': async (b) => {
    const h = await ban(b);
    const [d] = await b.m.db.q('select nguoi_ban_id from chung_tu where id = $1', [h.id]);
    return { url: `/api/chung-tu/${h.id}/ghi-chu`, body: { nguoi_ban_id: d!.nguoi_ban_id, ghi_chu: 'Khách hẹn lấy sau' } };
  },
  'POST /api/phieu/hang': (b) => ({ url: '/api/phieu/hang', body: { hang: [b.n.hang.id] } }),
  'POST /api/khoan-phu': () => ({ url: '/api/khoan-phu', body: khoanPhu() }),
  'PUT /api/khoan-phu/:id': async (b) => ({ url: `/api/khoan-phu/${(await b.chu.post('/api/khoan-phu', khoanPhu())).id}`, body: khoanPhu() }),
  'DELETE /api/khoan-phu/:id': async (b) => ({ url: `/api/khoan-phu/${(await b.chu.post('/api/khoan-phu', khoanPhu())).id}` }),
  'POST /api/doi-tac': () => ({ url: '/api/doi-tac', body: { loai: 'khach', ten: `Khách mới ${so()}` } }),
  'PUT /api/doi-tac/:id': (b) => ({ url: `/api/doi-tac/${b.n.khach}`, body: { loai: 'khach', ten: `Đổi tên ${so()}` } }),
  'DELETE /api/doi-tac/:id': async (b) => ({ url: `/api/doi-tac/${(await b.chu.post('/api/doi-tac', { loai: 'khach', ten: `Xóa ${so()}` })).id}` }),
  'POST /api/doi-tac/:id/thanh-toan': async (b) => {
    await banNo(b);
    return { url: `/api/doi-tac/${b.n.khach}/thanh-toan`, body: { khoa_lap: khoa(), so_tien: 700, chiet_khau: 300 } };
  },
  'POST /api/doi-tac/:id/dieu-chinh': async (b) => {
    const [d] = await b.m.db.q<{ no: number }>('select no from doi_tac where id = $1', [b.n.khach]);
    return { url: `/api/doi-tac/${b.n.khach}/dieu-chinh`, body: { no_cu: d!.no, no_moi: d!.no + 1000, ...ghiChu } };
  },
  'POST /api/doi-tac/:id/diem': async (b) => {
    const [d] = await b.m.db.q('select diem from doi_tac where id = $1', [b.n.khach]);
    return { url: `/api/doi-tac/${b.n.khach}/diem`, body: { diem_cu: d!.diem, diem: 5, ...ghiChu } };
  },
  'POST /api/doi-tac/:id/xoa-du-lieu': async (b) => ({ url: `/api/doi-tac/${(await b.chu.post('/api/doi-tac', { loai: 'khach', ten: `Quên ${so()}` })).id}/xoa-du-lieu`, body: {} }), // biome-ignore format: gọn
  'POST /api/so-quy': () => ({
    url: '/api/so-quy',
    body: { khoa_lap: khoa(), chieu: 'chi', so_tien: 2000, cho_quy_am: true, dien_giai: 'Mua văn phòng phẩm' },
  }),
  'POST /api/so-quy/:id/huy': async (b) => ({ url: `/api/so-quy/${(await b.chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien: 2000, cho_quy_am: true, dien_giai: 'Sẽ hủy' })).id}/huy`, body: HUY }), // biome-ignore format: gọn
  'POST /api/so-quy/chuyen': async (b) => ({ url: '/api/so-quy/chuyen', body: { khoa_lap: khoa(), ...(await haiQuy(b)), so_tien: 2000, cho_quy_am: true } }), // biome-ignore format: gọn
  'POST /api/dich-vu': async (b) => ({ url: '/api/dich-vu', body: dvMau(await loaiChi(b), { nguoi_id: b.n.ncc }) }),
  'POST /api/loai-thu-chi': () => ({ url: '/api/loai-thu-chi', body: { chieu: 'chi', ten: `Loại ${so()}` } }),
  'PUT /api/loai-thu-chi/:id': async (b) => ({ url: `/api/loai-thu-chi/${await themLoai(b)}`, body: { ten: `Loại ${so()}`, hach_toan: false } }),
  'DELETE /api/loai-thu-chi/:id': async (b) => ({ url: `/api/loai-thu-chi/${await themLoai(b)}` }),
  'POST /api/nguoi-nop-nhan': () => ({ url: '/api/nguoi-nop-nhan', body: { ten: `Chủ nhà ${so()}`, sdt: '0911222333' } }),
  'PUT /api/nguoi-nop-nhan/:id': async (b) => ({ url: `/api/nguoi-nop-nhan/${(await b.chu.post('/api/nguoi-nop-nhan', { ten: `Thợ ${so()}` })).id}`, body: { ten: `Thợ ${so()}` } }), // biome-ignore format: gọn
  'POST /api/tai-khoan-quy': () => ({ url: '/api/tai-khoan-quy', body: { loai: 'ngan_hang', ten: `Ngân hàng ${so()}` } }),
  'PUT /api/tai-khoan-quy/:id': async (b) => ({ url: `/api/tai-khoan-quy/${(await b.chu.post('/api/tai-khoan-quy', { loai: 'vi', ten: `Ví ${so()}` })).id}`, body: { loai: 'vi', ten: `Ví ${so()}` } }), // biome-ignore format: gọn
  'DELETE /api/tai-khoan-quy/:id': async (b) => ({ url: `/api/tai-khoan-quy/${(await b.chu.post('/api/tai-khoan-quy', { loai: 'vi', ten: `Ví ${so()}` })).id}` }), // biome-ignore format: gọn
  'POST /api/nhom-khach': () => ({ url: '/api/nhom-khach', body: { ten: `Nhóm khách ${so()}` } }),
  'PUT /api/nhom-khach/:id': async (b) => ({ url: `/api/nhom-khach/${(await b.chu.post('/api/nhom-khach', { ten: `Nhóm khách ${so()}` })).id}`, body: { ten: `Nhóm khách ${so()}` } }), // biome-ignore format: gọn
  'DELETE /api/nhom-khach/:id': async (b) => ({ url: `/api/nhom-khach/${(await b.chu.post('/api/nhom-khach', { ten: `Nhóm khách ${so()}` })).id}` }),
  'POST /api/nhom-ncc': () => ({ url: '/api/nhom-ncc', body: { ten: `Nhóm nguồn ${so()}`, ghi_chu: '' } }),
  'PUT /api/nhom-ncc/:id': async (b) => ({ url: `/api/nhom-ncc/${await nhomNcc(b)}`, body: { ten: `Nhóm nguồn ${so()}`, ghi_chu: 'Đổi tên' } }),
  'DELETE /api/nhom-ncc/:id': async (b) => ({ url: `/api/nhom-ncc/${await nhomNcc(b)}` }),
  'POST /api/nhom-dieu-kien': () => ({ url: '/api/nhom-dieu-kien', body: dieuKien() }),
  'PUT /api/nhom-dieu-kien/:id': async (b) => ({ url: `/api/nhom-dieu-kien/${await nhomDk(b)}`, body: dieuKien() }),
  'DELETE /api/nhom-dieu-kien/:id': async (b) => ({ url: `/api/nhom-dieu-kien/${await nhomDk(b)}` }),
  'POST /api/doi-tac/nhap-file': () => ({
    url: '/api/doi-tac/nhap-file',
    body: { loai: 'khach', thu: false, trung: 'cap_nhat', dong: [{ ten: `Khách từ tệp ${so()}`, ngay_sinh: '25/12/1990', gioi_tinh: 'Nam' }] },
  }),
  'POST /api/doi-tac/:id/cung-la': async (b) => {
    const k = await b.chu.post('/api/doi-tac', { loai: 'khach', ten: `Hai vai ${so()}` });
    const n = await b.chu.post('/api/doi-tac', { loai: 'ncc', ten: `Hai vai ${so()}` });
    return { url: `/api/doi-tac/${k.id}/cung-la`, body: { ncc_id: n.id, tao_moi: false } };
  },
  'POST /api/doi-tac/:id/can-tru': async (b) => {
    const k = await b.chu.post('/api/doi-tac', { loai: 'khach', ten: `Hai vai ${so()}` });
    const n = await b.chu.post(`/api/doi-tac/${k.id}/cung-la`, { tao_moi: true });
    for (const id of [k.id, n.id]) await b.chu.post(`/api/doi-tac/${id}/dieu-chinh`, { no_cu: 0, no_moi: 5000, ...ghiChu });
    return { url: `/api/doi-tac/${k.id}/can-tru`, body: { so_tien: 2000, ...ghiChu } };
  },
  'POST /api/hang-hoa': () => ({
    url: '/api/hang-hoa',
    body: { ten: `Hàng mới ${so()}`, don_vi: 'cái', gia_ban: 1000, ton_dau: 5, gia_von_dau: 500 },
  }),
  'PUT /api/hang-hoa/:id': async (b) => {
    const h = await taoHang(b.chu, `Hàng sửa ${so()}`);
    return { url: `/api/hang-hoa/${h.id}`, body: { ten: `Hàng đã sửa ${so()}`, ma: h.ma, don_vi: 'cái', gia_ban: 1500 } };
  },
  'DELETE /api/hang-hoa/:id': async (b) => ({ url: `/api/hang-hoa/${(await taoHang(b.chu, `Hàng xóa ${so()}`)).id}` }),
  'POST /api/hang-hoa/:id/trang-thai': async (b) => ({ url: `/api/hang-hoa/${(await taoHang(b.chu, `Hàng ngừng ${so()}`)).id}/trang-thai`, body: { hoat_dong: false } }), // biome-ignore format: gọn
  'POST /api/hang-hoa/don-vi': (b) => ({ url: '/api/hang-hoa/don-vi', body: { hang: [b.n.hang.id] } }),
  'POST /api/hang-hoa/nhap-file': () => ({ url: '/api/hang-hoa/nhap-file', body: { thu: false, dong: [{ ten: `Từ tệp ${so()}`, don_vi: 'cái', gia_ban: 1000 }] } }), // biome-ignore format: gọn
  'POST /api/hang-hoa/nhieu': (b) => ({ url: '/api/hang-hoa/nhieu', body: { hang: [b.n.hang.id], viec: 'nhom', nhom_id: b.n.nhom } }),
  'POST /api/nhom-hang': () => ({ url: '/api/nhom-hang', body: { ten: `Nhóm hàng ${so()}` } }),
  'PUT /api/nhom-hang/:id': (b) => ({ url: `/api/nhom-hang/${b.n.nhom}`, body: { ten: `Nhóm hàng ${so()}` } }),
  'DELETE /api/nhom-hang/:id': async (b) => ({ url: `/api/nhom-hang/${(await b.chu.post('/api/nhom-hang', { ten: `Nhóm hàng ${so()}` })).id}` }),
  'PUT /api/nhan-hang': async (b) => {
    const th = `Hiệu ${so()}`;
    await taoHang(b.chu, `Hàng hiệu ${so()}`, { thuong_hieu: th });
    return { url: '/api/nhan-hang', body: { loai: 'thuong_hieu', cu: th, moi: `${th} mới` } };
  },
  'POST /api/bang-gia': () => ({ url: '/api/bang-gia', body: { ten: `Bảng giá ${so()}` } }),
  'PUT /api/bang-gia/:id': (b) => ({ url: `/api/bang-gia/${b.n.bg}`, body: { ten: `Bảng giá ${so()}` } }),
  'POST /api/bang-gia/:id/cong-thuc': (b) => ({ url: `/api/bang-gia/${b.n.bg}/cong-thuc`, body: { thu: false, goc: 'chung', kieu: 'phan_tram', muc: 5, loc: { q: 'hàng nền' } } }), // biome-ignore format: gọn
  'PUT /api/bang-gia/:id/gia': (b) => ({ url: `/api/bang-gia/${b.n.bg}/gia`, body: { don_vi_id: b.n.hang.dv, gia: 900 } }),
  'POST /api/khuyen-mai': () => ({ url: '/api/khuyen-mai', body: km() }),
  'PUT /api/khuyen-mai/:id': async (b) => ({ url: `/api/khuyen-mai/${(await b.chu.post('/api/khuyen-mai', km())).id}`, body: km() }),
  'POST /api/voucher': () => ({ url: '/api/voucher', body: { so_luong: 1, giam: 1000, den_ngay: homNay(), ma: `PHIEU${so()}` } }),
  'POST /api/voucher/dot': () => ({ url: '/api/voucher/dot', body: dot() }),
  'PUT /api/voucher/dot/:id': async (b) => ({
    url: `/api/voucher/dot/${(await b.chu.post('/api/voucher/dot', dot())).id}`,
    body: { ...dot(), so_luong: undefined },
  }),
  'POST /api/voucher/dot/:id/them-ma': async (b) => ({
    url: `/api/voucher/dot/${(await b.chu.post('/api/voucher/dot', dot())).id}/them-ma`,
    body: { so_luong: 2 },
  }),
  'POST /api/voucher/phat-hanh': async (b) => ({ url: '/api/voucher/phat-hanh', body: { dot_id: (await b.chu.post('/api/voucher/dot', dot())).id, so_luong: 2, khach_id: b.n.khach, gia_ban: 700 } }), // biome-ignore format: gọn
  'POST /api/voucher/:id/huy': async (b) => {
    const ma = `HUY${so()}`;
    await b.chu.post('/api/voucher', { so_luong: 1, giam: 1000, den_ngay: homNay(), ma });
    const [v] = await b.m.db.q('select id from voucher where ma = $1', [ma]);
    return { url: `/api/voucher/${v!.id}/huy`, body: {} };
  },
  'PUT /api/giao-hang/:id': async (b) => ({ url: `/api/giao-hang/${(await ban(b, { khach_id: b.n.khach, giao: giaoMau(b) })).id}`, body: { ...giaoMau(b), phi: 3000, thu_ho: 0 } }), // biome-ignore format: gọn
  'POST /api/giao-hang/:id/trang-thai': async (b) => {
    const h = await ban(b, { khach_id: b.n.khach, thanh_toan: [], giao: giaoMau(b, { phi: 3000, thu_ho: true }) });
    return { url: `/api/giao-hang/${h.id}/trang-thai`, body: { trang_thai: 'da_giao' } };
  },
  'PUT /api/giao-hang/:id/giao-luc': async (b) => {
    const h = await ban(b, { khach_id: b.n.khach, giao: giaoMau(b) });
    await b.chu.post(`/api/giao-hang/${h.id}/trang-thai`, { trang_thai: 'da_giao' });
    return { url: `/api/giao-hang/${h.id}/giao-luc`, body: { giao_luc: new Date().toISOString() } };
  },
  'POST /api/ban-hang/tra-ma': (b) => ({ url: '/api/ban-hang/tra-ma', body: { ma: ['khong-co'], hang: [b.n.hang.id] } }),
  'POST /api/sua-chua': (b) => ({ url: '/api/sua-chua', body: suaChua(b) }),
  'PUT /api/sua-chua/:id': async (b) => ({ url: `/api/sua-chua/${(await lam.nhan(b)).id}`, body: { ...suaChua(b), ket_qua: 'Thay chổi than' } }),
  'POST /api/sua-chua/:id/trang-thai': async (b) => ({ url: `/api/sua-chua/${(await lam.nhan(b)).id}/trang-thai`, body: { trang_thai: 'da_tra' } }),
  'POST /api/nhan-vien': (b) => ({ url: '/api/nhan-vien', body: { ten: `Người mới ${so()}`, chi_nhanh_id: b.cn } }),
  'PUT /api/nhan-vien/:id{[0-9a-f-]{36}}': (b) => ({ url: `/api/nhan-vien/${b.n.nv}`, body: { ten: `Đổi tên ${so()}`, chi_nhanh_id: b.cn } }),
  'DELETE /api/nhan-vien/:id': async (b) => ({ url: `/api/nhan-vien/${(await b.chu.post('/api/nhan-vien', { ten: `Xóa ${so()}`, chi_nhanh_id: b.cn })).id}` }), // biome-ignore format: gọn
  'PUT /api/nhan-vien/:id/muc': (b) => ({ url: `/api/nhan-vien/${b.n.nv}/muc`, body: { muc_luong: 310_000, loai_luong: 'cong' } }),
  'POST /api/nhan-vien/nhap-file': () => ({ url: '/api/nhan-vien/nhap-file', body: { dong: [{ ten: `Từ tệp ${so()}` }] } }),
  'PUT /api/nhan-vien/cham-cong': async (b) => ({
    url: '/api/nhan-vien/cham-cong',
    body: { nhan_vien_id: await themNv(b), ngay: homNay(), loai: 'lam', cong: 1 },
  }),
  'POST /api/nhan-vien/cham-hang-loat': () => ({ url: '/api/nhan-vien/cham-hang-loat', body: { tu: homNay(), den: homNay() } }),
  'POST /api/nhan-vien/:id/tam-ung': async (b) => ({
    url: `/api/nhan-vien/${await themNv(b)}/tam-ung`,
    body: { khoa_lap: khoa(), so_tien: 5000, cho_quy_am: true },
  }),
  'POST /api/nhan-vien/:id/chot-luong': async (b) => ({ url: `/api/nhan-vien/${await themNv(b)}/chot-luong`, body: { thang: THANG() } }),
  'POST /api/nhan-vien/chot-het': async (b) => (await themNv(b), { url: '/api/nhan-vien/chot-het', body: { thang: THANG() } }),
  'POST /api/nhan-vien/:id/bo-chot': async (b) => {
    const id = await themNv(b);
    await b.chu.post(`/api/nhan-vien/${id}/chot-luong`, { thang: THANG() });
    return { url: `/api/nhan-vien/${id}/bo-chot`, body: { thang: THANG() } };
  },
  'POST /api/nhan-vien/:id/tra-luong': async (b) => {
    const id = await themNv(b);
    await b.chu.post(`/api/nhan-vien/${id}/chot-luong`, { thang: THANG() });
    return { url: `/api/nhan-vien/${id}/tra-luong`, body: { thang: THANG(), so_tien: 1000, khoa_lap: khoa(), cho_quy_am: true } };
  },
  'POST /api/mau-luong': () => ({ url: '/api/mau-luong', body: mauLuong() }),
  'PUT /api/mau-luong/:id': async (b) => ({ url: `/api/mau-luong/${(await b.chu.post('/api/mau-luong', mauLuong())).id}`, body: mauLuong() }),
  'DELETE /api/mau-luong/:id': async (b) => ({ url: `/api/mau-luong/${(await b.chu.post('/api/mau-luong', mauLuong())).id}` }),
  'POST /api/mau-luong/:id/ap-lai': async (b) => {
    const { id } = await b.chu.post('/api/mau-luong', mauLuong());
    await b.chu.put(`/api/nhan-vien/${await themNv(b)}/muc`, { muc_luong: 1, mau_luong_id: id });
    return { url: `/api/mau-luong/${id}/ap-lai`, body: {} };
  },
  'POST /api/hoa-hong': () => ({ url: '/api/hoa-hong', body: hh() }),
  'PUT /api/hoa-hong/:id': async (b) => ({ url: `/api/hoa-hong/${(await b.chu.post('/api/hoa-hong', hh())).id}`, body: hh() }),
  'DELETE /api/hoa-hong/:id': async (b) => ({ url: `/api/hoa-hong/${(await b.chu.post('/api/hoa-hong', hh())).id}` }),
  'POST /api/ca-truc': () => ({
    url: '/api/ca-truc',
    body: { ten: `Ca ${so()}`, bat_dau: '06:00', ket_thuc: '10:00', cong: 0.5, moi_chi_nhanh: false },
  }),
  'PUT /api/ca-truc/:id': (b) => ({ url: `/api/ca-truc/${b.n.ca}`, body: { ten: `Ca ${so()}`, bat_dau: '08:00', ket_thuc: '17:00', cong: 1, moi_chi_nhanh: false } }), // biome-ignore format: gọn
  'DELETE /api/ca-truc/:id': async (b) => ({ url: `/api/ca-truc/${(await b.chu.post('/api/ca-truc', { ten: `Ca ${so()}`, bat_dau: '06:00', ket_thuc: '10:00', cong: 0.5, moi_chi_nhanh: false })).id}` }), // biome-ignore format: gọn
  'POST /api/lich-lam': (b) => ({ url: '/api/lich-lam', body: { nhan_vien: [b.n.nv], ca_id: b.n.ca, ngay: [homNay()] } }),
  'POST /api/lich-lam/xoa': (b) => ({ url: '/api/lich-lam/xoa', body: { nhan_vien_id: b.n.nv, ca_id: b.n.ca, ngay: homNay() } }),
  'PUT /api/thiet-lap': () => ({ url: '/api/thiet-lap', body: { sdt: String(so()) } }),
  'POST /api/chi-nhanh': () => ({ url: '/api/chi-nhanh', body: { ten: `Chi nhánh ${so()}` } }),
  'PUT /api/chi-nhanh/:id': async (b) => ({ url: `/api/chi-nhanh/${(await b.chu.post('/api/chi-nhanh', { ten: `Chi nhánh ${so()}` })).id}`, body: { ten: `Chi nhánh ${so()}` } }), // biome-ignore format: gọn
  'DELETE /api/chi-nhanh/:id': async (b) => {
    const { id } = await b.chu.post('/api/chi-nhanh', { ten: `Chi nhánh ${so()}` });
    await b.m.db.q('delete from nguoi_dung_chi_nhanh where chi_nhanh_id = $1', [id]);
    return { url: `/api/chi-nhanh/${id}` };
  },
  'PUT /api/chi-nhanh/:id/khoa-so': (b) => ({ url: `/api/chi-nhanh/${b.cn}/khoa-so`, body: { den_ngay: '2020-01-01' } }),
  'POST /api/mau-in': () => ({ url: '/api/mau-in', body: mauIn() }),
  'PUT /api/mau-in/:id': async (b) => ({ url: `/api/mau-in/${(await b.chu.post('/api/mau-in', mauIn())).id}`, body: mauIn() }),
  'DELETE /api/mau-in/:id': async (b) => ({ url: `/api/mau-in/${(await b.chu.post('/api/mau-in', mauIn())).id}` }),
  'POST /api/ca': async (b) => (await dongCa(b), { url: '/api/ca', body: { tien_dau_ca: 100_000 } }),
  'POST /api/ca/ket': async (b) => (await dongCa(b), await moCa(b), { url: '/api/ca/ket', body: { tien_dem: 100_000, ly_do: 'Đếm lại' } }),
  'POST /api/ca/:id/ghi-lech': async (b) => ({ url: `/api/ca/${await caLech(b)}/ghi-lech`, body: {} }),
  'POST /api/nguoi-dung': (b) => ({ url: '/api/nguoi-dung', body: nguoiMoi(b) }),
  'PUT /api/nguoi-dung/:id': async (b) => {
    const { mat_khau: _, id, ...x } = await themNguoi(b);
    return { url: `/api/nguoi-dung/${id}`, body: { ...x, ten: 'Đổi tên' } };
  },
  'DELETE /api/nguoi-dung/:id': async (b) => ({ url: `/api/nguoi-dung/${(await themNguoi(b)).id}` }),
  'POST /api/nguoi-dung/:id/ma-dat-lai': async (b) => ({ url: `/api/nguoi-dung/${(await themNguoi(b)).id}/ma-dat-lai`, body: {} }),
  'POST /api/nguoi-dung/:id/bo-ma2': async (b) => {
    const { id } = await themNguoi(b);
    await b.m.db.q(`update nguoi_dung set ma2_bat = true where id = $1`, [id]);
    return { url: `/api/nguoi-dung/${id}/bo-ma2`, body: {} };
  },
  'POST /api/vai-tro': () => ({ url: '/api/vai-tro', body: { ten: `Vai trò ${so()}` } }),
  'PUT /api/vai-tro/:ma': async (b) => ({ url: `/api/vai-tro/${(await b.chu.post('/api/vai-tro', { ten: `Vai trò ${so()}` })).ma}`, body: { ten: `Vai trò ${so()}` } }), // biome-ignore format: gọn
  'DELETE /api/vai-tro/:ma': async (b) => ({ url: `/api/vai-tro/${(await b.chu.post('/api/vai-tro', { ten: `Vai trò ${so()}` })).ma}` }),
  'PUT /api/thue/hoa-don/:id': async (b) => ({ url: `/api/thue/hoa-don/${(await ban(b)).id}`, body: { ky_hieu: '1C26TAA', so: String(so()), ngay: homNay() } }), // biome-ignore format: gọn
  'PUT /api/zalo/ket-noi': () => ({ url: '/api/zalo/ket-noi', body: noiZalo }),
  'DELETE /api/zalo/ket-noi': async (b) => (await sanZalo(b), { url: '/api/zalo/ket-noi' }),
  'PUT /api/zalo/mau-tin': async (b) => (await sanZalo(b), { url: '/api/zalo/mau-tin', body: { mau_tin: String(so()) } }),
  'PUT /api/zalo/bat': async (b) => (await sanZalo(b), { url: '/api/zalo/bat', body: { bat: true, moi_ngay: 100 } }),
  'POST /api/zalo/gui-thu': async (b) => (await sanZalo(b), { url: '/api/zalo/gui-thu', body: { sdt: '0900000001' } }),
  'PUT /api/zalo/khach/:id/dong-y': (b) => ({ url: `/api/zalo/khach/${b.n.khach}/dong-y`, body: { dong_y: true } }),
  'POST /api/zalo/khach/:id/duong-dan': (b) => ({ url: `/api/zalo/khach/${b.n.khach}/duong-dan`, body: { doi: true } }),
  'POST /api/loi-man': () => ({ url: '/api/loi-man', body: { man: '/hang-hoa', loi: 'Bài thử', vet: '' } }),
  'POST /api/an-ninh/da-xem': () => ({ url: '/api/an-ninh/da-xem', body: {} }),
  // Tiền chuyển khoản về ngân hàng. Khoản tiền mẫu luôn khớp dở với phiếu thu của chi nhánh này, nên chi nhánh kia không thấy.
  'POST /api/tien-ve/dan': async (b) => (
    await batTien(b), { url: '/api/tien-ve/dan', body: { tin: `TK 0123456789 GD: +2,000VND 10:20 22/12/2026 ND: tin mau ${so()}` } }
  ),
  'POST /api/tien-ve/:id/khop': async (b) => ({ url: `/api/tien-ve/${(await tienDo(b)).id}/khop`, body: { phieu: [(await phieuCk(b)).id] } }),
  'POST /api/tien-ve/:id/go': async (b) => ({ url: `/api/tien-ve/${(await tienDo(b)).id}/go`, body: HUY }),
  'POST /api/tien-ve/:id/bo-qua': async (b) => ({ url: `/api/tien-ve/${(await tienDo(b)).id}/bo-qua`, body: HUY }),
  'POST /api/tien-ve/:id/mo-lai': async (b) => ({ url: `/api/tien-ve/${(await tienDo(b, 'Đã xem')).id}/mo-lai`, body: {} }),
  'POST /api/tien-ve/:id/xoa-noi-dung': async (b) => ({ url: `/api/tien-ve/${(await tienDo(b)).id}/xoa-noi-dung`, body: {} }),
  'POST /api/tien-ve/canh-bao/:id/da-xem': async (b) => ({ url: `/api/tien-ve/canh-bao/${(await phieuCk(b)).id}/da-xem`, body: HUY }),
  'DELETE /api/tien-ve/canh-bao/:id/da-xem': async (b) => {
    const { id } = await phieuCk(b);
    await b.m.db.q(
      `insert into canh_bao_da_xem (phieu_id, ly_do, nguoi_tao_id) select $1, 'Đã xem', id from nguoi_dung where ten_dang_nhap = 'chu'`,
      [id],
    );
    return { url: `/api/tien-ve/canh-bao/${id}/da-xem` };
  },
  'PUT /api/tien-ve/cau-hinh': () => ({
    url: '/api/tien-ve/cau-hinh',
    body: { kenh: 'tay', nguoi_gui: ['Ngân hàng'], khong_theo_doi: [], cho_phut: 10 + (so() % 100) },
  }),
  'POST /api/tien-ve/cau-hinh/khoa': () => ({ url: '/api/tien-ve/cau-hinh/khoa', body: {} }),
  'POST /api/may/go': async (b) => {
    const { id } = await themNguoi(b);
    const [t] = await b.m.db.q(`insert into thiet_bi (bam, ten) values (gen_random_uuid()::text, 'Máy thử') returning id`);
    await b.m.db.q('insert into thiet_bi_nguoi (thiet_bi_id, nguoi_dung_id, o_may) values ($1,$2,1)', [t!.id, id]);
    return { url: '/api/may/go', body: { nguoi: id, thietBi: t!.id } };
  },
  // Việc của chính người đang đăng nhập.
  'POST /api/toi/zalo': async (b) => (await botZalo(b, 'chua'), { url: '/api/toi/zalo', body: { mat_khau: MK, khoa_bot: KHOA_BOT } }),
  'POST /api/toi/zalo/kiem': async (b) => (await botZalo(b, 'dan'), { url: '/api/toi/zalo/kiem', body: {} }),
  'POST /api/toi/zalo/thu': async (b) => (await botZalo(b, 'noi'), { url: '/api/toi/zalo/thu', body: {} }),
  'POST /api/toi/zalo/bo': async (b) => (await botZalo(b, 'noi'), { url: '/api/toi/zalo/bo', body: { mat_khau: MK } }),
  'POST /api/doi-mat-khau': () => ({ url: '/api/doi-mat-khau', body: { cu: MK, moi: MK } }),
  'POST /api/toi/pin': () => ({ url: '/api/toi/pin', body: { mat_khau: MK, pin: '285913' } }),
  'POST /api/toi/ma2/bat-dau': async (b) => (await ma2(b, false), { url: '/api/toi/ma2/bat-dau', body: { mat_khau: MK } }),
  'POST /api/toi/ma2/bat': async (b) => {
    const k = await ma2(b, true);
    const [c] = await b.m.db.q(`select ma2_khoa from nguoi_dung where ten_dang_nhap = 'chu'`);
    await b.m.db.q('update nguoi_dung set ma2_khoa = $1', [c!.ma2_khoa]);
    return { url: '/api/toi/ma2/bat', body: { ma: ma2Buoc(k) } };
  },
  'POST /api/toi/ma2/tat': async (b) => (await ma2(b, false), { url: '/api/toi/ma2/tat', body: { mat_khau: MK } }),
  'POST /api/toi/phien/:id/dang-xuat': async (b) => {
    const [p] = await b.m.db.q('select p.id from phien p join nguoi_dung n on n.id = p.nguoi_dung_id where n.ten_dang_nhap = $1 limit 1', [
      b.ai ?? 'chu',
    ]);
    return { url: `/api/toi/phien/${p!.id}/dang-xuat`, body: {} };
  },
};
const noiZalo = { ma_ung_dung: '123456', khoa_ung_dung: 'khoa-zalo-gia', ma_lam_moi: 'lam-moi-dau' };
/** Nối sẵn với Zalo giả và chọn sẵn mẫu tin, đang tắt gửi. */
const sanZalo = async (b: Bo) => {
  await b.chu.put('/api/zalo/ket-noi', noiZalo);
  await b.chu.put('/api/zalo/mau-tin', { mau_tin: '1' });
};
const batTien = (b: Bo) => b.m.db.q(`update cau_hinh_tien_ve set kenh = 'tay', bat_tu = coalesce(bat_tu, now())`);
/** Phiếu thu chuyển khoản 1.000 đ chưa thấy tiền về. */
async function phieuCk(b: Bo) {
  await batTien(b);
  const [k] = await b.m.db.q(`select id from tai_khoan_quy where loai = 'ngan_hang' order by ten limit 1`);
  const h = await ban(b, { thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: 1000, tai_khoan_id: k!.id }] });
  return (await b.m.db.q<{ id: string }>('select id from phieu_quy where chung_tu_id = $1', [h.id]))[0]!;
}
/** Khoản tiền 5.000 đ mới khớp 1.000 đ. */
async function tienDo(b: Bo, boQua = '') {
  const p = await phieuCk(b);
  const [v] = await b.m.db.q<{ id: string }>(
    `insert into tien_ve (nguon, ma_ngoai, so_tien, noi_dung, bo_qua_ly_do, bo_qua_luc) values ('tay', $1, 5000, 'mau', $2, case when $2 = '' then null else now() end) returning id`,
    [khoa(), boQua],
  );
  await b.m.db.q('insert into khop_tien (tien_ve_id, phieu_id, so_tien) values ($1,$2,1000)', [v!.id, p.id]);
  return v!;
}
/** Ca đã ghi tiền lệch vào sổ quỹ thì để lại, vì phiếu trên sổ quỹ còn trỏ tới nó. */
const dongCa = (b: Bo) => b.m.db.q('delete from ca_lam a where not exists (select 1 from phieu_quy p where p.ca_lech_id = a.id)');
/** Mở ca sẵn cho mọi người dùng ở chi nhánh này. */
const moCa = (b: Bo) => b.m.db.q('insert into ca_lam (chi_nhanh_id, nguoi_dung_id, tien_dau_ca) select $1, id, 100000 from nguoi_dung', [b.cn]);
/** Ca đã kết, đếm thiếu 1.000 đ, chưa ghi sổ quỹ. */
const caLech = async (b: Bo) =>
  (
    await b.m.db.q<{ id: string }>(
      `insert into ca_lam (chi_nhanh_id, nguoi_dung_id, tien_dau_ca, ket_luc, tien_phai_co, tien_dem, ly_do)
        select $1, id, 100000, now(), 100000, 99000, 'Thối nhầm' from nguoi_dung where ten_dang_nhap = 'chu' returning id`,
      [b.cn],
    )
  )[0]!.id;
const datKhach = async (b: Bo) =>
  (await b.chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: b.n.khach, dong: [dong(b, { so_luong: 200_000 })] })).id as string;

/** Đường dẫn xem. */
export const XEM: Record<string, (b: Bo) => Promise<string> | string> = {
  ...Object.fromEntries(
    [
      '/api/an-ninh', '/api/ban-luu/gia', '/api/ban-luu/hang', '/api/ban-luu/khach', '/api/bang-gia', '/api/bao-hanh', '/api/ca', '/api/ca/danh-sach', '/api/ca-truc', '/api/chi-nhanh', '/api/chung-tu',
      '/api/dich-vu', '/api/do-luong', '/api/giao-hang', '/api/giao-hang/nguoi', '/api/hang-hoa', '/api/hang-hoa/tim', '/api/hoa-hong', '/api/khoan-phu', '/api/khuyen-mai', '/api/khuyen-mai/dang-chay',
      '/api/lo', '/api/loai-thu-chi', '/api/mau-in', '/api/mau-luong', '/api/may', '/api/may/xin', '/api/nguoi-dung', '/api/nguoi-dung/ten', '/api/nguoi-nop-nhan', '/api/nhan-hang',
      '/api/nhan-vien', '/api/nhan-vien-thu-chi',
      '/api/nhat-ky', '/api/nhat-ky/kiem', '/api/nhom-dieu-kien', '/api/nhom-hang', '/api/nhom-khach', '/api/nhom-ncc', '/api/phien-ban', '/api/so-quy', '/api/sua-chua',
      '/api/tai-khoan-quy', '/api/toi', '/api/toi/phien', '/api/vai-tro', '/api/voucher', '/api/voucher/dot', '/api/zalo', '/api/zalo/tin',
      '/api/tai-khoan-quy', '/api/tien-ve', '/api/tien-ve/canh-bao', '/api/tien-ve/cau-hinh', '/api/tien-ve/dem', '/api/toi', '/api/toi/phien', '/api/vai-tro', '/api/voucher',
    ].map((u) => [`GET ${u}`, () => u]), // biome-ignore format: gọn
  ),
  ...Object.fromEntries(
    [
      '/api/bao-cao/ban-hang', '/api/bao-cao/kho', '/api/bao-cao/cong-no', '/api/bao-cao/tai-chinh', '/api/bao-cao/tong-quan', '/api/doi-soat', '/api/lich-lam', '/api/lich-lam/du-kien', '/api/phan-tich/hang-hoa',
      '/api/phan-tich/khach-hang', '/api/phan-tich/kinh-doanh', '/api/thue/bang-ke', '/api/thue/mua-vao', '/api/thue/dieu-chinh',
      '/api/bao-cao/phieu-ban', '/api/bao-cao/thu-chi', '/api/bao-cao/hang-trong-ngay', '/api/bao-cao/hang-ban', '/api/bao-cao/nhap-hang', '/api/bao-cao/hang-nhap',
      '/api/bao-cao/kho-chi-tiet', '/api/bao-cao/xuat-huy', '/api/bao-cao/dat-hang',
    ].map((u) => [`GET ${u}`, () => `${u}?tu=${homNay()}&den=${homNay()}`]), // biome-ignore format: gọn
  ),
  'GET /api/bao-cao/gia-tri-kho': () => `/api/bao-cao/gia-tri-kho?den=${homNay()}`,
  'GET /api/phan-tich/khach-da-mua': () =>
    `/api/phan-tich/khach-da-mua?nhom=gioi_tinh&ten=${encodeURIComponent('Chưa rõ')}&tu=${homNay()}&den=${homNay()}`,
  'GET /api/bao-cao/phieu-ky': () => `/api/bao-cao/phieu-ky?loai=XH&tu=${homNay()}&den=${homNay()}`,
  'GET /api/bao-cao/no-ky': () => `/api/bao-cao/no-ky?doi_tuong=khach&phia=tang&tu=${homNay()}&den=${homNay()}`,
  'GET /api/bao-cao/dong-kho': () => `/api/bao-cao/dong-kho?o=vao&tu=${homNay()}&den=${homNay()}`,
  'GET /api/bao-cao/tai-chinh/so-sanh': () => `/api/bao-cao/tai-chinh/so-sanh?kieu=thang&so=12&den=${homNay()}`,
  'GET /api/bao-cao/cuoi-ngay': () => `/api/bao-cao/cuoi-ngay?tu=${homNay()}&den=${homNay()}`,
  'GET /api/nhan-vien/cham-cong': () => `/api/nhan-vien/cham-cong?thang=${THANG()}`,
  'GET /api/nhan-vien/luong': () => `/api/nhan-vien/luong?thang=${THANG()}`,
  'GET /api/nhan-vien/luong/ky': () => `/api/nhan-vien/luong/ky?thang=${THANG()}`,
  'GET /api/nhan-vien/:id/anh': async (b) =>
    `/api/nhan-vien/${(await b.chu.post('/api/nhan-vien', { ten: `Có ảnh ${so()}`, chi_nhanh_id: b.cn, anh: ANH })).id}/anh`,
  'GET /api/nhan-vien/:id/bang-luong': (b) => `/api/nhan-vien/${b.n.nv}/bang-luong`,
  'GET /api/hoa-hong/gia': (b) => `/api/hoa-hong/gia?hang=${b.n.hang.id}`,
  'GET /api/doi-tac': () => '/api/doi-tac?loai=khach',
  'GET /api/bang-gia/gia': (b) => `/api/bang-gia/gia?bang=${b.n.bg}&nhom=${b.n.nhom}&so_gia=${b.n.bg}&so_phep=nho&so_voi=nhap_cuoi`,
  'GET /api/chung-tu-dong': () => '/api/chung-tu-dong?loai=HD',
  'GET /api/chung-tu/:id': async (b) => `/api/chung-tu/${(await ban(b)).id}`,
  'GET /api/so-quy/:id': async (b) =>
    `/api/so-quy/${(await b.chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1000, dien_giai: 'Xem một phiếu' })).id}`,
  'GET /api/doi-tac/:id/anh': async (b) =>
    `/api/doi-tac/${(await b.chu.post('/api/doi-tac', { loai: 'khach', ten: `Có ảnh ${so()}`, anh: ANH })).id}/anh`,
  'GET /api/tim-ma': async (b) =>
    `/api/tim-ma?ma=${(await b.m.db.q<{ ma: string }>('select ma from doi_tac where id = any($1::uuid[]) order by ma', [[b.n.khach, b.n.ncc]])).map((d) => d.ma)}`,
  'GET /api/nguoi': () => `/api/nguoi?ten=${encodeURIComponent('Chủ cửa hàng')}`,
  'GET /api/nguoi/:id/phieu': async (b) => `/api/nguoi/${(await b.m.db.q(`select id from nguoi_dung where ten_dang_nhap = 'chu'`))[0]!.id}/phieu`,
  'GET /api/nguoi-nop-nhan/:id': async (b) => `/api/nguoi-nop-nhan/${(await b.chu.post('/api/nguoi-nop-nhan', { ten: `Người nộp ${so()}` })).id}`,
  'GET /api/doi-tac/:id/so-diem': (b) => `/api/doi-tac/${b.n.khach}/so-diem`,
  'GET /api/ban-hang/no-qua-han/:id': (b) => `/api/ban-hang/no-qua-han/${b.n.khach}`,
  'GET /api/doi-tac/:id/so-no': (b) => `/api/doi-tac/${b.n.khach}/so-no`,
  'GET /api/doi-tac/:id/hang-hoa': (b) => `/api/doi-tac/${b.n.khach}/hang-hoa`,
  'GET /api/doi-tac/:id/dang-co': (b) => `/api/doi-tac/${b.n.khach}/dang-co`,
  'GET /api/doi-tac/:id/voucher': (b) => `/api/doi-tac/${b.n.khach}/voucher`,
  'GET /api/dat-hang/:id/con-thieu': async (b) => `/api/dat-hang/${await datKhach(b)}/con-thieu`,
  'GET /api/sua-chua/:id': async (b) => `/api/sua-chua/${(await lam.nhan(b)).id}`,
  'GET /api/hang-hoa/:id': (b) => `/api/hang-hoa/${b.n.hang.id}`,
  'GET /api/hang-hoa/:id/anh': async (b) => `/api/hang-hoa/${(await taoHang(b.chu, `Có ảnh ${so()}`, { anh: ANH })).id}/anh`,
  'GET /api/hang-hoa/:id/lo': (b) => `/api/hang-hoa/${b.n.hang.id}/lo`,
  'GET /api/hang-hoa/:id/the-kho': (b) => `/api/hang-hoa/${b.n.hang.id}/the-kho`,
  'GET /api/hang-hoa/:id/don-cho': (b) => `/api/hang-hoa/${b.n.hang.id}/don-cho`,
  'GET /api/hang-hoa/:id/dung-o': (b) => `/api/hang-hoa/${b.n.hang.id}/dung-o`,
  'GET /api/hang-hoa/:id/doi-tac': (b) => `/api/hang-hoa/${b.n.hang.id}/doi-tac?loai=khach`,
  'GET /api/lo/:id/lich-su': async (b) => {
    const h = await taoHang(b.chu, `Theo lô ${so()}`, { theo_doi: 'lo' });
    const so_lo = `L${so()}`;
    await b.chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ncc_id: b.n.ncc, dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 100, lo: [{ so_lo, so_luong: 5 }] }] }); // biome-ignore format: gọn
    const [l] = await b.m.db.q('select id from lo_hang where so_lo = $1', [so_lo]);
    return `/api/lo/${l!.id}/lich-su`;
  },
  'GET /api/zalo/khach/:id': (b) => `/api/zalo/khach/${b.n.khach}`,
  'GET /api/tien-ve/:id/goi-y': async (b) => `/api/tien-ve/${(await tienDo(b)).id}/goi-y`,
  'GET /api/khuyen-mai/cua-khach': (b) => `/api/khuyen-mai/cua-khach?khach=${b.n.khach}`,
  'GET /api/voucher/tra': async (b) => {
    const ma = `TRA${so()}`;
    await b.chu.post('/api/voucher', { so_luong: 1, giam: 1000, den_ngay: homNay(), ma });
    return `/api/voucher/tra?ma=${ma}`;
  },
};
const ANH = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** Mọi đường dẫn máy chủ đang có, đọc thẳng từ bảng đường của Hono chứ không từ danh sách viết tay. */
export const moiDuong = (app: Hono<never> | May['app']) =>
  [...new Set(app.routes.filter((r) => r.method !== 'ALL' && r.path.startsWith('/api/')).map((r) => `${r.method} ${r.path}`))].sort();

export async function bo(m: May, cn = m.a): Promise<Bo> {
  await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'chu' on conflict do nothing`, [m.b]);
  const chu = await m.vao('chu', cn);
  const kia = cn === m.a ? m.b : m.a;
  const n = await nen(chu, cn);
  await (await m.vao('chu', kia)).post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, da_tra: 600_000, dong: [{ don_vi_id: n.hang.dv, so_luong: 1000, don_gia: 600 }] }); // biome-ignore format: gọn
  return { m, chu, cn, kia, n };
}
export const chuanBi = async (b: Bo, d: string): Promise<Lenh & { method: string }> => {
  const method = d.split(' ')[0]!;
  return method === 'GET' ? { method, url: await XEM[d]!(b) } : { method, ...(await GHI[d]!(b)) };
};
