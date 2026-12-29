// Phần chung của phiếu thu, phiếu chi và phiếu mua dịch vụ: loại thu chi, người nộp nhận, nhân viên thu chi, chuyển quỹ.
import { z } from 'zod';
import type { BangQuy, Tx } from './db.ts';
import { Loi, sai, vuong } from './loi.ts';
import { cheSdt, co, type NguCanh, nhatKy, tien } from './ngu-canh.ts';
import { conUng, daoQuy, ghiNo, ghiQuy } from './so-cai.ts';

export const DOI_TUONG = ['khach', 'ncc', 'giao_hang', 'nhan_vien', 'khac'] as const;
type DoiTuong = (typeof DOI_TUONG)[number];
const zId = z.uuid();
export const zChu = z.string().trim().max(300).default('');
/** `nguoi_id` là mã hồ sơ, đọc theo `doi_tuong`. Không có hồ sơ thì chỉ ghi tên ở `nguoi`. */
export const zNguoi = z.object({
  doi_tuong: z.enum(['', ...DOI_TUONG]).default(''),
  nguoi_id: zId.nullish(),
  nguoi: zChu,
  nguoi_lam_id: zId.nullish(),
});

const TEN_DT: Record<DoiTuong, string> = {
  khach: 'Khách',
  ncc: 'Nhà cung cấp',
  giao_hang: 'Bên giao hàng',
  nhan_vien: 'Nhân viên',
  khac: 'Người nộp, nhận',
};
/** Ô lọc loại thu chi: loại máy ghi (ban_hang, thu_no...) hoặc `tu:` kèm mã loại tự đặt. `khac` là phiếu lập tay chưa ghi loại. */
export const zLoaiQuy = z.string().regex(/^([a-z][a-z_]{0,19}|tu:[0-9a-f-]{36})$/);
export function locLoaiQuy(l: { them(sql: string, ...v: unknown[]): unknown }, loai: string) {
  if (loai.startsWith('tu:')) l.them('p.loai_thu_chi_id = ?', zId.parse(loai.slice(3)));
  else if (loai === 'khac') l.them(`p.loai = 'khac' and p.loai_thu_chi_id is null`);
  else l.them('p.loai = ?', loai);
}

export interface NguoiDaKiem {
  ten: string;
  doiTac: string | null;
  nhanVien: string | null;
  nguoiNop: string | null;
}
/** Hồ sơ phải có thật và thuộc chi nhánh đang làm. Đây chỉ là thông tin trên phiếu, không đụng tới công nợ. */
export async function kiemNguoi(t: Tx, x: NguCanh, b: { doi_tuong: string; nguoi_id?: string | null; nguoi: string }): Promise<NguoiDaKiem> {
  const id = b.nguoi_id;
  if (!id) return { ten: b.nguoi, doiTac: null, nhanVien: null, nguoiNop: null };
  if (!b.doi_tuong) throw sai('Chưa chọn đối tượng nộp, nhận');
  const loai = b.doi_tuong as DoiTuong;
  const cau =
    loai === 'nhan_vien'
      ? 'select n.ten from nhan_vien n join nhan_vien_chi_nhanh k on k.nhan_vien_id = n.id and k.chi_nhanh_id = $2 where n.id = $1'
      : loai === 'khac'
        ? 'select ten from nguoi_nop_nhan where id = $1 and chi_nhanh_id = $2 and hoat_dong'
        : 'select ten from doi_tac where id = $1 and chi_nhanh_id = $2 and loai = $3';
  const [r] = await t.q<{ ten: string }>(cau, loai === 'nhan_vien' || loai === 'khac' ? [id, x.cn] : [id, x.cn, loai]);
  if (!r) throw sai(`${TEN_DT[loai]} này không có hoặc không thuộc chi nhánh này. Hãy chọn lại`);
  return {
    ten: r.ten,
    doiTac: ['khach', 'ncc', 'giao_hang'].includes(loai) ? id : null,
    nhanVien: loai === 'nhan_vien' ? id : null,
    nguoiNop: loai === 'khac' ? id : null,
  };
}

/** Nhân viên thu, chi phải là người dùng của chi nhánh. Trống là người lập phiếu. */
export async function kiemNguoiLam(t: Tx, x: NguCanh, id: string | null | undefined) {
  if (!id || id === x.nd.id) return null;
  const [n] = await t.q(
    `select 1 from nguoi_dung n where n.id = $1 and n.hoat_dong and (n.vai_tro = 'chu' or exists (select 1 from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = $2))`,
    [id, x.cn],
  );
  if (!n) throw sai('Nhân viên này không còn làm ở chi nhánh này. Hãy chọn người khác');
  return id;
}

/** Loại đang dùng và đúng chiều. Khóa dòng để không ai đổi, xóa loại đúng lúc đang ghi phiếu. */
export async function kiemLoai(t: Tx, id: string, chieu: 'thu' | 'chi') {
  const [l] = await t.q<{ id: string; ten: string; chieu: string; hach_toan: boolean; hoat_dong: boolean }>(
    'select id, ten, chieu, hach_toan, hoat_dong from loai_thu_chi where id = $1 for share',
    [id],
  );
  if (!l || l.chieu !== chieu) throw sai(`Không thấy loại ${chieu} này. Hãy chọn lại`);
  if (!l.hoat_dong) throw vuong(`Loại ${l.ten} đã ngừng dùng. Hãy chọn loại khác`);
  return l;
}

// ---------------------------------------------------------------- thông tin người nộp, nhận khi xem

/** Nối hồ sơ người nộp, nhận cho bảng `b` (phieu_quy hoặc chung_tu). Bảng không có cột nhan_vien_id thì đưa 'null::uuid'. */
export const NOI_NGUOI = (b: string, nv = `${b}.nhan_vien_id`) =>
  `left join doi_tac d on d.id = ${b}.doi_tac_id left join nguoi_nop_nhan w on w.id = ${b}.nguoi_nop_id left join nhan_vien v on v.id = ${nv}`;
export const COT_NGUOI = `coalesce(w.ma, v.ma, d.ma) as ma_nguoi, coalesce(w.sdt, v.sdt, d.sdt) as sdt_nguoi, coalesce(w.dia_chi, v.dia_chi, d.dia_chi) as dia_chi_nguoi`;
/** Phiếu do máy ghi không có cột đối tượng, nên suy từ hồ sơ và loại phiếu. */
export const NHOM_NGUOI = `case when p.doi_tuong <> '' then p.doi_tuong when p.doi_tac_id is not null then d.loai when p.nhan_vien_id is not null then 'nhan_vien'
  when p.loai in ('ban_hang','tra_hang','dat_coc','sua_chua','ban_voucher') then 'khach' when p.loai in ('nhap_hang','tra_nhap') then 'ncc' else '' end`;

interface CoNguoi {
  sdt_nguoi: string | null;
  dia_chi_nguoi: string | null;
}
/**
 * Điện thoại, địa chỉ trong danh sách. Số của khách chỉ hiện đủ cho người được xuất dữ liệu: danh sách không trừ vào mức xem khách
 * mỗi ngày, nên không được là đường lấy số thứ hai. Muốn xem đủ thì mở chi tiết phiếu.
 */
export function cheNguoi<T extends CoNguoi>(x: NguCanh, r: T, nhom: string): T {
  const xuat = co(x, 'du_lieu.xuat');
  if (nhom === 'khach') {
    const che = cheSdt({ ...x, nd: { ...x.nd, quyen: new Set() } }, r.sdt_nguoi);
    return { ...r, sdt_nguoi: xuat ? r.sdt_nguoi : che, dia_chi_nguoi: xuat || co(x, 'khach.sua') ? r.dia_chi_nguoi : '' };
  }
  const duoc =
    nhom === 'nhan_vien'
      ? co(x, 'cham_cong.sua') || co(x, 'luong.xem')
      : nhom === 'khac'
        ? co(x, 'quy.xem') || co(x, 'quy.lap')
        : xuat || co(x, 'ncc.sua') || co(x, 'nhap.tao') || co(x, 'giao_hang.sua');
  if (!duoc) return { ...r, sdt_nguoi: '', dia_chi_nguoi: '' };
  // Nhà cung cấp, bên giao hàng: che số như ở danh sách của họ.
  return nhom === 'ncc' || nhom === 'giao_hang' ? { ...r, sdt_nguoi: cheSdt(x, r.sdt_nguoi) } : r;
}

// ---------------------------------------------------------------- chuyển quỹ

export const zChuyenQuy = z.object({
  khoa_lap: zId,
  tu_id: zId,
  den_id: zId,
  so_tien: z.number().int().min(1, 'Số tiền phải lớn hơn 0').max(1e12),
  ghi_chu: zChu,
  nguoi_lam_id: zId.nullish(),
  cho_quy_am: z.boolean().default(false),
});
/** R16 cho phiếu thu chi: gửi lại cùng khóa thì nhận lại phiếu đã ghi, không ghi lần hai. Khóa của người khác thì từ chối, giống daGhi của chứng từ. */
export async function quyDaGhi(t: Tx, x: NguCanh, khoa: string): Promise<{ id: string; ma: string } | undefined> {
  await t.q('select pg_advisory_xact_lock(hashtextextended($1, 0))', [khoa]);
  const [r] = await t.q<{ id: string; ma: string; nguoi_tao_id: string }>('select id, ma, nguoi_tao_id from phieu_quy where khoa_lap = $1', [khoa]);
  if (!r) return undefined;
  if (r.nguoi_tao_id !== x.nd.id) throw vuong('Khóa lập phiếu đã được dùng');
  return { id: r.id, ma: r.ma };
}
const CACH: Record<string, string> = { tien_mat: 'tien_mat', ngan_hang: 'chuyen_khoan', vi: 'vi' };
/** Hai phiếu trong một giao dịch: chi ở quỹ đi, thu ở quỹ đến. Tổng tiền của cửa hàng không đổi. */
export async function chuyenQuy(t: Tx, x: NguCanh, b: z.infer<typeof zChuyenQuy>) {
  const cu = await quyDaGhi(t, x, b.khoa_lap);
  if (cu) return { ...cu, ma_thu: (await t.q<{ ma: string }>('select ma from phieu_quy where chuyen_tu_id = $1', [cu.id]))[0]?.ma };
  if (b.tu_id === b.den_id) throw sai('Hãy chọn hai quỹ khác nhau');
  const tk = await t.q<{ id: string; loai: string; ten: string; hoat_dong: boolean }>(
    'select id, loai, ten, hoat_dong from tai_khoan_quy where id = any($1::uuid[])',
    [[b.tu_id, b.den_id]],
  );
  const [tu, den] = [b.tu_id, b.den_id].map((i) => tk.find((k) => k.id === i));
  if (!tu || !den) throw sai('Không thấy quỹ này. Hãy chọn lại');
  for (const k of [tu, den]) if (!k.hoat_dong) throw vuong(`${k.ten} đã ngừng dùng. Hãy chọn quỹ khác`);
  const chung = {
    chiNhanh: x.cn,
    soTien: b.so_tien,
    loai: 'chuyen_quy',
    dienGiai: `Chuyển từ ${tu.ten} sang ${den.ten}`,
    ghiChu: b.ghi_chu,
    nguoiTao: x.nd.id,
    nguoiLam: await kiemNguoiLam(t, x, b.nguoi_lam_id),
  };
  const chi = await ghiQuy(t, {
    ...chung,
    khoaLap: b.khoa_lap,
    chieu: 'chi',
    phuongThuc: CACH[tu.loai],
    taiKhoan: tu.id,
    choQuyAm: b.cho_quy_am,
  });
  const thu = await ghiQuy(t, { ...chung, chieu: 'thu', phuongThuc: CACH[den.loai], taiKhoan: den.id, chuyenTu: chi.id });
  await nhatKy(t, x, 'so_quy', `Chuyển quỹ ${chi.ma}, ${thu.ma}: ${tien(b.so_tien)} từ ${tu.ten} sang ${den.ten}`);
  return { ...chi, ma_thu: thu.ma };
}

// ---------------------------------------------------------------- hủy phiếu lập tay

/** Khóa phiếu, và cả phiếu kia nếu là chuyển quỹ. Luôn khóa phiếu chi trước để hai người cùng hủy không khóa chéo nhau. */
async function khoaPhieu(t: Tx, x: NguCanh, id: string) {
  const ds = await t.q<BangQuy>(
    `select * from phieu_quy where id = $1 or chuyen_tu_id = $1 or id = (select chuyen_tu_id from phieu_quy where id = $1) order by chieu for update`,
    [id],
  );
  const p = ds.find((r) => r.id === id);
  if (!p || p.chi_nhanh_id !== x.cn) throw new Loi(404, 'Không thấy phiếu ở chi nhánh này');
  return { p, cap: ds.filter((r) => r.id !== id) };
}

/**
 * Hủy phiếu thì trả lại đúng số đã ghi vào sổ nợ (bên giao hàng có thể ghi ngược dấu), kể cả phần chiết khấu cho cùng lúc.
 * Dòng chiết khấu nối với phiếu bằng mã phiếu; lúc trả lại vẫn ghi là chiết khấu để báo cáo kết quả kinh doanh trừ đúng dòng.
 */
async function traLaiNo(t: Tx, p: BangQuy, huy: { id: string; ma: string }) {
  const [n] = await t.q<{ tien: number; chiet_khau: number }>(
    `select coalesce(sum(so_tien) filter (where phieu_id = $1), 0)::bigint as tien, coalesce(sum(so_tien) filter (where loai = 'chiet_khau' and ma = $2), 0)::bigint as chiet_khau
      from so_no where doi_tac_id = $3`,
    [p.id, p.ma, p.doi_tac_id],
  );
  const chung = { doiTac: p.doi_tac_id!, ma: huy.ma, ghiChu: `Hủy ${p.ma}` };
  await ghiNo(t, { ...chung, loai: 'huy', soTien: -n!.tien, phieu: huy.id });
  await ghiNo(t, { ...chung, loai: 'chiet_khau', soTien: -n!.chiet_khau });
}

/** Phiếu mà chính người lập hủy được dù không có quyền hủy chứng từ: phiếu lập tay, chuyển quỹ, ghi tiền thừa thiếu của ca. */
const TU_HUY = ['khac', 'chuyen_quy', 'lech_ca'];
/** Người đang xem được hủy phiếu `p`. Màn hình hỏi cùng luật này, để không mời bấm rồi mới báo không có quyền. */
export const duocHuyQuy = (x: NguCanh, p: Pick<BangQuy, 'nguoi_tao_id' | 'loai'>) =>
  co(x, 'chung_tu.huy') || (p.nguoi_tao_id === x.nd.id && TU_HUY.includes(p.loai));

export async function huyPhieuQuy(t: Tx, x: NguCanh, id: string) {
  const { p, cap } = await khoaPhieu(t, x, id);
  if (p.chung_tu_id) throw vuong('Phiếu này sinh ra từ chứng từ. Hãy hủy chứng từ đó');
  if (p.dao_cua_id) throw vuong('Đây là phiếu hủy, không hủy tiếp được');
  if (!duocHuyQuy(x, p)) throw new Loi(403, 'Bạn không có quyền hủy phiếu này');
  if (p.loai === 'tam_ung' && (await conUng(t, p.nhan_vien_id!, p.chi_nhanh_id)) < p.so_tien)
    throw vuong('Bảng lương đã chốt có trừ khoản ứng này. Bỏ chốt lương trước');
  if (p.loai === 'ban_voucher') throw vuong('Phiếu này sinh ra từ lần bán voucher. Hãy mở màn Voucher và hủy voucher đó');
  if (p.loai === 'sua_chua') throw vuong('Phiếu này sinh ra từ phiếu sửa chữa. Hãy mở lại phiếu sửa chữa đó');
  if (p.doi_tac_id) await t.q('select 1 from doi_tac where id = $1 for update', [p.doi_tac_id]);
  const m = await daoQuy(t, p, x.nd.id);
  for (const c of cap) await daoQuy(t, c, x.nd.id);
  if (p.loai === 'thu_no' || p.loai === 'tra_no') await traLaiNo(t, p, m);
  await nhatKy(t, x, 'so_quy', `Hủy phiếu ${[p, ...cap].map((r) => r.ma).join(', ')}, ${tien(p.so_tien)}`);
  return m;
}
