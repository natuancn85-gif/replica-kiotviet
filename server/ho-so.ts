// Hồ sơ khách, nhà cung cấp, bên giao hàng: kiểm dữ liệu nhận vào, chỗ duy nhất ghi hồ sơ, và ô nào phải giấu với ai.
import { z } from 'zod';
import { cauThieu, oConThieu } from '../shared/ho-so.ts';
import type { DoiTac, XuatHd } from '../shared/kieu.ts';
import type { Quyen } from '../shared/quyen.ts';
import { boDau } from '../shared/tinh.ts';
import { zAnh } from './anh.ts';
import { zTien } from './chung-tu.ts';
import type { Tx } from './db.ts';
import { Loi, sai, vuong } from './loi.ts';
import { cheSdt, co, docThietLap, type NguCanh } from './ngu-canh.ts';
import { layMa } from './so-cai.ts';
import { xemKhach } from './xem-khach.ts';
import { doiSoKhach } from './zalo.ts';

export const TEN_LOAI: Record<string, string> = { khach: 'khách hàng', ncc: 'nhà cung cấp', giao_hang: 'đối tác giao hàng' };
const MA_LOAI = { khach: 'KH', ncc: 'NCC', giao_hang: 'GH' };
export const quyenSua = (loai: string): Quyen => (loai === 'khach' ? 'khach.sua' : loai === 'ncc' ? 'ncc.sua' : 'giao_hang.sua');
export function duocXem(x: NguCanh, loai: string) {
  const du: Quyen[] =
    loai === 'khach' ? ['khach.sua', 'khach.no', 'ban.tao'] : loai === 'ncc' ? ['ncc.sua', 'nhap.tao'] : ['giao_hang.sua', 'ban.tao'];
  return du.some((q) => co(x, q));
}
export function canXem(x: NguCanh, loai: string) {
  if (!duocXem(x, loai)) throw new Loi(403, 'Bạn không có quyền xem danh sách này');
}
/** Ai được xem đủ hồ sơ: căn cước, ngày sinh, email, thông tin xuất hóa đơn. Cùng mức với xem đủ số điện thoại. */
export const xemDu = (x: NguCanh, loai: string) => co(x, quyenSua(loai)) || co(x, 'du_lieu.xuat');

// ---------------------------------------------------------------- dữ liệu nhận vào
export const chu = (dai: number) => z.string().trim().max(dai);
export const zSdt = chu(20)
  .regex(/^[0-9+ .-]*$/, 'Số điện thoại chỉ gồm số')
  .transform((s) => s.replace(/[ .-]/g, ''));
export const zCccd = chu(20)
  .transform((s) => s.replace(/[ .]/g, ''))
  .pipe(z.string().regex(/^(\d{9}|\d{12})?$/, 'Số căn cước gồm 12 số, chứng minh thư cũ gồm 9 số'));
const homNayVN = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
export const zNgaySinh = z.iso
  .date('Ngày sinh không đúng')
  .refine((s) => s >= '1900-01-01' && s <= homNayVN(), 'Ngày sinh phải từ năm 1900 đến hôm nay')
  .nullable();
/** Ô trống thì không lưu, để hồ sơ không ghi gì vẫn là `{}`. */
const zXuatHd = z
  .strictObject({
    ten_nguoi_mua: chu(200),
    ten_cong_ty: chu(300),
    ma_so_thue: chu(20).regex(/^[0-9-]*$/, 'Mã số thuế chỉ gồm số và dấu gạch'),
    dia_chi: chu(300),
    khu_vuc: chu(100),
    phuong_xa: chu(100),
    cccd: zCccd,
    ho_chieu: chu(20).regex(/^[0-9A-Za-z]*$/, 'Số hộ chiếu chỉ gồm chữ và số'),
    email: chu(200).regex(/^([^\s@]+@[^\s@]+)?$/, 'Email nhận hóa đơn chưa đúng'),
    sdt: zSdt,
    ngan_hang: chu(100),
    so_tai_khoan: chu(30).regex(/^[0-9A-Za-z]*$/, 'Số tài khoản chỉ gồm chữ và số'),
  })
  .partial()
  .transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as XuatHd);
const zNoiNhan = z.strictObject({
  ten: chu(200).default(''),
  sdt: zSdt.default(''),
  dia_chi: chu(300).min(1, 'Nơi nhận hàng chưa có địa chỉ'),
  khu_vuc: chu(100).default(''),
  phuong_xa: chu(100).default(''),
});
const o300 = chu(300).default('');
export const zLoai = z.enum(['khach', 'ncc', 'giao_hang']);
/** Các ô thêm sau không có mặc định: nơi gọi không gửi thì hồ sơ cũ giữ nguyên ô đó. */
export const zHoSo = z.object({
  loai: zLoai,
  ma: chu(40).default(''),
  ten: chu(200).min(1, 'Chưa nhập tên'),
  sdt: zSdt.default(''),
  dia_chi: o300,
  email: o300,
  ma_so_thue: o300,
  nhom: o300,
  ghi_chu: o300,
  no_toi_da: zTien.default(0),
  sdt2: zSdt.optional(),
  ngay_sinh: zNgaySinh.optional(),
  gioi_tinh: z.enum(['', 'nam', 'nu']).optional(),
  facebook: chu(300).optional(),
  khu_vuc: chu(100).optional(),
  phuong_xa: chu(100).optional(),
  loai_khach: z.enum(['ca_nhan', 'cong_ty']).optional(),
  ten_cong_ty: chu(300).optional(),
  cccd: zCccd.optional(),
  anh: zAnh.optional(),
  phu_trach_id: z.uuid().nullable().optional(),
  nhom_phu: z.array(chu(100).min(1, 'Tên nhóm đang trống')).max(20, 'Một khách thuộc tối đa 20 nhóm').optional(),
  xuat_hd: zXuatHd.optional(),
  dia_chi_khac: z.array(zNoiNhan).max(20, 'Mỗi khách ghi tối đa 20 nơi nhận hàng').optional(),
});
export type HoSoVao = z.infer<typeof zHoSo>;

// ---------------------------------------------------------------- đọc
/** Dòng hồ sơ đọc bằng cotHoSo: không kèm nội dung ảnh. */
export type DongHoSo = Omit<DoiTac, 'nhom_giam' | 'nhom_bang_gia' | 'cho_thu_ho' | 'tong_mua' | 'tao_luc'> & { tao_luc: Date };
const COT =
  'id loai chi_nhanh_id ma ten sdt sdt2 dia_chi khu_vuc phuong_xa email facebook ma_so_thue ten_cong_ty cccd loai_khach gioi_tinh nhom nhom_phu ghi_chu no diem no_toi_da hoat_dong tao_luc phu_trach_id nguoi_tao_id xuat_hd dia_chi_khac cung_la_id'.split(
    ' ',
  );
/** Ảnh nặng nên chỉ báo có hay không; `anh_ban` đổi theo nội dung ảnh. */
export const cotHoSo = (d: string) =>
  `${COT.map((c) => `${d}.${c}`).join(', ')}, ${d}.ngay_sinh::text as ngay_sinh, ${d}.anh <> '' as co_anh, left(md5(${d}.anh), 8) as anh_ban`;

export async function khoaDoiTac(t: Tx, x: NguCanh, id: string) {
  const [d] = await t.q<DongHoSo>(`select ${cotHoSo('d')} from doi_tac d where d.id = $1 for update`, [id]);
  if (!d || d.chi_nhanh_id !== x.cn) throw new Loi(404, 'Không thấy đối tác ở chi nhánh này');
  return d;
}

/** Hồ sơ gửi ra màn hình: bỏ ô cá nhân với người không được xem đủ, rồi che số điện thoại. */
export async function hoSo<T extends DongHoSo>(x: NguCanh, ds: T[]): Promise<T[]> {
  const loai = ds[0]?.loai;
  if (!loai) return ds;
  const giau: Partial<DongHoSo> = {
    ngay_sinh: null,
    gioi_tinh: '',
    facebook: '',
    cccd: '',
    xuat_hd: {},
    dia_chi_khac: [],
    co_anh: false,
    ...(loai === 'khach' ? { email: '', ma_so_thue: '', khu_vuc: '', phuong_xa: '', ten_cong_ty: '' } : {}),
  };
  const bo = xemDu(x, loai) ? ds : ds.map((d) => ({ ...d, ...giau }));
  if (loai === 'khach') return xemKhach(x, bo, (d) => d.id);
  // Nhà cung cấp, bên giao hàng không tính vào mức xem khách mỗi ngày. Người sửa được hồ sơ thì thấy đủ số, để lưu lại không gửi số đã che.
  return xemDu(x, loai) ? bo : bo.map((d) => ({ ...d, sdt: cheSdt(x, d.sdt) ?? '', sdt2: cheSdt(x, d.sdt2) ?? '' }));
}

// ---------------------------------------------------------------- ghi
/** Nhóm có giảm giá hoặc bảng giá riêng thì xếp khách vào nhóm cũng là cho giảm giá. */
async function canXepNhom(t: Tx, x: NguCanh, nhom: string) {
  if (!nhom || co(x, 'ban.giam_gia')) return;
  if ((await t.q('select 1 from nhom_khach where ten = $1 and (giam > 0 or bang_gia_id is not null)', [nhom])).length)
    throw new Loi(403, `Nhóm ${nhom} được giảm giá. Cần người có quyền giảm giá xếp khách vào nhóm này`);
}

/** Một số điện thoại, dù ghi ở ô thứ nhất hay thứ hai, chỉ thuộc một người trong chi nhánh. */
async function kiemTrungSdt(t: Tx, x: NguCanh, loai: string, so: string[], tru?: string) {
  if (!so.length) return;
  // Chỉ mục duy nhất của cơ sở dữ liệu không so được ô thứ nhất với ô thứ hai, nên hai máy ghi cùng lúc phải xếp hàng.
  await t.q('select pg_advisory_xact_lock(hashtextextended($1, 3))', [`${loai} ${x.cn}`]);
  const [r] = await t.q<{ ma: string }>(
    'select ma from doi_tac where loai = $1 and chi_nhanh_id = $2 and (sdt = any($3::text[]) or sdt2 = any($3::text[])) and id is distinct from $4 limit 1',
    [loai, x.cn, so, tru ?? null],
  );
  if (r) throw vuong(`Số điện thoại đã có ở chi nhánh này, ở hồ sơ ${r.ma}`);
}

export async function kiemPhuTrach(t: Tx, x: NguCanh, id: string | null) {
  if (!id) return;
  const [n] = await t.q(
    `select 1 from nguoi_dung n where n.id = $1 and n.hoat_dong and (n.vai_tro = 'chu' or exists (select 1 from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = $2))`,
    [id, x.cn],
  );
  if (!n) throw sai('Người phụ trách không làm ở chi nhánh này. Hãy chọn lại');
}

const TRONG = {
  sdt2: '',
  ngay_sinh: null,
  gioi_tinh: '',
  facebook: '',
  khu_vuc: '',
  phuong_xa: '',
  loai_khach: 'ca_nhan',
  ten_cong_ty: '',
  cccd: '',
  phu_trach_id: null,
  nhom_phu: [],
  xuat_hd: {},
  dia_chi_khac: [],
} satisfies Partial<DongHoSo>;
type OThem = keyof typeof TRONG;
/** Hồ sơ sau khi ghép ô gửi lên với ô đang có. */
export function ghepHoSo(b: HoSoVao, cu?: DongHoSo) {
  const them = Object.fromEntries(
    (Object.keys(TRONG) as OThem[]).map((k) => [k, b[k] === undefined ? (cu?.[k] ?? TRONG[k]) : b[k]]),
  ) as unknown as Pick<DongHoSo, OThem>;
  const nhom_phu = b.loai === 'khach' ? [...new Set(them.nhom_phu)].filter((n) => n !== b.nhom) : [];
  return { ...b, ...them, nhom_phu, ma: b.ma || cu?.ma || '' };
}

/** Thêm hoặc sửa một hồ sơ. Màn hình, nhập file, nối khách với nhà cung cấp đều đi qua đây. `cu` phải là dòng đã khóa. */
export async function luuHoSo(t: Tx, x: NguCanh, b: HoSoVao, o: { cu?: DongHoSo; hoatDong?: boolean; batBuoc?: readonly string[] } = {}) {
  const { cu } = o;
  const m = ghepHoSo(b, cu);
  const hoat_dong = o.hoatDong ?? cu?.hoat_dong ?? true;
  if (b.loai === 'khach') {
    if (b.nhom !== (cu?.nhom ?? '')) await canXepNhom(t, x, b.nhom);
    // Khách ngừng giao dịch thì không đòi nhập thêm ô mới cho ngừng.
    const thieu = hoat_dong ? oConThieu(o.batBuoc ?? (await docThietLap(t)).khach_bat_buoc, m) : [];
    if (thieu.length) throw new Loi(400, cauThieu(thieu), { thieu });
  }
  if (m.sdt && m.sdt === m.sdt2) throw sai('Hai số điện thoại đang giống nhau. Hãy bỏ trống ô Điện thoại 2');
  if (!cu || m.sdt !== cu.sdt || m.sdt2 !== cu.sdt2) await kiemTrungSdt(t, x, b.loai, [m.sdt, m.sdt2].filter(Boolean), cu?.id);
  if (m.phu_trach_id !== (cu?.phu_trach_id ?? null)) await kiemPhuTrach(t, x, m.phu_trach_id);
  const ma = m.ma || (await layMa(t, MA_LOAI[b.loai]));
  const ghi: Record<string, unknown> = {
    ma,
    ten: m.ten,
    ten_tim: boDau([m.ten, ma, m.sdt, m.sdt2, m.ten_cong_ty].filter(Boolean).join(' ')),
    sdt: m.sdt,
    dia_chi: m.dia_chi,
    email: m.email,
    ma_so_thue: m.ma_so_thue,
    nhom: m.nhom,
    ghi_chu: m.ghi_chu,
    no_toi_da: m.no_toi_da,
    hoat_dong,
    ...Object.fromEntries((Object.keys(TRONG) as OThem[]).map((k) => [k, m[k]])),
    xuat_hd: JSON.stringify(m.xuat_hd),
    dia_chi_khac: JSON.stringify(m.dia_chi_khac),
    ...(b.anh === undefined ? {} : { anh: b.anh }),
    ...(cu ? {} : { loai: b.loai, chi_nhanh_id: x.cn, nguoi_tao_id: x.nd.id }),
  };
  const k = Object.keys(ghi);
  const gt = Object.values(ghi);
  const id = cu
    ? cu.id
    : (await t.q<{ id: string }>(`insert into doi_tac (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, gt))[0]!
        .id;
  if (cu) await t.q(`update doi_tac set ${k.map((c, i) => `${c} = $${i + 2}`).join(', ')} where id = $1`, [id, ...gt]);
  // Gõ tên nhóm mới ở hồ sơ thì tạo luôn nhóm.
  const nhomMoi = [b.nhom, ...m.nhom_phu].filter(Boolean);
  const bang = b.loai === 'khach' ? 'nhom_khach' : 'nhom_ncc';
  if (nhomMoi.length && b.loai !== 'giao_hang') await t.q(`insert into ${bang} (ten) select unnest($1::text[]) on conflict do nothing`, [nhomMoi]);
  return { id, ma, hoiLaiZalo: cu ? await doiSoKhach(t, id, cu.sdt, m.sdt) : false };
}
