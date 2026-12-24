// Đợt voucher: tạo mã hàng loạt, phát hành (tặng hoặc bán) cho khách, hủy phát hành.
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import type { BangQuy, Tx } from './db.ts';
import { maConLai, nhomCua, phatHanh } from './khuyen-mai-ban.ts';
import { Loi, sai, vuong } from './loi.ts';
import { can, co, docThietLap, type NguCanh, nhatKy, tien } from './ngu-canh.ts';
import { kiemDoiTac, zChu, zId, zTien, zTra } from './phieu-chung.ts';
import { canMoCa } from './quay.ts';
import { daoQuy, ghiQuy, layMa } from './so-cai.ts';

const NAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;
/** Mã tạm chờ phát hành của đợt tính hạn theo ngày phát hành: cột hạn dùng không được trống. */
export const HAN_CHO = '9999-12-31';

// Bỏ chữ dễ đọc nhầm: 0 O 1 I L.
const CHU = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const maNgau = (dau: string, n: number) =>
  Array.from({ length: n }, () => dau + Array.from({ length: 8 }, () => CHU[randomInt(CHU.length)]).join(''));

/** Mã tự đặt theo số thứ tự, bỏ qua số mà người dùng đã gõ tay trước đó. */
export async function maMoi(t: Tx, loai: string, bang: 'khuyen_mai' | 'dot_voucher') {
  for (;;) {
    const ma = await layMa(t, loai);
    if (!(await t.q(`select 1 from ${bang} where ma = $1`, [ma])).length) return ma;
  }
}
/** Mảng mã lưu trên chương trình không có khóa ngoại, nên kiểm ở đây. */
export async function coDu(t: Tx, bang: string, cot: 'id' | 'ten', ds: string[], cau: string) {
  const mot = [...new Set(ds)];
  if (!mot.length) return;
  const [r] = await t.q<{ n: number }>(`select count(*)::int as n from ${bang} where ${cot} = any($1::${cot === 'id' ? 'uuid' : 'text'}[])`, [mot]);
  if (r!.n !== mot.length) throw sai(cau);
}

export const zDau = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{0,10}$/, 'Phần đầu mã chỉ gồm chữ không dấu và số')
  .default('');
const zSoMa = z.number().int().min(1, 'Số lượng mã phải từ 1 trở lên').max(2000, 'Mỗi lần tạo nhiều nhất 2000 mã');
const zDotChung = z.object({
  ma: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_.-]{0,30}$/, 'Mã đợt chỉ gồm chữ không dấu, số và dấu gạch')
    .default(''),
  ten: z.string().trim().min(1, 'Chưa nhập tên đợt').max(100),
  kieu: z.enum(['tien', 'phan_tram']).default('tien'),
  giam: zTien.min(1, 'Chưa nhập mức giảm'),
  giam_toi_da: zTien.default(0),
  don_tu: zTien.default(0),
  tu_ngay: z.iso.date().nullish(),
  den_ngay: z.iso.date().nullish(),
  hieu_luc_ngay: z.number().int().min(0).max(3650).default(0),
  nhom_ids: z.array(zId).max(100).default([]),
  hang_ids: z.array(zId).max(200).default([]),
  nhom_khach: z.array(z.string().trim().min(1).max(100)).max(100).default([]),
  chi_nhanh_ids: z.array(zId).min(1, 'Chọn ít nhất một chi nhánh').max(200).nullish(),
  gop: z.boolean().default(false),
  ghi_chu: zChu,
  hoat_dong: z.boolean().default(true),
});
type Dot = z.infer<typeof zDotChung>;
const kiemDot = <T extends z.ZodType<Dot>>(s: T) =>
  s
    .refine((b) => b.kieu === 'tien' || b.giam <= 100, 'Giảm nhiều nhất 100%')
    .refine((b) => b.hieu_luc_ngay || b.den_ngay, 'Chưa nhập hạn dùng')
    .refine((b) => b.hieu_luc_ngay || !b.tu_ngay || b.tu_ngay <= b.den_ngay!, 'Ngày kết thúc phải sau ngày bắt đầu');
export const zDotMoi = kiemDot(zDotChung.extend({ so_luong: zSoMa, dau: zDau }));
export const zDotSua = kiemDot(zDotChung);
export const zThemMa = z.object({ so_luong: zSoMa, dau: zDau });

const cotDot = (b: Dot) => ({
  ten: b.ten,
  kieu: b.kieu,
  giam: b.giam,
  giam_toi_da: b.kieu === 'phan_tram' ? b.giam_toi_da : 0,
  don_tu: b.don_tu,
  tu_ngay: b.hieu_luc_ngay ? null : (b.tu_ngay ?? null),
  den_ngay: b.hieu_luc_ngay ? null : b.den_ngay!,
  hieu_luc_ngay: b.hieu_luc_ngay,
  nhom_ids: b.nhom_ids,
  hang_ids: b.hang_ids,
  nhom_khach: b.nhom_khach,
  chi_nhanh_ids: b.chi_nhanh_ids ?? null,
  gop: b.gop,
  ghi_chu: b.ghi_chu,
  hoat_dong: b.hoat_dong,
});
async function kiemThamChieu(t: Tx, b: Dot) {
  await coDu(t, 'nhom_hang', 'id', b.nhom_ids, 'Có nhóm hàng không còn trong danh mục');
  await coDu(t, 'hang_hoa', 'id', b.hang_ids, 'Có hàng không còn trong danh mục');
  await coDu(t, 'nhom_khach', 'ten', b.nhom_khach, 'Có nhóm khách không còn trong danh sách');
  await coDu(t, 'chi_nhanh', 'id', b.chi_nhanh_ids ?? [], 'Có chi nhánh không còn trong danh sách');
}
const giamGi = (b: { kieu: string; giam: number }) => (b.kieu === 'tien' ? tien(b.giam) : `${b.giam}%`);

const themMaVao = (t: Tx, dot: string, ds: string[]) =>
  t.q(
    `insert into voucher (ma, dot, giam, don_tu, tu_ngay, den_ngay, kieu, giam_toi_da, so_lan, dot_id)
      select m, o.ten, o.giam, o.don_tu, o.tu_ngay, coalesce(o.den_ngay, $3::date), o.kieu, o.giam_toi_da, 1, o.id from dot_voucher o, unnest($2::text[]) m where o.id = $1`,
    [dot, ds, HAN_CHO],
  );

export async function taoDot(t: Tx, x: NguCanh, b: z.infer<typeof zDotMoi>) {
  await kiemThamChieu(t, b);
  const o = { ma: b.ma || (await maMoi(t, 'VC', 'dot_voucher')), ...cotDot(b), nguoi_tao_id: x.nd.id };
  const k = Object.keys(o);
  const [r] = await t.q<{ id: string }>(
    `insert into dot_voucher (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
    Object.values(o),
  );
  const ds = maNgau(b.dau, b.so_luong);
  await themMaVao(t, r!.id, ds);
  await nhatKy(t, x, 'khuyen_mai', `Tạo đợt voucher ${o.ma} ${b.ten}, ${b.so_luong} mã, giảm ${giamGi(b)}`);
  return { id: r!.id, ma_dot: o.ma, ma: ds };
}

async function khoaDot(t: Tx, id: string) {
  const [d] = await t.q<{
    id: string;
    ma: string;
    ten: string;
    hoat_dong: boolean;
    het_han: boolean;
    chi_nhanh_ids: string[] | null;
    nhom_khach: string[];
  }>(
    `select id, ma, ten, hoat_dong, coalesce(den_ngay < ${NAY}, false) as het_han, chi_nhanh_ids, nhom_khach from dot_voucher where id = $1 for update`,
    [id],
  );
  if (!d) throw new Loi(404, 'Không thấy đợt voucher này');
  return d;
}

/** Mã đã phát hành hoặc đã dùng giữ nguyên mức giảm và hạn cũ, vì khách đã cầm. Điều kiện khác của đợt thì đọc theo đợt lúc dùng. */
export async function suaDot(t: Tx, x: NguCanh, id: string, b: z.infer<typeof zDotSua>) {
  const cu = await khoaDot(t, id);
  await kiemThamChieu(t, b);
  const o = { ma: b.ma || cu.ma, ...cotDot(b) };
  await t.q(
    `update dot_voucher set ${Object.keys(o)
      .map((n, i) => `${n} = $${i + 2}`)
      .join(', ')} where id = $1`,
    [id, ...Object.values(o)],
  );
  await t.q('update voucher set dot = $2 where dot_id = $1', [id, b.ten]);
  await t.q(
    `update voucher v set kieu = o.kieu, giam = o.giam, giam_toi_da = o.giam_toi_da, don_tu = o.don_tu, tu_ngay = o.tu_ngay, den_ngay = coalesce(o.den_ngay, $2::date)
      from dot_voucher o where o.id = $1 and v.dot_id = o.id and v.phat_hanh_luc is null and v.chung_tu_id is null`,
    [id, HAN_CHO],
  );
  await nhatKy(t, x, 'khuyen_mai', `Sửa đợt voucher ${o.ma} ${b.ten}${b.hoat_dong ? '' : ', đã ngừng'}`);
  return { id };
}

export async function themMa(t: Tx, x: NguCanh, id: string, b: z.infer<typeof zThemMa>) {
  const d = await khoaDot(t, id);
  const ds = maNgau(b.dau, b.so_luong);
  await themMaVao(t, id, ds);
  await nhatKy(t, x, 'khuyen_mai', `Tạo thêm ${b.so_luong} mã cho đợt voucher ${d.ma}`);
  return { ma: ds };
}

export const zPhatHanh = z.object({
  dot_id: zId,
  /** Phát đúng mã này; trống thì lấy lần lượt các mã còn lại. */
  voucher_id: zId.nullish(),
  so_luong: z.number().int().min(1, 'Số lượng phải từ 1 trở lên').max(200, 'Mỗi lần phát hành nhiều nhất 200 voucher').default(1),
  khach_id: zId.nullish(),
  gia_ban: zTien.default(0),
  phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'),
  tai_khoan_id: zId.nullish(),
});
/**
 * Bán voucher ghi một phiếu thu tính vào thu nhập khác ngay lúc thu. Khi khách dùng voucher, doanh thu của hóa đơn đã giảm đúng phần đó,
 * nên tiền bán voucher chỉ vào lợi nhuận một lần.
 */
export async function phatHanhDot(t: Tx, x: NguCanh, b: z.infer<typeof zPhatHanh>) {
  const tong = b.gia_ban * b.so_luong;
  if (tong > 1e12) throw sai('Tổng tiền bán voucher quá lớn');
  if (tong && !co(x, 'ban.tao')) can(x, 'quy.lap');
  if (!tong && !b.khach_id) throw vuong('Tặng voucher thì phải chọn khách');
  if (tong && b.phuong_thuc === 'tien_mat' && (await docThietLap(t)).bat_ca) await canMoCa(t, x);
  const khach = await kiemDoiTac(t, x, b.khach_id, 'khach', true);
  const d = await khoaDot(t, b.dot_id);
  if (!d.hoat_dong) throw vuong(`Đợt voucher ${d.ten} đã ngừng`);
  if (d.het_han) throw vuong(`Đợt voucher ${d.ten} đã hết hạn`);
  if (d.chi_nhanh_ids && !d.chi_nhanh_ids.includes(x.cn)) throw vuong(`Đợt voucher ${d.ten} không dùng ở chi nhánh này`);
  if (khach && d.nhom_khach.length && !d.nhom_khach.some((n) => nhomCua(khach)!.includes(n)))
    throw vuong(`Đợt này chỉ dành cho khách nhóm ${d.nhom_khach.join(', ')}`);
  const ds = b.voucher_id
    ? await t.q<{ id: string; ma: string }>(
        `select id, ma from voucher where id = $1 and dot_id = $2 and hoat_dong and chung_tu_id is null and phat_hanh_luc is null for update`,
        [b.voucher_id, d.id],
      )
    : await maConLai(t, d.id, b.so_luong);
  if (b.voucher_id && !ds.length) throw vuong('Mã này đã phát hành, đã dùng hoặc đã hủy');
  if (ds.length < (b.voucher_id ? 1 : b.so_luong)) throw vuong(`Đợt ${d.ten} chỉ còn ${ds.length} mã chưa phát hành. Hãy tạo thêm mã`);
  const phieu = tong
    ? await ghiQuy(t, {
        chiNhanh: x.cn,
        chieu: 'thu',
        soTien: tong,
        loai: 'ban_voucher',
        phuongThuc: b.phuong_thuc,
        taiKhoan: b.tai_khoan_id,
        doiTac: khach?.id,
        nguoi: khach?.ten ?? 'Khách lẻ',
        dienGiai: `Bán ${ds.length} voucher đợt ${d.ma} ${d.ten}`,
        hachToan: true,
        nguoiTao: x.nd.id,
      })
    : null;
  const ra = await phatHanh(
    t,
    ds.map((v) => v.id),
    { khach: khach?.id, giaBan: b.gia_ban, phieu: phieu?.id },
  );
  await nhatKy(
    t,
    x,
    'khuyen_mai',
    `${tong ? 'Bán' : 'Tặng'} ${ds.length} voucher đợt ${d.ma}${khach ? ` cho ${khach.ma}` : ''}${phieu ? `, thu ${tien(tong)}, phiếu ${phieu.ma}` : ''}`,
  );
  return { dong: ra, phieu: phieu?.ma ?? null };
}

/** Hủy một mã. Mã đã bán thì hủy cả lần bán đó và trả lại tiền, vì các mã bán cùng lúc chung một phiếu thu. */
export async function huyVoucher(t: Tx, x: NguCanh, id: string) {
  can(x, 'khuyen_mai.sua');
  const khoaCung = (phieu: string | null) =>
    t.q<{ id: string; ma: string; phieu_id: string | null; chung_tu_id: string | null; hoat_dong: boolean }>(
      'select id, ma, phieu_id, chung_tu_id, hoat_dong from voucher where id = $1 or phieu_id = $2 order by id for update',
      [id, phieu],
    );
  const [truoc] = await t.q<{ phieu_id: string | null }>('select phieu_id from voucher where id = $1', [id]);
  let ds = await khoaCung(truoc?.phieu_id ?? null);
  // Mã vừa được bán trong lúc chờ khóa: lấy đủ các mã của lần bán đó.
  const phieu = ds.find((r) => r.id === id)?.phieu_id ?? null;
  if (phieu !== (truoc?.phieu_id ?? null)) ds = await khoaCung(phieu);
  const v = ds.find((r) => r.id === id);
  const dung = ds.find((r) => r.chung_tu_id);
  if (!v || dung?.id === id) throw vuong('Voucher đã dùng nên không hủy được');
  if (dung) throw vuong(`Voucher ${dung.ma} bán cùng lần với mã này đã được dùng, nên không hủy lần bán được`);
  let tra = '';
  if (v.phieu_id && ds.every((r) => r.hoat_dong)) {
    const [p] = await t.q<BangQuy>('select * from phieu_quy where id = $1 for update', [v.phieu_id]);
    if (p!.chi_nhanh_id !== x.cn) throw vuong('Voucher này bán ở chi nhánh khác. Hãy chuyển sang chi nhánh đó rồi hủy');
    if (p!.nguoi_tao_id !== x.nd.id && !co(x, 'chung_tu.huy')) throw new Loi(403, 'Bạn không có quyền hủy phiếu thu của người khác');
    const m = await daoQuy(t, p!, x.nd.id);
    tra = `, trả lại ${tien(p!.so_tien)}, phiếu ${m.ma}`;
  }
  await t.q('update voucher set hoat_dong = false where id = any($1::uuid[])', [ds.map((r) => r.id)]);
  await nhatKy(t, x, 'khuyen_mai', `Hủy voucher ${ds.map((r) => r.ma).join(', ')}${tra}`);
  return { ok: true, so_ma: ds.length };
}
