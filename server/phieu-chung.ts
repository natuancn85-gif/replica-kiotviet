// Phần dùng chung của mọi loại chứng từ: kiểu dữ liệu gửi lên, khóa phiếu, đổi đơn vị, đưa hàng qua kho.
import { z } from 'zod';
import { chiaTron, docThapPhan, ghiThapPhan, nghin } from '../shared/tinh.ts';
import type { BangChungTu, BangDoiTac, Tx } from './db.ts';
import type { HangLo } from './lo.ts';
import { Loi, sai, vuong } from './loi.ts';
import { can, motLan, type NguCanh, nhatKy, tien } from './ngu-canh.ts';
import { type BangTon, ghiKho, layMa } from './so-cai.ts';

const TIEN_MAX = 1_000_000_000_000;
export const zTien = z.number().int().min(0).max(TIEN_MAX);
/** Kho giữ số lượng tới 3 số lẻ; nhiều hơn thì phải báo, không tự làm tròn. */
export const le3 = (x: number) => Math.abs(x * 1000 - Math.round(x * 1000)) < 1e-6;
export const zSl = z.coerce.number().positive().max(1_000_000).refine(le3, 'tối đa 3 số lẻ');
export const zId = z.uuid();
export const zChu = z.string().trim().max(500).default('');
/** Số lượng của lô luôn theo đơn vị cơ bản. Xuất kho thì chọn lô đang có (id); nhập kho thì ghi số lô, hạn dùng. */
export const zLoXuat = z
  .array(z.object({ id: zId, so_luong: zSl }))
  .max(1000)
  .nullish();
export const zLoNhap = z
  .array(z.object({ so_lo: z.string().trim().min(1, 'Số lô đang trống').max(60), han_dung: z.iso.date().nullish(), so_luong: zSl }))
  .max(1000)
  .nullish();
/** `dong_dat_id`: dòng của đơn đặt mà dòng này giao. */
export const zDong = z.object({
  dong_dat_id: zId.nullish(),
  don_vi_id: zId,
  so_luong: zSl,
  don_gia: zTien.default(0),
  giam_gia: zTien.default(0),
  ghi_chu: zChu,
});
/** `qua_km_id`: chương trình tặng dòng hàng này. */
export const zDongBan = zDong.extend({ lo: zLoXuat, bao_hanh: z.number().int().min(0).max(240).nullish(), qua_km_id: zId.nullish() });
export const zTra = z.object({ phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']), tai_khoan_id: zId.nullish(), so_tien: zTien });
/** Khoản thu thêm của khách, phí trả nhà cung cấp, phí trả người khác: tên từng khoản của một ô tiền trên phiếu. */
export const zKhoanPhu = z
  .array(
    z.object({
      ten: z.string().trim().min(1, 'Khoản thu, chi phí chưa có tên').max(100),
      so_tien: zTien,
      loai: z.enum(['thu_khac', 'chi_phi_ncc', 'chi_phi_khac']),
    }),
  )
  .max(20)
  .default([]);
export type LoaiKhoan = z.infer<typeof zKhoanPhu>[number]['loai'];
const TEN_KHOAN: Record<LoaiKhoan, string> = { thu_khac: 'thu khác', chi_phi_ncc: 'chi phí trả nhà cung cấp', chi_phi_khac: 'chi phí khác' };
/** Tiền chỉ tính theo ô tổng. Có ghi tên từng khoản thì cộng lại phải đúng bằng ô đó. */
export function kiemKhoan(ds: z.infer<typeof zKhoanPhu>, o: Partial<Record<LoaiKhoan, number>>): string {
  for (const k of ds) if (o[k.loai] === undefined) throw sai(`Phiếu này không có ${TEN_KHOAN[k.loai]}`);
  for (const [loai, tong] of Object.entries(o) as [LoaiKhoan, number][]) {
    const cua = ds.filter((k) => k.loai === loai);
    const cong = cua.reduce((a, k) => a + k.so_tien, 0);
    if (cua.length && cong !== tong) throw sai(`Các khoản ${TEN_KHOAN[loai]} cộng lại là ${tien(cong)}, ô tổng ghi ${tien(tong)}`);
  }
  return JSON.stringify(ds);
}

export type PhuongThuc = z.infer<typeof zTra>['phuong_thuc'];
export const nhieuDong = <T extends z.ZodType>(d: T) => z.array(d).min(1, 'Chưa có hàng nào').max(1000);

export interface ThanhPhan extends HangLo {
  so_luong: string;
  loai: string;
}
export type Dv = HangLo & {
  san_xuat: boolean;
  bao_hanh: number;
  bao_tri: number;
  tp: ThanhPhan[];
  id: string;
  ten: string;
  quy_doi: string;
  gia_ban: number;
  hang_hoa_id: string;
  ten_hang: string;
  loai: string;
  nhom_id: string | null;
  thue: string;
  tich_diem: boolean;
  hoat_dong: boolean;
};
export type KetQuaLap = { id: string; ma: string; da_co?: true };

export async function layDonVi(t: Tx, ids: string[]): Promise<Map<string, Dv>> {
  const r = await t.q<Dv>(
    `select d.id, d.ten, d.quy_doi, d.gia_ban, d.hang_hoa_id, h.ten as ten_hang, h.loai, h.nhom_id, h.theo_doi, h.san_xuat, h.bao_hanh, h.bao_tri, h.thue, h.tich_diem, (h.hoat_dong and d.hoat_dong) as hoat_dong
       from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id where d.id = any($1::uuid[])`,
    [[...new Set(ids)]],
  );
  const m = new Map(r.map((x) => [x.id, x]));
  if (ids.some((i) => !m.has(i))) throw sai('Có hàng không còn trong danh mục');
  const tp = await t.q<ThanhPhan & { cha: string }>(
    `select p.hang_hoa_id as cha, p.so_luong, h.id as hang_hoa_id, h.ten as ten_hang, h.theo_doi, h.loai from thanh_phan p join hang_hoa h on h.id = p.thanh_phan_id where p.hang_hoa_id = any($1::uuid[]) order by h.id`,
    [r.filter((d) => d.loai === 'combo' || d.san_xuat).map((d) => d.hang_hoa_id)],
  );
  for (const d of r) d.tp = tp.filter((p) => p.cha === d.hang_hoa_id);
  return m;
}

/** SL theo đơn vị cơ bản, phần nghìn. */
export const coBan = (sl: number | string, quyDoi: string) => chiaTron(nghin(sl) * docThapPhan(quyDoi, 3), 1000n);

/** R16: cùng khóa lập thì trả lại chứng từ đã ghi, không ghi lần hai. */
export async function daGhi(t: Tx, c: NguCanh, khoa: string): Promise<KetQuaLap | undefined> {
  await t.q('select pg_advisory_xact_lock(hashtextextended($1, 0))', [khoa]);
  const [r] = await t.q<{ id: string; ma: string; nguoi_tao_id: string }>('select id, ma, nguoi_tao_id from chung_tu where khoa_lap = $1', [khoa]);
  if (!r) return undefined;
  if (r.nguoi_tao_id !== c.nd.id) throw vuong('Khóa lập phiếu đã được dùng');
  return { id: r.id, ma: r.ma, da_co: true };
}

export async function chen(t: Tx, bang: 'chung_tu' | 'chung_tu_dong', o: Record<string, unknown>): Promise<string> {
  const k = Object.keys(o);
  const [r] = await t.q<{ id: string }>(
    `insert into ${bang} (${k.join(',')}) values (${k.map((_, i) => `$${i + 1}`).join(',')}) returning id`,
    k.map((x) => o[x] ?? null),
  );
  return r!.id;
}

/** `moi`: phiếu bán, đặt, nhập lập mới thì không nhận người đã ngừng giao dịch. Trả hàng, thu nợ, sửa phiếu cũ vẫn làm được với người đó. */
export async function kiemDoiTac(t: Tx, c: NguCanh, id: string | null | undefined, loai: 'khach' | 'ncc' | 'giao_hang', moi = false) {
  if (!id) return null;
  const [r] = await t.q<BangDoiTac>('select * from doi_tac where id = $1 for update', [id]);
  const goi = { khach: 'Khách', ncc: 'Nhà cung cấp', giao_hang: 'Bên giao hàng' }[loai];
  if (!r || r.loai !== loai || r.chi_nhanh_id !== c.cn) throw sai(`${goi} này không có hoặc không thuộc chi nhánh này. Hãy chọn lại`);
  if (moi && !r.hoat_dong) throw vuong(`${goi} ${r.ten} đã ngừng giao dịch. Mở lại ở hồ sơ rồi làm tiếp, hoặc chọn người khác`);
  return r;
}

export async function khoaNhieuDoiTac(t: Tx, ids: (string | null | undefined)[]) {
  await t.q('select 1 from doi_tac where id = any($1::uuid[]) order by id for update', [ids.filter(Boolean)]);
}

/** Thuế đã ghi ở các phiếu trả trước của hóa đơn, phiếu nhập gốc, theo từng dòng gốc. Lần trả cuối lấy đúng phần thuế còn lại. */
export async function thueDaTra(t: Tx, goc: string | undefined): Promise<Map<string, number>> {
  const r = await t.q<{ id: string; n: number }>(
    `select d.dong_goc_id as id, sum(d.tien_thue)::bigint as n from chung_tu_dong d join chung_tu c on c.id = d.chung_tu_id
      where c.goc_id = $1 and c.loai in ('TH','TN') and c.trang_thai <> 'huy' group by 1`,
    [goc ?? null],
  );
  return new Map(r.map((x) => [x.id, x.n]));
}

/** Phiếu không có và phiếu của chi nhánh khác báo cùng một câu, để không lộ phiếu của chi nhánh kia. Phiếu tạm làm xong thì mang id mới, nên máy đang mở bản cũ cũng gặp câu này. */
export const KHONG_THAY_PHIEU =
  'Không thấy chứng từ ở chi nhánh này. Nếu là phiếu tạm thì người khác vừa hoàn thành hoặc xóa, hãy mở lại danh sách phiếu để xem';
export async function khoaChungTu(t: Tx, c: NguCanh, id: string, loai?: string) {
  const [r] = await t.q<BangChungTu>('select * from chung_tu where id = $1 for update', [id]);
  if (!r || (loai && r.loai !== loai) || r.chi_nhanh_id !== c.cn) throw new Loi(404, KHONG_THAY_PHIEU);
  return r;
}

/** Phiếu tạm hoàn thành thì mang id mới, nên người đến sau không còn thấy phiếu cũ: nói rõ lý do thay vì báo không tìm thấy. */
export async function khoaPhieuTam(t: Tx, c: NguCanh, id: string, loai: string) {
  await t.q('select 1 from chung_tu where id = $1 for update', [id]);
  if (!(await t.q('select 1 from chung_tu where id = $1', [id])).length)
    throw vuong('Phiếu tạm này vừa được người khác hoàn thành hoặc xóa. Hãy mở lại danh sách phiếu để xem');
  return khoaChungTu(t, c, id, loai);
}

/** Mã phiếu của người khác vẫn hiện ở thẻ kho, sổ nợ, nên câu này phải nói rõ vì sao bấm vào mà không xem được. */
export const PHIEU_NGUOI_KHAC = 'Phiếu này do người khác lập. Tài khoản của bạn chỉ xem và sửa được phiếu của mình';
/** Hủy, sửa, ghi đè, kết thúc phiếu của người khác: phải là người được xem phiếu đó. */
export function canPhieuMinh(c: NguCanh, ct: Pick<BangChungTu, 'nguoi_tao_id'>) {
  if (ct.nguoi_tao_id !== c.nd.id) can(c, 'chung_tu.xem_het', PHIEU_NGUOI_KHAC);
}

export interface Xuat {
  chiNhanh: string;
  loai: string;
  id: string;
  ma: string;
  sl: bigint;
  giaTri?: bigint;
  giaGd?: number;
  choAm: boolean;
}
/** Dịch vụ không đi qua kho; combo đi qua kho bằng các thành phần (xem ghiTp). */
export async function xuatHang(t: Tx, bang: BangTon, dv: HangLo & { loai?: string }, o: Xuat) {
  if (dv.loai === 'dich_vu' || o.sl === 0n) return 0n;
  return ghiKho(t, bang, {
    chiNhanh: o.chiNhanh,
    hang: dv.hang_hoa_id,
    ten: dv.ten_hang,
    loai: o.loai,
    chungTu: o.id,
    ma: o.ma,
    sl: o.sl,
    giaTri: o.giaTri,
    giaGd: o.giaGd,
    choAm: o.choAm,
  });
}
/** Thành phần là dịch vụ (công thợ) chỉ ghi tên vào hóa đơn, không trừ kho. */
export type Tp = HangLo & { loai: string; sl: bigint; von: bigint };
export const lamTp = (dv: Dv, sl: bigint): Tp[] => dv.tp.map((p) => ({ ...p, sl: chiaTron(sl * docThapPhan(p.so_luong, 3), 1000n), von: 0n }));
/** Xuất hoặc nhập lại các thành phần; giaTri lấy từ tp.von khi trả theo hóa đơn. */
export async function ghiTp(t: Tx, bang: BangTon, tp: Tp[], o: Omit<Xuat, 'sl' | 'giaTri'>, dau: 1n | -1n, theoVon = false) {
  let tong = 0n;
  for (const p of tp) tong += p.von = await xuatHang(t, bang, p, { ...o, sl: dau * p.sl, giaTri: theoVon ? p.von : undefined });
  return tong;
}
export const luuTp = async (t: Tx, dong: string, tp: Tp[]) => {
  for (const p of tp)
    await t.q('insert into chung_tu_tp (dong_id, hang_hoa_id, so_luong, gia_tri) values ($1,$2,$3,$4)', [
      dong,
      p.hang_hoa_id,
      ghiThapPhan(p.sl, 3),
      ghiThapPhan(p.von, 4),
    ]);
};
export const tpCuaDong = async (t: Tx, goc: string[]) =>
  t.q<HangLo & { loai: string; dong_id: string; so_luong: string; gia_tri: string }>(
    'select p.*, h.ten as ten_hang, h.theo_doi, h.loai from chung_tu_tp p join hang_hoa h on h.id = p.hang_hoa_id where p.dong_id = any($1::uuid[]) order by p.hang_hoa_id',
    [goc],
  );
export const coKho = <T extends { loai: string }>(tp: T[]) => tp.filter((p) => p.loai === 'hang');
export const hangKho = (dv: Iterable<Dv>) =>
  [...dv].flatMap((d) => (d.loai === 'hang' ? [d.hang_hoa_id] : d.loai === 'combo' ? coKho(d.tp).map((p) => p.hang_hoa_id) : []));
export const chiHangKho = (dv: Iterable<Dv>, cau = 'Dịch vụ và combo không có tồn kho riêng') => {
  if ([...dv].some((d) => d.loai !== 'hang')) throw sai(cau);
};
/** Dùng lại giao dịch đang mở khi một lệnh gồm nhiều chứng từ (đổi hàng). */
export const trong = <T>(c: NguCanh, t: Tx | undefined, viec: (t: Tx) => Promise<T>) => (t ? viec(t) : motLan(c, viec));

/** Phiếu tạm vừa lấy ra để ghi đè, kèm những người đã đánh dấu sao cho nó. */
export type PhieuTam = BangChungTu & { sao: string[] };
/** Lấy lại phiếu tạm để ghi đè, hoặc cấp mã mới. Ghi phiếu bằng ghiPhieu để phần của phiếu tạm không bị mất. */
export async function moPhieu(t: Tx, c: NguCanh, loai: string, b: { id?: string | null }): Promise<{ ma: string; cu?: PhieuTam }> {
  if (!b.id) return { ma: await layMa(t, loai) };
  const r = await khoaPhieuTam(t, c, b.id, loai);
  if (r.trang_thai !== 'tam') throw vuong(`Phiếu ${r.ma} không còn là phiếu tạm`);
  canPhieuMinh(c, r);
  if (r.nguoi_tao_id !== c.nd.id) await nhatKy(t, c, 'chung_tu', `Làm tiếp phiếu tạm ${r.ma} của người khác`);
  const sao = await t.q<{ id: string }>('select nguoi_dung_id as id from danh_dau_sao where chung_tu_id = $1', [r.id]);
  await t.q('delete from chung_tu where id = $1', [r.id]);
  return { ma: r.ma, cu: { ...r, sao: sao.map((s) => s.id) } };
}
/** Ghi phiếu mới. Ghi đè phiếu tạm `cu` thì giữ lúc và người lưu tạm lần đầu, và dấu sao mọi người đã đánh. */
export async function ghiPhieu(t: Tx, cu: PhieuTam | undefined, o: Record<string, unknown>) {
  const id = await chen(t, 'chung_tu', {
    ...o,
    lap_tam_luc: cu ? (cu.lap_tam_luc ?? cu.tao_luc) : null,
    lap_tam_boi_id: cu ? (cu.lap_tam_boi_id ?? cu.nguoi_tao_id) : null,
  });
  if (cu?.sao.length) await t.q('insert into danh_dau_sao (nguoi_dung_id, chung_tu_id) select unnest($1::uuid[]), $2', [cu.sao, id]);
  return id;
}
