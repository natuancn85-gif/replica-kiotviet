// Hồ sơ và mức lương nhân viên: kiểm dữ liệu nhận vào, ô nào giấu với ai, chỗ duy nhất ghi mức lương.
import { z } from 'zod';
import type { NhanVien } from '../shared/kieu.ts';
import { zAnh } from './anh.ts';
import { zTien } from './chung-tu.ts';
import type { Tx } from './db.ts';
import { chu, zCccd, zNgaySinh } from './ho-so.ts';
import { Loi, sai, vuong } from './loi.ts';
import { co, type NguCanh, tien } from './ngu-canh.ts';

const o300 = chu(300).default('');
/** Các ô thêm sau không có mặc định: nơi gọi không gửi thì hồ sơ giữ nguyên ô đó. */
const O_THEM = {
  ma_cham_cong: chu(40).optional(),
  ngay_sinh: zNgaySinh.optional(),
  gioi_tinh: z.enum(['', 'nam', 'nu']).optional(),
  dia_chi: chu(300).optional(),
  khu_vuc: chu(100).optional(),
  phuong_xa: chu(100).optional(),
  facebook: chu(300).optional(),
  anh: zAnh.optional(),
  cccd: zCccd.optional(),
  so_tai_khoan: chu(40)
    .transform((s) => s.replace(/[ .-]/g, ''))
    .pipe(z.string().regex(/^[0-9A-Za-z]{0,30}$/, 'Số tài khoản chỉ gồm chữ và số'))
    .optional(),
  ngan_hang: chu(100).optional(),
  chu_tai_khoan: chu(200).optional(),
};
type OThem = keyof typeof O_THEM;
/** Căn cước và tài khoản nhận lương: chỉ người được xem lương thấy và sửa, người chấm công thì không. */
const O_KIN = ['cccd', 'so_tai_khoan', 'ngan_hang', 'chu_tai_khoan'] as const satisfies OThem[];

export const zNv = z.object({
  ma: chu(40).default(''),
  ten: chu(200).min(1, 'Chưa nhập tên nhân viên'),
  sdt: chu(20).default(''),
  email: o300,
  phong_ban: o300,
  chuc_danh: o300,
  ghi_chu: o300,
  ngay_vao: z.iso.date().nullish(),
  chi_nhanh_id: z.uuid(),
  chi_nhanh: z.array(z.uuid()).default([]),
  nguoi_dung_id: z.uuid().nullish(),
  hoat_dong: z.boolean().default(true),
  ...O_THEM,
});
type NvVao = z.infer<typeof zNv>;

const tenKhoan = chu(100).min(1, 'Tên khoản đang trống');
export const zMuc = z.object({
  loai_luong: z.enum(['cong', 'gio', 'ca', 'thang']).default('cong'),
  muc_luong: zTien,
  he_so_them: z.number().int().min(0).max(500).default(150),
  hoa_hong: z.coerce.number().min(0).max(100).default(0),
  bang_hoa_hong_id: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  phu_cap: z
    .array(z.object({ ten: tenKhoan, kieu: z.enum(['thang', 'cong']), so: zTien }))
    .max(20)
    .default([]),
  giam_tru: z
    .array(z.object({ ten: tenKhoan, kieu: z.enum(['thang', 'lan_muon', 'phut_muon']), so: zTien }))
    .max(20)
    .default([]),
  thuong_muc: z
    .array(z.object({ tu: zTien.min(1, 'Mức doanh thu phải lớn hơn 0'), thuong: zTien }))
    .max(20)
    .default([]),
});
export type MucVao = z.infer<typeof zMuc>;

/** Cột mức lương của bảng nhan_vien tên `n`, gộp lại đúng hình dạng của mẫu lương để so hai bên. */
export const MUC_NV = `jsonb_build_object('loai_luong', n.loai_luong, 'muc_luong', n.muc_luong, 'he_so_them', n.he_so_them, 'hoa_hong', n.hoa_hong, 'bang_hoa_hong_id', n.bang_hoa_hong_id, 'phu_cap', n.phu_cap, 'giam_tru', n.giam_tru, 'thuong_muc', n.thuong_muc)`;
/** Người của chi nhánh $1. */
export const O_CN = 'exists (select 1 from nhan_vien_chi_nhanh k where k.nhan_vien_id = n.id and k.chi_nhanh_id = $1)';
/** Cột đủ để tính và trả lương. Không kèm căn cước, địa chỉ, ngày sinh, ảnh. */
export const COT_LUONG =
  'n.id, n.ma, n.ten, n.sdt, n.email, n.phong_ban, n.chuc_danh, n.ghi_chu, n.ngay_vao::text, n.chi_nhanh_id, n.nguoi_dung_id, n.hoat_dong, n.tao_luc, n.loai_luong, n.muc_luong, n.he_so_them, n.hoa_hong, n.bang_hoa_hong_id, n.phu_cap, n.giam_tru, n.thuong_muc, n.so_tai_khoan, n.ngan_hang, n.chu_tai_khoan';
/** Ảnh nặng nên chỉ báo có hay không; `anh_ban` đổi theo nội dung ảnh. */
export const COT_NV = `${COT_LUONG}, n.ma_cham_cong, n.cccd, n.ngay_sinh::text, n.gioi_tinh, n.dia_chi, n.khu_vuc, n.phuong_xa, n.facebook, n.mau_luong_id, n.anh <> '' as co_anh, left(md5(n.anh), 8) as anh_ban`;

const O_LUONG = [
  ...O_KIN,
  'muc_luong',
  'hoa_hong',
  'phu_cap',
  'giam_tru',
  'thuong_muc',
  'he_so_them',
  'bang_hoa_hong',
  'bang_hoa_hong_id',
  'mau_luong',
  'mau_luong_id',
  'no_ung',
] as const satisfies (keyof NhanVien)[];
/** Bỏ các ô tiền lương, căn cước, tài khoản với người không được xem lương. */
export function anLuong(x: NguCanh, ds: NhanVien[]): NhanVien[] {
  if (co(x, 'luong.xem')) return ds;
  const kin: readonly string[] = O_LUONG;
  return ds.map((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !kin.includes(k))) as unknown as NhanVien);
}

/** Các ô thêm sau mà lần gửi này có đổi, đã kiểm quyền và kiểm trùng mã chấm công. */
export async function oThem(t: Tx, x: NguCanh, b: NvVao, id: string | null): Promise<Partial<Pick<NvVao, OThem>>> {
  if (O_KIN.some((k) => b[k] !== undefined) && !co(x, 'luong.xem'))
    throw new Loi(403, 'Số căn cước và tài khoản nhận lương chỉ người được xem lương mới sửa được');
  if (b.ma_cham_cong) {
    // Hai máy cùng ghi một mã thì phải xếp hàng, vì bảng không có chỉ mục duy nhất cho ô này.
    await t.q(`select pg_advisory_xact_lock(hashtextextended('ma_cham_cong', 4))`);
    const [r] = await t.q<{ ten: string; o_day: boolean }>(
      `select n.ten, ${O_CN} as o_day from nhan_vien n where lower(n.ma_cham_cong) = lower($2) and n.id is distinct from $3 limit 1`,
      [x.cn, b.ma_cham_cong, id],
    );
    if (r) throw vuong(`Mã chấm công ${b.ma_cham_cong} đã dùng cho ${r.o_day ? r.ten : 'một người ở chi nhánh khác'}`);
  }
  return Object.fromEntries((Object.keys(O_THEM) as OThem[]).filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
}

/** Bảng hoa hồng ghi trong mức lương phải có thật. */
export async function kiemBangHh(t: Tx, id: string | null) {
  if (id && !(await t.q('select 1 from bang_hoa_hong where id = $1 for share', [id])).length)
    throw sai('Bảng hoa hồng này không còn. Hãy chọn bảng khác');
}
export const taMuc = (b: Pick<MucVao, 'muc_luong' | 'loai_luong' | 'bang_hoa_hong_id' | 'hoa_hong'>) =>
  `${tien(b.muc_luong)} một ${{ cong: 'công', gio: 'giờ', ca: 'ca', thang: 'tháng' }[b.loai_luong]}, hoa hồng ${b.bang_hoa_hong_id ? 'theo bảng' : `${b.hoa_hong}%`}`;
/** Ghi mức lương cho những người này. */
export const ghiMuc = (t: Tx, nv: string[], b: MucVao) =>
  t.q(
    'update nhan_vien set loai_luong=$2, muc_luong=$3, he_so_them=$4, hoa_hong=$5, bang_hoa_hong_id=$6, phu_cap=$7::jsonb, giam_tru=$8::jsonb, thuong_muc=$9::jsonb where id = any($1::uuid[])',
    [
      nv,
      b.loai_luong,
      b.muc_luong,
      b.he_so_them,
      b.hoa_hong,
      b.bang_hoa_hong_id,
      JSON.stringify(b.phu_cap),
      JSON.stringify(b.giam_tru),
      JSON.stringify(b.thuong_muc),
    ],
  );
