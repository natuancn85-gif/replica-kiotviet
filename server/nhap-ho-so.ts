// Nhập khách, nhà cung cấp từ file: đọc từng ô theo cách người ta hay gõ trong Excel, báo lỗi theo dòng, rồi mới ghi.
// Không nhận nợ và điểm: hai số đó chỉ đổi qua chứng từ hoặc điều chỉnh có lý do.
import type { z } from 'zod';
import { cauThieu, oConThieu } from '../shared/ho-so.ts';
import type { Tx } from './db.ts';
import { cotHoSo, type DongHoSo, ghepHoSo, type HoSoVao, khoaDoiTac, luuHoSo, zHoSo } from './ho-so.ts';
import { Loi } from './loi.ts';
import { co, docThietLap, type NguCanh } from './ngu-canh.ts';

type Loai = 'khach' | 'ncc';
type DongFile = Record<string, unknown>;
export interface KqNhap {
  loi: { dong: number; loi: string }[];
  moi: number;
  sua: number;
  bo_qua: number;
  da_ghi: boolean;
}

const TEN_COT: Record<string, string> = {
  ma: 'Mã',
  ten: 'Tên',
  sdt: 'Điện thoại',
  sdt2: 'Điện thoại 2',
  nhom: 'Nhóm',
  nhom_phu: 'Nhóm thêm',
  loai_khach: 'Loại khách',
  gioi_tinh: 'Giới tính',
  ngay_sinh: 'Ngày sinh',
  email: 'Email',
  facebook: 'Facebook',
  dia_chi: 'Địa chỉ',
  khu_vuc: 'Tỉnh, thành phố',
  phuong_xa: 'Phường, xã',
  ten_cong_ty: 'Tên công ty',
  ma_so_thue: 'Mã số thuế',
  cccd: 'Số căn cước',
  ghi_chu: 'Ghi chú',
};

/** Excel bỏ mất số 0 đứng đầu khi ô là kiểu số: thêm lại cho đủ độ dài thường gặp. */
const buSo0 = (v: unknown, thieu: number, du: number) => {
  const s = String(v ?? '').trim();
  return typeof v === 'number' && s.length === thieu ? s.padStart(du, '0') : s;
};
const ngayChuan = (s: string) => {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  return m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : s;
};
const chonChu = (s: string, bang: Record<string, string>) => bang[s.normalize('NFC').toLowerCase()] ?? s;
const GIOI: Record<string, string> = { nam: 'nam', nữ: 'nu', nu: 'nu' };
const LOAI: Record<string, string> = { 'cá nhân': 'ca_nhan', 'công ty': 'cong_ty', 'doanh nghiệp': 'cong_ty' };

/** Các ô có ghi trong dòng, đã đưa về dạng của hồ sơ. Ô trống thì không có mặt, để không xóa mất dữ liệu đang có. */
function docDong(d: DongFile): Record<string, unknown> {
  const ra: Record<string, unknown> = {
    ma: String(d.ma ?? '').trim(),
    ten: String(d.ten ?? '').trim(),
    sdt: buSo0(d.sdt, 9, 10),
    sdt2: buSo0(d.sdt2, 9, 10),
    cccd: buSo0(d.cccd, 11, 12),
    ma_so_thue: buSo0(d.ma_so_thue, 9, 10),
    ngay_sinh: ngayChuan(String(d.ngay_sinh ?? '').trim()),
    gioi_tinh: chonChu(String(d.gioi_tinh ?? '').trim(), GIOI),
    loai_khach: chonChu(String(d.loai_khach ?? '').trim(), LOAI),
  };
  for (const k of ['nhom', 'email', 'facebook', 'dia_chi', 'khu_vuc', 'phuong_xa', 'ten_cong_ty', 'ghi_chu']) ra[k] = String(d[k] ?? '').trim();
  const phu = String(d.nhom_phu ?? '').split(/[;,]/).map((s) => s.trim()).filter(Boolean); // biome-ignore format: gọn
  return { ...Object.fromEntries(Object.entries(ra).filter(([, v]) => v !== '')), ...(phu.length ? { nhom_phu: phu } : {}) };
}
const CAU_RIENG: Record<string, string> = {
  gioi_tinh: 'chỉ ghi Nam hoặc Nữ',
  loai_khach: 'chỉ ghi Cá nhân hoặc Công ty',
  ngay_sinh: 'phải là ngày, ví dụ 25/12/1990',
  ten: 'đang trống',
};
function cauLoi(e: z.core.$ZodIssue) {
  const k = String(e.path[0]);
  return `Ô ${TEN_COT[k] ?? '?'} ${CAU_RIENG[k] ?? (/[À-ỹ]/.test(e.message) ? `chưa đúng. ${e.message}` : 'quá dài hoặc không đúng')}`;
}

/** Hồ sơ đang có của chi nhánh, tra theo mã và theo số điện thoại. */
async function soDangCo(t: Tx, x: NguCanh, loai: Loai) {
  const ds = await t.q<DongHoSo>(`select ${cotHoSo('d')} from doi_tac d where d.loai = $1 and d.chi_nhanh_id = $2`, [loai, x.cn]);
  const maKhac = await t.q<{ ma: string }>('select ma from doi_tac where loai <> $1 or chi_nhanh_id <> $2', [loai, x.cn]);
  return {
    theoMa: new Map(ds.map((d) => [d.ma.toLowerCase(), d])),
    theoSo: new Map(ds.flatMap((d) => [d.sdt, d.sdt2].filter(Boolean).map((s) => [s, d] as const))),
    maKhac: new Set(maKhac.map((d) => d.ma.toLowerCase())),
  };
}
type So = Awaited<ReturnType<typeof soDangCo>>;

/** Dòng này là của hồ sơ nào đang có. Mã chỉ một người, số điện thoại chỉ người khác thì phải hỏi lại người nhập. */
function timCu(so: So, d: Record<string, unknown>): { cu?: DongHoSo; loi?: string } {
  const ma = String(d.ma ?? '').toLowerCase();
  const sdt = [d.sdt, d.sdt2].filter(Boolean).map((s) => String(s).replace(/[ .-]/g, ''));
  const trung = [...new Set([so.theoMa.get(ma), ...sdt.map((s) => so.theoSo.get(s))].filter((v) => v !== undefined))];
  if (trung.length > 1) return { loi: `Mã và số điện thoại thuộc ${trung.length} hồ sơ khác nhau: ${trung.map((v) => v.ma).join(', ')}` };
  if (ma && trung[0] && trung[0].ma.toLowerCase() !== ma) return { loi: `Số điện thoại đã có ở hồ sơ ${trung[0].ma}` };
  if (ma && !trung[0] && so.maKhac.has(ma)) return { loi: 'Mã này đã dùng ở chi nhánh khác hoặc cho đối tác loại khác' };
  return { cu: trung[0] };
}

/** Hồ sơ đầy đủ để ghi: ô nào file bỏ trống thì lấy theo hồ sơ đang có. Mã giữ như đang có, dù file gõ chữ thường. */
const denDu = (loai: Loai, d: Record<string, unknown>, cu?: DongHoSo) =>
  zHoSo.safeParse(
    cu
      ? { ma: cu.ma, ten: cu.ten, sdt: cu.sdt, dia_chi: cu.dia_chi, email: cu.email, ma_so_thue: cu.ma_so_thue, nhom: cu.nhom, ghi_chu: cu.ghi_chu, no_toi_da: cu.no_toi_da, ...d, ma: cu.ma, loai } // biome-ignore format: gọn
      : { ...d, loai },
  );

/** Hai dòng của file nói về cùng một người thì không biết theo dòng nào. */
function trungTrongFile(da: Map<string, number>, h: HoSoVao, cu: DongHoSo | undefined, soDong: number, cau: string[]) {
  if (h.sdt && h.sdt === h.sdt2) cau.push('Hai số điện thoại giống nhau');
  const khoa: [string, string][] = [];
  if (cu) khoa.push([`h:${cu.id}`, `Hồ sơ ${cu.ma}`]);
  else if (h.ma) khoa.push([`m:${h.ma.toLowerCase()}`, 'Mã']);
  if (h.sdt) khoa.push([`s:${h.sdt}`, 'Điện thoại']);
  if (h.sdt2 && h.sdt2 !== h.sdt) khoa.push([`s:${h.sdt2}`, 'Điện thoại 2']);
  for (const [k, ten] of khoa) {
    if (da.has(k)) cau.push(`${ten} trùng với dòng ${da.get(k)} trong file`);
    else da.set(k, soDong);
  }
}

async function nhomDuocGiam(t: Tx, x: NguCanh, loai: Loai) {
  if (loai !== 'khach' || co(x, 'ban.giam_gia')) return new Set<string>();
  return new Set((await t.q<{ ten: string }>('select ten from nhom_khach where giam > 0 or bang_gia_id is not null')).map((n) => n.ten));
}

export async function nhapHoSo(t: Tx, x: NguCanh, b: { loai: Loai; thu: boolean; trung: 'cap_nhat' | 'bo_qua'; dong: DongFile[] }): Promise<KqNhap> {
  const so = await soDangCo(t, x, b.loai);
  const batBuoc = b.loai === 'khach' ? (await docThietLap(t)).khach_bat_buoc : [];
  const giam = await nhomDuocGiam(t, x, b.loai);
  const trongFile = new Map<string, number>();
  const kq: KqNhap = { loi: [], moi: 0, sua: 0, bo_qua: 0, da_ghi: false };
  const tot: { h: HoSoVao; cu?: DongHoSo; d: Record<string, unknown> }[] = [];

  const soat = (tho: DongFile, i: number): string[] => {
    const d = docDong(tho);
    const { cu, loi } = timCu(so, d);
    if (loi) return [loi];
    const r = denDu(b.loai, d, cu);
    if (!r.success) return r.error.issues.map(cauLoi);
    const h = r.data;
    const cau: string[] = [];
    // Màn hình bỏ các dòng trống trước khi gửi nên gửi kèm số dòng thật trong file.
    trungTrongFile(trongFile, h, cu, Number(tho.dong_file) || i + 1, cau);
    if (cu && b.trung === 'bo_qua') return (kq.bo_qua++, cau);
    const thieu = oConThieu(batBuoc, ghepHoSo(h, cu));
    if (thieu.length) cau.push(cauThieu(thieu));
    if (h.nhom !== (cu?.nhom ?? '') && giam.has(h.nhom)) cau.push(`Nhóm ${h.nhom} được giảm giá, cần người có quyền giảm giá nhập`);
    tot.push({ h, cu, d });
    return cau;
  };
  for (const [i, tho] of b.dong.entries()) {
    const cau = soat(tho, i);
    if (cau.length) kq.loi.push({ dong: i, loi: cau.join('; ') });
  }
  kq.moi = tot.filter((v) => !v.cu).length;
  kq.sua = tot.length - kq.moi;
  if (kq.loi.length || b.thu) return kq;
  for (const { h, cu, d } of tot) {
    if (!cu) await luuHoSo(t, x, h, { batBuoc });
    else {
      // Khóa dòng rồi ghép lại, để không đè mất ô người khác vừa sửa.
      const nay = await khoaDoiTac(t, x, cu.id);
      const r = denDu(b.loai, d, nay);
      if (!r.success) throw new Loi(409, `Hồ sơ ${cu.ma} vừa thay đổi. Hãy nhập lại file`);
      await luuHoSo(t, x, r.data, { cu: nay, batBuoc });
    }
  }
  return { ...kq, da_ghi: true };
}
