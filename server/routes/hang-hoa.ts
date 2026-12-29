import type { Context, Hono } from 'hono';
import { z } from 'zod';
import { boDau, docThapPhan, THUE, veDong } from '../../shared/tinh.ts';
import { moAnh, zAnh } from '../anh.ts';
import { le3, zTien } from '../chung-tu.ts';
import { coDu, soatBoDonVi, soatXoaHang } from '../dang-dung.ts';
import { LOC_SAO, themSao } from '../dau-sao.ts';
import type { Tx } from '../db.ts';
import { anVon, BAN_30, BAN_DUOC, CAY_NHOM, CON_NGAY, COT_DAT, coHang, DON_MO, NANG, TON, VON } from '../hang.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, co, docThietLap, motLan, type NguCanh, nhatKy } from '../ngu-canh.ts';
import { ghiKho, khoaTon, layMa } from '../so-cai.ts';
import { body, ghepVuaDoi, Loc, locNgay, sapXep, trang, tuTim, zId, zVuaDoi } from './chung.ts';

const chu = z.string().trim().max(300).default('');
const maVach = z
  .string()
  .trim()
  .max(60)
  .regex(/^[\x21-\x7e]*$/, 'Mã vạch chỉ gồm chữ không dấu và số')
  .nullish()
  .transform((x) => x || null);
/** Giá riêng ở từng bảng giá; để trống giá là bán theo giá chung. Không gửi ô này thì giữ nguyên. */
const zGiaBang = z
  .array(z.object({ bang_gia_id: zId, gia: zTien.nullable() }))
  .max(200)
  .nullish();
// Dấu hai chấm, chấm phẩy dùng để ghi nhiều thuộc tính vào một ô Excel nên không được nằm trong tên.
export const zThuocTinh = z
  .array(
    z.object({
      ten: z
        .string()
        .trim()
        .min(1, 'Chưa nhập tên thuộc tính')
        .max(50, 'Tên thuộc tính tối đa 50 chữ')
        .regex(/^[^:;]*$/, 'Tên thuộc tính không dùng dấu hai chấm, chấm phẩy'),
      gia_tri: z
        .string()
        .trim()
        .min(1, 'Chưa nhập giá trị của thuộc tính')
        .max(200, 'Giá trị thuộc tính tối đa 200 chữ')
        .regex(/^[^;]*$/, 'Giá trị thuộc tính không dùng dấu chấm phẩy'),
    }),
  )
  .max(10, 'Mỗi hàng tối đa 10 thuộc tính')
  .refine((ds) => new Set(ds.map((d) => d.ten.toLowerCase())).size === ds.length, 'Một thuộc tính bị nhập hai lần');
const soLuong = z.coerce.number().min(0).max(1_000_000).refine(le3, 'Số lượng chỉ được tối đa 3 số lẻ').default(0);
export const zHang = z.object({
  ma: z.string().trim().max(40).default(''),
  ten: z.string().trim().min(1, 'Chưa nhập tên hàng').max(300),
  loai: z.enum(['hang', 'dich_vu', 'combo']).default('hang'),
  nhom_id: zId.nullish(),
  thuong_hieu: chu,
  vi_tri: chu,
  mo_ta: z.string().trim().max(3000).default(''),
  ton_min: soLuong,
  ton_max: soLuong,
  don_vi: z.string().trim().min(1, 'Chưa nhập đơn vị').max(40),
  gia_ban: zTien,
  ma_vach: maVach,
  don_vi_phu: z
    .array(
      z.object({
        id: zId.nullish(),
        ten: z.string().trim().min(1, 'Chưa nhập tên đơn vị phụ').max(40),
        quy_doi: z.coerce.number().gt(1, 'Quy đổi phải lớn hơn 1').max(100_000).refine(le3, 'Quy đổi chỉ được tối đa 3 số lẻ'),
        gia_ban: zTien,
        ma_vach: maVach,
        ban_truc_tiep: z.boolean().default(true),
        gia_bang: zGiaBang,
      }),
    )
    .max(10)
    .default([]),
  ton_dau: soLuong,
  gia_von_dau: zTien.default(0),
  theo_doi: z.enum(['khong', 'lo', 'serial']).default('khong'),
  san_xuat: z.boolean().default(false),
  bao_hanh: z.number().int().min(0).max(240).default(0),
  bao_tri: z.number().int().min(0).max(240).default(0),
  thue: z.enum(THUE).default(''),
  anh: zAnh.default(''),
  anh_phu: z.array(zAnh.min(1, 'Ảnh đang trống')).max(4, 'Mỗi hàng tối đa 5 ảnh').default([]),
  trong_luong: z.coerce.number().min(0).max(100_000_000).refine(le3, 'Trọng lượng chỉ được tối đa 3 số lẻ').default(0),
  ban_truc_tiep: z.boolean().default(true),
  goc_truc_tiep: z.boolean().default(true),
  tich_diem: z.boolean().default(true),
  mau_ghi_chu: z.string().trim().max(500, 'Mẫu ghi chú tối đa 500 chữ').default(''),
  thuoc_tinh: zThuocTinh.default([]),
  chi_nhanh_ids: z.array(zId).min(1, 'Chọn ít nhất một chi nhánh được bán').max(500).nullish(),
  gia_bang: zGiaBang,
  cung_loai: zId.nullish(),
  thanh_phan: z
    .array(
      z.object({
        hang_hoa_id: zId,
        so_luong: z.coerce
          .number()
          .positive('Số lượng thành phần phải lớn hơn 0')
          .max(1_000_000)
          .refine(le3, 'Số lượng thành phần chỉ được tối đa 3 số lẻ'),
      }),
    )
    .max(100)
    .default([]),
});
type Hang = z.infer<typeof zHang>;

/** Món hàng đang ghi trong sổ, đúng dạng biểu mẫu gửi lên. Không kèm giá riêng ở các bảng giá: không gửi thì giá riêng giữ nguyên. */
async function hangDangGhi(t: Tx, id: string): Promise<Partial<Hang>> {
  const [h] = await t.q<Partial<Hang>>(
    `select h.ma, h.ten, h.loai, h.nhom_id, h.thuong_hieu, h.vi_tri, h.mo_ta, h.ton_min::float8 as ton_min, h.ton_max::float8 as ton_max, h.theo_doi, h.san_xuat,
       h.bao_hanh, h.bao_tri, h.thue, h.anh, h.anh_phu, h.trong_luong::float8 as trong_luong, h.ban_truc_tiep, h.tich_diem, h.mau_ghi_chu, h.thuoc_tinh, h.chi_nhanh_ids,
       h.cung_loai, d.ten as don_vi, d.gia_ban, d.ma_vach, d.ban_truc_tiep as goc_truc_tiep
     from hang_hoa h join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc where h.id = $1`,
    [id],
  );
  return {
    ...h,
    gia_bang: undefined,
    don_vi_phu: await t.q(
      'select id, ten, quy_doi::float8 as quy_doi, gia_ban, ma_vach, ban_truc_tiep from don_vi_tinh where hang_hoa_id = $1 and not la_goc and hoat_dong order by quy_doi',
      [id],
    ),
    thanh_phan: await t.q('select thanh_phan_id as hang_hoa_id, so_luong::float8 as so_luong from thanh_phan where hang_hoa_id = $1', [id]),
  };
}

/** Đặt giá riêng của một đơn vị ở các bảng giá. Chỉ ghi chỗ khác giá đang có, nên người không được sửa giá vẫn sửa được phần khác của hàng. */
async function ghiGiaBang(t: Tx, c: NguCanh, ten: string, donVi: string, gia: z.infer<typeof zGiaBang>) {
  if (!gia?.length) return;
  if (new Set(gia.map((g) => g.bang_gia_id)).size !== gia.length) throw new Loi(400, 'Một bảng giá bị nhập hai lần');
  const cu = new Map(
    (
      await t.q<{ id: string; ten: string; gia: number | null }>(
        'select b.id, b.ten, g.gia from bang_gia b left join bang_gia_dong g on g.bang_gia_id = b.id and g.don_vi_id = $2 where b.id = any($1::uuid[])',
        [gia.map((g) => g.bang_gia_id), donVi],
      )
    ).map((b) => [b.id, b]),
  );
  for (const g of gia) {
    const b = cu.get(g.bang_gia_id);
    if (!b) throw new Loi(400, 'Có bảng giá không còn trong danh sách');
    if (b.gia === g.gia) continue;
    can(c, 'gia.sua', 'Bạn không có quyền sửa bảng giá');
    if (g.gia === null) await t.q('delete from bang_gia_dong where bang_gia_id = $1 and don_vi_id = $2', [b.id, donVi]);
    else
      await t.q('insert into bang_gia_dong values ($1,$2,$3) on conflict (bang_gia_id, don_vi_id) do update set gia = excluded.gia', [
        b.id,
        donVi,
        g.gia,
      ]);
    await nhatKy(t, c, 'bang_gia', `Bảng giá ${b.ten}: ${ten} ${g.gia === null ? 'về giá chung' : `giá ${g.gia}`}`);
  }
}

async function ghiDonVi(t: Tx, c: NguCanh, hang: string, b: Hang) {
  const [goc] = await t.q<{ id: string }>(
    `insert into don_vi_tinh (hang_hoa_id, ten, gia_ban, ma_vach, ban_truc_tiep, la_goc) values ($1,$2,$3,$4,$5,true)
     on conflict (hang_hoa_id) where la_goc do update set ten = excluded.ten, gia_ban = excluded.gia_ban, ma_vach = excluded.ma_vach, ban_truc_tiep = excluded.ban_truc_tiep returning id`,
    [hang, b.don_vi, b.gia_ban, b.ma_vach, b.goc_truc_tiep],
  );
  await ghiGiaBang(t, c, `${b.ten}, ${b.don_vi}`, goc!.id, b.gia_bang);
  const cu = new Map(
    (
      await t.q<{ id: string; ten: string; quy_doi: string }>('select * from don_vi_tinh where hang_hoa_id = $1 and not la_goc and hoat_dong', [hang])
    ).map((d) => [d.id, d]),
  );
  const giu = new Set(b.don_vi_phu.map((d) => d.id).filter(Boolean));
  const bo = [...cu.keys()].filter((id) => !giu.has(id));
  if (bo.length) await soatBoDonVi(t, bo);
  // Đơn vị bị bỏ vẫn còn trong phiếu cũ, nên chỉ ngừng dùng và nhả mã vạch.
  for (const id of bo) await t.q('update don_vi_tinh set hoat_dong = false, ma_vach = null where id = $1', [id]);
  for (const d of b.don_vi_phu) {
    if (!d.id) {
      const [m] = await t.q<{ id: string }>(
        'insert into don_vi_tinh (hang_hoa_id, ten, quy_doi, gia_ban, ma_vach, ban_truc_tiep) values ($1,$2,$3,$4,$5,$6) returning id',
        [hang, d.ten, d.quy_doi, d.gia_ban, d.ma_vach, d.ban_truc_tiep],
      );
      await ghiGiaBang(t, c, `${b.ten}, ${d.ten}`, m!.id, d.gia_bang);
      continue;
    }
    const x = cu.get(d.id);
    if (!x) throw new Loi(400, 'Đơn vị phụ không thuộc hàng này');
    if (Number(x.quy_doi) !== d.quy_doi && (await t.q('select 1 from chung_tu_dong where don_vi_id = $1 limit 1', [d.id])).length) {
      throw vuong(`Đơn vị ${x.ten} đã có giao dịch, không đổi số quy đổi được. Hãy bỏ đơn vị này rồi thêm đơn vị mới`);
    }
    await t.q('update don_vi_tinh set ten = $2, quy_doi = $3, gia_ban = $4, ma_vach = $5, ban_truc_tiep = $6 where id = $1', [
      d.id,
      d.ten,
      d.quy_doi,
      d.gia_ban,
      d.ma_vach,
      d.ban_truc_tiep,
    ]);
    await ghiGiaBang(t, c, `${b.ten}, ${d.ten}`, d.id, d.gia_bang);
  }
}

/** Thành phần của combo hoặc hàng sản xuất. Combo không lồng combo; hàng sản xuất không vòng lại chính nó. */
async function ghiThanhPhan(t: Tx, hang: string, b: Hang) {
  const dung = b.loai === 'combo' || b.san_xuat;
  if (b.loai === 'combo' && !b.thanh_phan.length) throw new Loi(400, 'Combo phải có ít nhất một thành phần');
  if (b.san_xuat && !b.thanh_phan.length) throw new Loi(400, 'Hàng sản xuất phải khai báo thành phần');
  if (b.loai !== 'hang' && (b.theo_doi !== 'khong' || b.san_xuat)) throw new Loi(400, 'Chỉ hàng hóa thường mới theo dõi lô, serial hoặc sản xuất');
  await t.q('delete from thanh_phan where hang_hoa_id = $1', [hang]);
  if (!dung) return;
  const ids = b.thanh_phan.map((p) => p.hang_hoa_id);
  if (new Set(ids).size !== ids.length) throw new Loi(400, 'Một thành phần bị nhập hai lần');
  const cua = await t.q<{ id: string; ten: string; loai: string; theo_doi: string }>(
    // Giữ khóa để máy khác không đổi loại của món giữa lúc đang lưu combo.
    'select id, ten, loai, theo_doi from hang_hoa where id = any($1::uuid[]) order by id for share',
    [ids],
  );
  if (cua.length !== ids.length) throw new Loi(400, 'Có thành phần không còn trong danh mục');
  // Gói kèm công thợ: combo nhận cả dịch vụ, nhưng phải có ít nhất một món trong kho để biết còn bán được mấy gói.
  const la = cua.find((h) => h.loai !== 'hang' && !(b.loai === 'combo' && h.loai === 'dich_vu'));
  if (la) throw new Loi(400, `${la.ten} là ${la.loai === 'combo' ? 'combo' : 'dịch vụ'} nên không làm thành phần được`);
  if (!cua.some((h) => h.loai === 'hang')) throw new Loi(400, 'Combo phải có ít nhất một món hàng trong kho, không chỉ có dịch vụ');
  const serial = cua.find((h) => h.theo_doi === 'serial');
  if (serial) throw vuong(`${serial.ten} quản lý theo serial nên không làm thành phần được`);
  if (
    ids.includes(hang) ||
    (
      await t.q(
        `with recursive duoi as (select thanh_phan_id from thanh_phan where hang_hoa_id = any($1::uuid[]) union select p.thanh_phan_id from thanh_phan p join duoi on p.hang_hoa_id = duoi.thanh_phan_id) select 1 from duoi where thanh_phan_id = $2`,
        [ids, hang],
      )
    ).length
  )
    throw vuong('Hàng không thể là thành phần của chính nó');
  for (const p of b.thanh_phan) await t.q('insert into thanh_phan values ($1,$2,$3)', [hang, p.hang_hoa_id, p.so_luong]);
}
/** Món đang nằm trong combo, công thức sản xuất, hoặc từng bán trong combo mà đổi loại thì kho trừ sai. */
async function soatDangDung(t: Tx, id: string) {
  if ((await t.q('select 1 from the_kho where hang_hoa_id = $1 union all select 1 from chung_tu_dong where hang_hoa_id = $1 limit 1', [id])).length)
    throw vuong('Hàng đã có giao dịch, không đổi loại được');
  const [g] = await t.q<{ ten: string }>(
    `select string_agg(ten, ', ' order by ten) as ten from (select h.ten from thanh_phan p join hang_hoa h on h.id = p.hang_hoa_id where p.thanh_phan_id = $1 order by h.ten limit 3) x`,
    [id],
  );
  if (g?.ten) throw vuong(`Món này đang nằm trong ${g.ten} nên không đổi loại được. Hãy bỏ món này ra khỏi đó trước`);
  if ((await t.q('select 1 from chung_tu_tp where hang_hoa_id = $1 limit 1', [id])).length)
    throw vuong('Món này đã bán trong combo hoặc đã dùng để sản xuất nên không đổi loại được. Hãy thêm một hàng mới');
}
/** Mọi cột của hàng ghi được từ form, cho cả thêm và sửa. */
async function cotHang(t: Tx, b: Hang, ma: string): Promise<Record<string, unknown>> {
  const cn = b.chi_nhanh_ids ? [...new Set(b.chi_nhanh_ids)] : null;
  await coDu(t, 'chi_nhanh', 'id', cn ?? [], 'Có chi nhánh không còn trong danh sách');
  // Bỏ ảnh đầu thì ảnh kế tiếp lên làm ảnh chính, để danh sách và quầy vẫn có hình.
  const [anh = '', ...anhPhu] = [b.anh, ...b.anh_phu].filter(Boolean);
  return {
    ma,
    ten: b.ten,
    ten_tim: boDau(`${b.ten} ${ma}`),
    loai: b.loai,
    nhom_id: b.nhom_id ?? null,
    thuong_hieu: b.thuong_hieu,
    vi_tri: b.vi_tri,
    mo_ta: b.mo_ta,
    ton_min: b.ton_min,
    ton_max: b.ton_max,
    theo_doi: b.theo_doi,
    san_xuat: b.san_xuat,
    bao_hanh: b.bao_hanh,
    bao_tri: b.bao_tri,
    anh,
    anh_phu: anhPhu,
    cung_loai: b.cung_loai ?? null,
    thue: b.thue,
    trong_luong: b.trong_luong,
    ban_truc_tiep: b.ban_truc_tiep,
    tich_diem: b.tich_diem,
    mau_ghi_chu: b.mau_ghi_chu,
    thuoc_tinh: JSON.stringify(b.thuoc_tinh),
    chi_nhanh_ids: cn,
  };
}

/** Khai tồn đầu là đưa hàng và giá vốn vào sổ kho, nên cần quyền kho, không chỉ quyền sửa hàng. */
function canKhaiTon(c: NguCanh) {
  if (!co(c, 'kho.kiem') && !co(c, 'nhap.tao'))
    throw new Loi(403, 'Khai tồn kho ban đầu cần quyền kiểm kho hoặc nhập hàng. Hãy để tồn bằng 0 rồi nhờ người giữ kho nhập');
}

/** Hai mã chỉ khác chữ hoa, chữ thường là một mã: máy quét và ô tìm không phân biệt được. Khóa theo mã để hai máy thêm cùng lúc cũng bị chặn. */
async function hangCungMa(t: Tx, ma: string, tru: string | null = null) {
  await t.q('select pg_advisory_xact_lock(hashtextextended(lower($1), 2))', [ma]);
  return (
    await t.q<{ ma: string; ten: string }>('select ma, ten from hang_hoa where lower(ma) = lower($1) and id is distinct from $2 limit 1', [ma, tru])
  )[0];
}
async function soatMa(t: Tx, ma: string, tru?: string) {
  const h = await hangCungMa(t, ma, tru);
  if (h) throw vuong(`Mã hàng đã có: ${h.ma}, ${h.ten}${h.ma === ma ? '' : '. Chữ hoa và chữ thường tính là một mã'}`);
}

export async function taoHang(t: Tx, c: NguCanh, b: Hang): Promise<string> {
  if (b.ton_dau > 0) canKhaiTon(c);
  if (b.ma) await soatMa(t, b.ma);
  let ma = b.ma || (await layMa(t, 'SP'));
  // Mã nhập từ file có thể đã chiếm số kế tiếp: bỏ qua số đó.
  while (!b.ma && (await hangCungMa(t, ma))) ma = await layMa(t, 'SP');
  const cot = { ...(await cotHang(t, b, ma)), nguoi_tao_id: c.nd.id };
  const [h] = await t.q<{ id: string }>(
    `insert into hang_hoa (${Object.keys(cot).join(', ')}) values (${Object.keys(cot).map((_, i) => `$${i + 1}`)}) returning id`,
    Object.values(cot),
  );
  // Hàng gốc của mẫu cũng mang mã mẫu, để mở hàng nào cũng thấy đủ các màu, cỡ còn lại.
  if (b.cung_loai) await t.q('update hang_hoa set cung_loai = id where id = $1 and cung_loai is null', [b.cung_loai]);
  await ghiDonVi(t, c, h!.id, b);
  await ghiThanhPhan(t, h!.id, b);
  if (b.ton_dau > 0 && b.theo_doi === 'serial') throw vuong('Hàng theo serial không nhập tồn đầu ở đây được. Hãy lập phiếu nhập để ghi từng serial');
  if (b.ton_dau > 0 && b.loai === 'hang') {
    const bang = await khoaTon(t, c.cn, [h!.id]);
    const sl = docThapPhan(b.ton_dau.toFixed(3), 3);
    await ghiKho(t, bang, {
      chiNhanh: c.cn,
      hang: h!.id,
      ten: b.ten,
      loai: 'dau_ky',
      ma: 'Tồn đầu',
      sl,
      giaTri: sl * BigInt(b.gia_von_dau) * 10n,
      giaGd: b.gia_von_dau,
      choAm: false,
    });
  }
  await nhatKy(t, c, 'hang_hoa', `Thêm hàng ${ma} ${b.ten}`);
  return h!.id;
}

/** Như DON_MO nhưng của một mặt hàng ($1) ở mọi chi nhánh, để xem cạnh tồn từng chi nhánh. */
const DAT_MOI_NOI = `select c.chi_nhanh_id, sum((d.so_luong - d.so_da_tra) * d.quy_doi) filter (where c.loai = 'DH') as khach, sum((d.so_luong - d.so_da_tra) * d.quy_doi) filter (where c.loai = 'DN') as ncc
  from chung_tu_dong d join chung_tu c on c.id = d.chung_tu_id where d.hang_hoa_id = $1 and c.loai in ('DH','DN') and c.trang_thai in ('cho','mot_phan') group by 1`;
const GOC = '(select v.ten from don_vi_tinh v where v.hang_hoa_id = h.id and v.la_goc)';
const ANH_BAN = '(extract(epoch from h.sua_luc) * 1000)::bigint as anh_ban';
const COT = `h.id, h.ma, h.ten, h.loai, h.nhom_id, n.ten as nhom, h.thuong_hieu, h.vi_tri, h.mo_ta, h.ton_min, h.ton_max, h.hoat_dong, h.tao_luc, h.theo_doi, h.san_xuat, h.bao_hanh, h.bao_tri, h.anh <> '' as co_anh, (h.anh <> '')::int + cardinality(h.anh_phu) as so_anh, ${ANH_BAN}, h.cung_loai, h.thue,
  h.trong_luong, h.ban_truc_tiep, d.ban_truc_tiep as goc_truc_tiep, h.tich_diem, h.mau_ghi_chu, h.thuoc_tinh, h.chi_nhanh_ids, h.chi_nhanh_ids is null or $1 = any(h.chi_nhanh_ids) as ban_o_day,
  (select string_agg(c.ten, '; ' order by c.tao_luc, c.ten) from chi_nhanh c where c.id = any(h.chi_nhanh_ids)) as chi_nhanh, ${COT_DAT}, ${CON_NGAY} as con_ngay,
  d.id as don_vi_id, d.ten as don_vi, d.gia_ban, d.ma_vach, ${TON} as ton, ${VON} as gia_von, coalesce(k.gia_tri, 0) as gia_tri, (select u.ten from nguoi_dung u where u.id = h.nguoi_tao_id) as nguoi_tao`;
const TU = `from hang_hoa h join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc left join nhom_hang n on n.id = h.nhom_id
  left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 left join ${DON_MO} o on o.hang_hoa_id = h.id left join ${BAN_30} b30 on b30.hang_hoa_id = h.id`;

/** Quét serial hoặc số lô thì ra đúng hàng đang còn ở chi nhánh. */
const NAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;
const COLO = `(h.theo_doi <> 'khong' and d.la_goc and exists (select 1 from lo_hang o join ton_lo w on w.lo_id = o.id and w.so_luong > 0 and w.chi_nhanh_id = ? where o.hang_hoa_id = h.id and lower(o.so_lo) = lower(?)))`;

/** Tìm theo từng ô: chữ gõ vào ô nào chỉ dò đúng ô đó. */
const O_TIM: Record<string, string> = {
  tim_ten: 'h.ten_tim like all (?::text[])',
  tim_lo: 'exists (select 1 from lo_hang o where o.hang_hoa_id = h.id and lower(o.so_lo) like all (?::text[]))',
  tim_ghi_chu: `bo_dau(h.mo_ta || ' ' || h.mau_ghi_chu) like all (?::text[])`,
};
/** Các ô lọc theo thuộc tính, cách bán, sức bán và nhà cung cấp của danh sách hàng. */
function locThem(l: Loc, x: NguCanh, c: Context<Bien>) {
  const [ten, gt] = [c.req.query('thuoc_tinh'), c.req.query('gia_tri')];
  if (ten) l.them('h.thuoc_tinh @> ?::jsonb', JSON.stringify([gt ? { ten, gia_tri: gt } : { ten }]));
  if (c.req.query('nguoi_tao')) l.them('h.nguoi_tao_id = ?', zId.parse(c.req.query('nguoi_tao')));
  if (c.req.query('sao')) l.them(LOC_SAO('hang', 'h.id'), x.nd.id);
  for (const [o, sql] of Object.entries(O_TIM)) {
    const q = tuTim(boDau(c.req.query(o) ?? ''));
    if (q.length) l.them(sql, q);
  }
  const ban = c.req.query('truc_tiep');
  if (ban) l.them('h.ban_truc_tiep = ?', ban === 'co');
  const hetHang = c.req.query('du_kien');
  if (hetHang === 'khong_ban') l.them(`h.loai = 'hang' and coalesce(b30.sl, 0) = 0`);
  else if (hetHang === 'tren_30') l.them(`${CON_NGAY} > 30`);
  else if (hetHang) l.them(`${CON_NGAY} <= ?`, z.coerce.number().int().min(0).max(365).parse(hetHang));
  if (c.req.query('ncc')) {
    if (!co(x, 'ncc.sua')) can(x, 'nhap.tao', 'Bạn không có quyền xem hàng của từng nhà cung cấp');
    l.them(
      `h.id in (select d.hang_hoa_id from chung_tu c join chung_tu_dong d on d.chung_tu_id = c.id where c.loai = 'PN' and c.trang_thai = 'hoan_thanh' and c.chi_nhanh_id = $1 and c.doi_tac_id = ?)`,
      zId.parse(c.req.query('ncc')),
    );
  }
}
function locHang(x: NguCanh, c: Context<Bien>) {
  const l = new Loc();
  l.ts.push(x.cn);
  const q = boDau(c.req.query('q') ?? '');
  if (q)
    l.them(
      'h.ten_tim like all (?::text[]) or h.id in (select v.hang_hoa_id from don_vi_tinh v where lower(v.ma_vach) = ?) or h.id in (select o.hang_hoa_id from lo_hang o where lower(o.so_lo) = ?)',
      tuTim(q),
      q,
      q,
    );
  // Đúng cả tên, không kể dấu và chữ hoa. `ten_tim` là tên kèm mã, nên phần đầu lọc bằng chỉ mục rồi mới so trọn.
  const trung = boDau(c.req.query('trung_ten') ?? '');
  if (trung) l.them(`h.ten_tim like ? and h.ten_tim = ? || ' ' || bo_dau(h.ma)`, `${trung.replace(/[\\%_]/g, '\\$&')} %`, trung);
  if (c.req.query('thuong_hieu')) l.them('h.thuong_hieu = ?', c.req.query('thuong_hieu'));
  if (c.req.query('vi_tri')) l.them('h.vi_tri = ?', c.req.query('vi_tri'));
  if (c.req.query('don_vi'))
    l.them('exists (select 1 from don_vi_tinh v where v.hang_hoa_id = h.id and v.hoat_dong and v.ten = ?)', c.req.query('don_vi'));
  if (c.req.query('nhom')) l.them(`h.nhom_id in ${CAY_NHOM}`, zId.parse(c.req.query('nhom')));
  locThem(l, x, c);
  locNgay(l, c, 'h.tao_luc');
  const loai = c.req.query('loai');
  if (loai === 'san_xuat') l.them('h.san_xuat');
  else if (loai === 'lo' || loai === 'serial') l.them('h.theo_doi = ?', loai);
  else if (loai) l.them('h.loai = ?', loai);
  const tt = c.req.query('trang_thai') ?? 'dang_ban';
  if (tt !== 'tat_ca') l.them('h.hoat_dong = ?', tt === 'dang_ban');
  const ton = c.req.query('ton');
  if (ton === 'duoi_min') l.them(`h.loai = 'hang' and coalesce(k.so_luong,0) < h.ton_min`);
  if (ton === 'vuot_max') l.them('h.ton_max > 0 and coalesce(k.so_luong,0) > h.ton_max');
  if (ton === 'con') l.them(`${TON} > 0`);
  if (ton === 'het') l.them(`h.loai = 'hang' and coalesce(k.so_luong,0) <= 0`);
  return l;
}

async function xoaHang(t: Tx, id: string) {
  if (
    (
      await t.q(
        'select 1 from the_kho where hang_hoa_id = $1 union all select 1 from chung_tu_dong where hang_hoa_id = $1 union all select 1 from chung_tu_tp where hang_hoa_id = $1 limit 1',
        [id],
      )
    ).length
  )
    throw vuong('Hàng đã có giao dịch nên không xóa được. Hãy chọn Ngừng bán');
  const [cha] = await t.q<{ ten: string }>(
    'select h.ten from thanh_phan p join hang_hoa h on h.id = p.hang_hoa_id where p.thanh_phan_id = $1 order by h.ten_tim limit 1',
    [id],
  );
  if (cha) throw vuong(`Hàng đang là thành phần của ${cha.ten} nên không xóa được. Hãy bỏ khỏi đó trước`);
  await soatXoaHang(t, 'hang', id);
  await t.q('delete from ton_kho where hang_hoa_id = $1', [id]);
  const [h] = await t.q<{ ma: string; ten: string }>('delete from hang_hoa where id = $1 returning ma, ten', [id]);
  if (!h) throw new Loi(404, 'Không thấy hàng này');
  return h;
}

const zNhieu = z.object({
  hang: z.array(zId).min(1, 'Chưa chọn hàng nào').max(1000, 'Mỗi lần làm tối đa 1.000 hàng'),
  viec: z.enum(['nhom', 'ngung', 'mo', 'bat_truc_tiep', 'tat_truc_tiep', 'bat_diem', 'tat_diem', 'xoa']),
  /** Nhóm chuyển tới; trống là bỏ khỏi nhóm. */
  nhom_id: zId.nullish(),
});
type Viec = z.infer<typeof zNhieu>['viec'];
const DOI: Record<Exclude<Viec, 'xoa'>, [string, string]> = {
  nhom: ['nhom_id = $2::uuid', 'Chuyển nhóm'],
  ngung: ['hoat_dong = false', 'Ngừng bán'],
  mo: ['hoat_dong = true', 'Bán lại'],
  bat_truc_tiep: ['ban_truc_tiep = true', 'Bật bán trực tiếp'],
  tat_truc_tiep: ['ban_truc_tiep = false', 'Tắt bán trực tiếp'],
  bat_diem: ['tich_diem = true', 'Bật tích điểm'],
  tat_diem: ['tich_diem = false', 'Tắt tích điểm'],
};

interface KqNhieu {
  cau: string;
  xong: { ma: string }[];
  bo_qua: { ma: string; ten: string; ly_do: string }[];
}
/** Món nào xóa không được thì để nguyên và ghi lại vì sao. */
async function xoaNhieu(t: Tx, ids: string[]): Promise<KqNhieu> {
  const kq: KqNhieu = { cau: 'Xóa', xong: [], bo_qua: [] };
  for (const h of await t.q<{ id: string; ma: string; ten: string }>('select id, ma, ten from hang_hoa where id = any($1::uuid[]) order by id', [
    ids,
  ]))
    try {
      kq.xong.push(await xoaHang(t, h.id));
    } catch (e) {
      if (!(e instanceof Loi)) throw e;
      kq.bo_qua.push({ ma: h.ma, ten: h.ten, ly_do: e.message });
    }
  return kq;
}
async function doiNhieu(t: Tx, viec: Exclude<Viec, 'xoa'>, ids: string[], nhom: string | null): Promise<KqNhieu> {
  const [dat, cau] = DOI[viec];
  if (viec !== 'nhom') return { cau, bo_qua: [], xong: await t.q(`update hang_hoa set ${dat} where id = any($1::uuid[]) returning ma`, [ids]) };
  const [n] = nhom ? await t.q<{ ten: string }>('select ten from nhom_hang where id = $1', [nhom]) : [];
  if (nhom && !n) throw new Loi(400, 'Nhóm hàng không còn trong danh sách');
  const xong = await t.q<{ ma: string }>(`update hang_hoa set ${dat} where id = any($1::uuid[]) returning ma`, [ids, nhom]);
  return { cau: n ? `Chuyển sang nhóm ${n.ten}` : 'Bỏ khỏi nhóm', bo_qua: [], xong };
}

/** Những thay đổi cần tra lại được trong nhật ký, viết nối sau tên hàng. */
const daDoi = (cu: Record<string, unknown>, b: Hang, cn: unknown) =>
  [
    cu.gia_ban !== b.gia_ban && `giá bán ${cu.gia_ban} thành ${b.gia_ban}`,
    cu.ban_truc_tiep !== b.ban_truc_tiep && (b.ban_truc_tiep ? 'bật bán trực tiếp' : 'tắt bán trực tiếp'),
    cu.tich_diem !== b.tich_diem && (b.tich_diem ? 'bật tích điểm' : 'tắt tích điểm'),
    String(cu.chi_nhanh_ids ?? '') !== String(cn ?? '') && 'đổi chi nhánh được bán',
  ]
    .filter(Boolean)
    .map((d) => `, ${d}`)
    .join('');

export function routeHangHoa(app: Hono<Bien>) {
  // Tìm nhanh cho quầy và cho form lập phiếu: mỗi dòng là một đơn vị bán được.
  app.get('/api/hang-hoa/tim', async (c) => {
    const x = c.get('ctx');
    const tho = (c.req.query('q') ?? '').trim();
    const l = new Loc();
    l.ts.push(x.cn, tho.toLowerCase(), c.req.query('bang_gia') ? zId.parse(c.req.query('bang_gia')) : null);
    // Gõ "nhớt" thì Nhớt máy đứng trước Công thay nhớt.
    l.ts.push(`${boDau(tho).replace(/[\\%_]/g, '\\$&')}%`);
    l.them('h.hoat_dong and d.hoat_dong');
    if (tho)
      l.them(
        `h.ten_tim like all (?::text[]) or lower(d.ma_vach) = lower(?) or lower(h.ma) = lower(?) or ${COLO}`,
        tuTim(boDau(tho)),
        tho,
        tho,
        x.cn,
        tho,
      );
    if (c.req.query('nhom')) l.them(`h.nhom_id in ${CAY_NHOM}`, zId.parse(c.req.query('nhom')));
    // Quầy bán và đặt hàng gửi ban=1. Nơi khác (nhập, kiểm, xuất, chọn thành phần, in tem) phải thấy đủ mọi hàng.
    if (c.req.query('ban')) l.them(BAN_DUOC);
    if (c.req.query('kho')) l.them(`h.loai = 'hang'`);
    if (c.req.query('san_xuat')) l.them('h.san_xuat');
    const r = await x.db.q(
      `select d.id as don_vi_id, h.id as hang_hoa_id, h.nhom_id, h.ma, h.ten, h.loai, h.theo_doi, h.san_xuat, h.bao_hanh, h.thue, h.anh <> '' as co_anh, ${ANH_BAN}, d.ten as don_vi, d.quy_doi, d.la_goc, coalesce(g.gia, d.gia_ban) as gia_ban, d.ma_vach, ${GOC} as don_vi_goc,
              h.thuoc_tinh, h.mau_ghi_chu, h.tich_diem, ${BAN_DUOC} as ban_duoc, ${COT_DAT}, ${TON} as ton, ${VON} as gia_von,
              (select json_build_object('id', o.id, 'so_lo', o.so_lo, 'han_dung', o.han_dung) from lo_hang o join ton_lo w on w.lo_id = o.id and w.so_luong > 0 and w.chi_nhanh_id = $1 where h.theo_doi <> 'khong' and o.hang_hoa_id = h.id and lower(o.so_lo) = $2 order by o.han_dung limit 1) as lo,
              (lower(d.ma_vach) = $2 or lower(h.ma) = $2) is true as trung_ma, count(*) over ()::int as tong_so
         from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1
         left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = $3::uuid left join ${DON_MO} o on o.hang_hoa_id = h.id
        ${l.sql} order by (lower(d.ma_vach) = $2) is true desc, (lower(h.ma) = $2) desc, (h.ten_tim like $4) desc, h.ten_tim, h.id, d.quy_doi ${trang(c)}`,
      l.ts,
    );
    return c.json(r.map((h) => anVon(x, h)));
  });

  // Đơn vị và giá hiện hành của một nhóm hàng đang có trong giỏ (đổi đơn vị, đổi bảng giá, mở lại nháp).
  app.post('/api/hang-hoa/don-vi', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ hang: z.array(zId).max(1000), bang_gia_id: zId.nullish() }));
    return c.json(
      await x.db.q(
        `select d.id as don_vi_id, d.hang_hoa_id, h.nhom_id, h.loai, h.theo_doi, d.ten as don_vi, d.quy_doi, ${GOC} as don_vi_goc, coalesce(g.gia, d.gia_ban) as gia_ban, ${BAN_DUOC} as ban_duoc, ${TON} as ton, ${COT_DAT}, ${NANG} as trong_luong
         from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = $3::uuid
         left join ton_kho k on k.hang_hoa_id = d.hang_hoa_id and k.chi_nhanh_id = $1 left join ${DON_MO} o on o.hang_hoa_id = d.hang_hoa_id
        where d.hang_hoa_id = any($2::uuid[]) and d.hoat_dong order by d.quy_doi`,
        [x.cn, b.hang, b.bang_gia_id ?? null],
      ),
    );
  });

  app.get('/api/hang-hoa', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const l = locHang(x, c);
    // Gõ đủ mã thì hàng đó phải đứng đầu, dù mã của nhiều hàng khác cũng chứa các chữ đó.
    const q = boDau(c.req.query('q') ?? '');
    const sx = sapXep(
      c,
      {
        ma: 'h.ma',
        ten: 'h.ten_tim',
        gia_ban: 'd.gia_ban',
        ton: TON,
        tao_luc: 'h.tao_luc',
        nguoi_tao: '(select u.ten from nguoi_dung u where u.id = h.nguoi_tao_id)',
        thuong_hieu: `nullif(h.thuong_hieu, '')`,
        vi_tri: `nullif(h.vi_tri, '')`,
        dat_khach: 'coalesce(o.khach, 0)',
        dat_ncc: 'coalesce(o.ncc, 0)',
        con_ngay: CON_NGAY,
        ton_min: 'h.ton_min',
        ton_max: 'h.ton_max',
      },
      `${q ? `(lower(h.ma) = $${l.ts.length + 1}) desc, ` : ''}h.tao_luc desc, h.id`,
    );
    const dong = await x.db.q(`select ${COT} ${TU} ${l.sql} ${sx} ${trang(c)}`, q ? [...l.ts, q] : l.ts);
    const [s] = await x.db.q<{ tong_so: number; ton: string; gia_tri: string; dat_khach: string; dat_ncc: string }>(
      `select count(*)::int as tong_so, coalesce(sum(k.so_luong),0) as ton, coalesce(sum(k.gia_tri),0) as gia_tri, coalesce(sum(o.khach),0) as dat_khach, coalesce(sum(o.ncc),0) as dat_ncc ${TU} ${l.sql}`,
      l.ts,
    );
    const { tong_so, ...tong } = s!;
    return c.json({ dong: (await themSao(x.db, x, 'hang', dong)).map((h) => anVon(x, h)), tong_so, tong: anVon(x, tong) });
  });

  app.get('/api/hang-hoa/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const id = zId.parse(c.req.param('id'));
    const [h] = await x.db.q(`select ${COT} ${TU} where h.id = $2`, [x.cn, id]);
    if (!h) throw new Loi(404, 'Không thấy hàng này');
    const phu = await x.db.q(
      'select id, ten, quy_doi, gia_ban, ma_vach, ban_truc_tiep from don_vi_tinh where hang_hoa_id = $1 and not la_goc and hoat_dong order by quy_doi',
      [id],
    );
    const cn = await x.db.q(
      `select c.id, c.ten, coalesce(k.so_luong, 0) as ton, coalesce(k.gia_von, 0) as gia_von, ${COT_DAT} from chi_nhanh c
        left join ton_kho k on k.chi_nhanh_id = c.id and k.hang_hoa_id = $1
        left join (${DAT_MOI_NOI}) o on o.chi_nhanh_id = c.id where c.hoat_dong order by c.tao_luc, c.ten`,
      [id],
    );
    const tp = await x.db.q(
      `select p.thanh_phan_id as hang_hoa_id, p.so_luong, g.ma, g.ten, u.ten as don_vi, coalesce(k.so_luong, 0) as ton, coalesce(k.gia_von, 0) as gia_von from thanh_phan p join hang_hoa g on g.id = p.thanh_phan_id join don_vi_tinh u on u.hang_hoa_id = g.id and u.la_goc left join ton_kho k on k.hang_hoa_id = g.id and k.chi_nhanh_id = $1 where p.hang_hoa_id = $2 order by g.ten_tim`,
      [x.cn, id],
    );
    const cl = h.cung_loai
      ? await x.db.q('select id, ma, ten from hang_hoa where cung_loai = $1 and id <> $2 order by ten_tim limit 200', [h.cung_loai, id])
      : [];
    const [a] = await x.db.q<{ anh: string; anh_phu: string[] }>('select anh, anh_phu from hang_hoa where id = $1', [id]);
    const gia = await x.db.q(
      'select g.don_vi_id, g.bang_gia_id, g.gia from bang_gia_dong g join bang_gia b on b.id = g.bang_gia_id and b.hoat_dong join don_vi_tinh d on d.id = g.don_vi_id and d.hoat_dong where d.hang_hoa_id = $1',
      [id],
    );
    return c.json({
      ...anVon(x, h),
      anh: a!.anh,
      anh_phu: a!.anh_phu,
      gia_bang: gia,
      thanh_phan: tp.map((k) => anVon(x, k)),
      hang_cung_loai: cl,
      don_vi_phu: phu,
      theo_chi_nhanh: cn.map((k) => anVon(x, k)),
    });
  });

  // Ảnh tải riêng để danh sách hàng luôn nhẹ, kể cả bản lưu trên máy lúc mất mạng.
  // `thu` là ảnh thứ mấy, từ 1 (ảnh chính) đến 5.
  app.get('/api/hang-hoa/:id/anh', async (c) => {
    const thu = z.coerce
      .number()
      .int()
      .min(1)
      .max(5)
      .parse(c.req.query('thu') || 1);
    const [a] = await c
      .get('ctx')
      .db.q<{ anh: string | null }>('select (array_prepend(anh, anh_phu))[$2::int] as anh from hang_hoa where id = $1', [
        zId.parse(c.req.param('id')),
        thu,
      ]);
    const m = moAnh(a?.anh ?? undefined);
    if (!m) throw new Loi(404, 'Hàng này chưa có ảnh');
    return c.body(m.than, 200, m.dau);
  });

  app.get('/api/hang-hoa/:id/the-kho', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const ts = [x.cn, await coHang(x, zId.parse(c.req.param('id')))];
    const dong = await x.db.q<{ loai: string; gia_gd: number; gia_von: string }>(
      `select k.stt, k.loai, k.chung_tu_id, k.ma_chung_tu, k.so_luong, k.gia_gd, k.gia_von, k.ton_cuoi, k.thoi_gian, d.ten as doi_tac, d.ma as doi_tac_ma, d.loai as doi_tac_loai
         from the_kho k left join chung_tu c on c.id = k.chung_tu_id left join doi_tac d on d.id = c.doi_tac_id
        where k.chi_nhanh_id = $1 and k.hang_hoa_id = $2 order by k.stt desc ${trang(c)}`,
      ts,
    );
    const [s] = await x.db.q('select count(*)::int as tong_so from the_kho where chi_nhanh_id = $1 and hang_hoa_id = $2', ts);
    const xemNhap = co(x, 'nhap.tao') || co(x, 'gia_von.xem');
    return c.json({
      dong: dong.map((k) => anVon(x, xemNhap || !['nhap', 'tra_nhap', 'dau_ky'].includes(k.loai) ? k : { ...k, gia_gd: null })),
      tong_so: s!.tong_so,
    });
  });

  // Lô, serial còn trong kho của chi nhánh (mặc định), hoặc tất cả để tra lịch sử.
  app.get('/api/hang-hoa/:id/lo', async (c) => {
    const x = c.get('ctx');
    if (!co(x, 'hang.xem')) can(x, 'ban.tao');
    return c.json(
      await x.db.q(
        // Hàng theo serial bán vài năm là quá 2.000 cái: lấy cái còn trong kho trước (gần hết hạn đứng đầu), rồi cái mới.
        `select z.id, z.so_lo, z.han_dung::text, z.ton, z.han_dung < (now() at time zone 'Asia/Ho_Chi_Minh')::date as het_han
        from (select l.id, l.so_lo, l.han_dung, l.tao_luc, coalesce(k.so_luong, 0) as ton from lo_hang l left join ton_lo k on k.lo_id = l.id and k.chi_nhanh_id = $1
          where l.hang_hoa_id = $2 and ($3 or k.so_luong > 0) order by coalesce(k.so_luong, 0) > 0 desc, case when k.so_luong > 0 then l.han_dung end nulls last, l.tao_luc desc, l.id limit 2000) z order by z.han_dung nulls last, z.tao_luc, z.id`,
        [x.cn, await coHang(x, zId.parse(c.req.param('id'))), !!c.req.query('tat_ca')],
      ),
    );
  });
  app.get('/api/lo/:id/lich-su', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const dong = await x.db.q(
      `select k.stt, k.so_luong, k.thoi_gian, n.ten as chi_nhanh, u.id as chung_tu_id, coalesce($3 in (u.chi_nhanh_id, u.chi_nhanh_den_id), false) as o_day, u.ma, u.loai, d.ten as doi_tac, d.ma as doi_tac_ma, d.loai as doi_tac_loai, h.theo_doi from the_lo k join lo_hang o on o.id = k.lo_id join hang_hoa h on h.id = o.hang_hoa_id join chi_nhanh n on n.id = k.chi_nhanh_id left join chung_tu u on u.id = k.chung_tu_id left join doi_tac d on d.id = u.doi_tac_id
        where k.lo_id = $1 and k.chi_nhanh_id = any($2::uuid[]) order by k.stt desc limit 500`,
      [zId.parse(c.req.param('id')), x.nd.chiNhanh.map((n) => n.id), x.cn],
    );
    if (!dong.length) throw new Loi(404, 'Không thấy lô này ở chi nhánh bạn làm việc');
    return c.json(dong);
  });
  app.get('/api/lo', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const serial = c.req.query('loai') === 'serial';
    const l = new Loc()
      .them('k.chi_nhanh_id = ? and h.theo_doi = ?', x.cn, serial ? 'serial' : 'lo')
      .them(c.req.query('da_xuat') ? 'k.so_luong <= 0' : 'k.so_luong > 0');
    const q = boDau(c.req.query('q') ?? '');
    if (q) l.them('h.ten_tim like all (?::text[]) or lower(o.so_lo) like all (?::text[])', tuTim(q), tuTim(q));
    const han = c.req.query('han');
    const { nhac_han_ngay } = await docThietLap(x.db);
    if (han === 'het') l.them(`o.han_dung < ${NAY}`);
    if (han === 'sap') l.them(`o.han_dung >= ${NAY} and o.han_dung <= ${NAY} + ?::int`, nhac_han_ngay);
    // Dòng nhắc ở Tổng quan đếm cả lô đã quá hạn, nên mở ra cũng phải thấy đủ cả hai.
    if (han === 'het_sap') l.them(`o.han_dung <= ${NAY} + ?::int`, nhac_han_ngay);
    if (han === 'con') l.them(`o.han_dung is null or o.han_dung > ${NAY} + ?::int`, nhac_han_ngay);
    const tu = `from ton_lo k join lo_hang o on o.id = k.lo_id join hang_hoa h on h.id = o.hang_hoa_id join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc left join ton_kho t on t.hang_hoa_id = h.id and t.chi_nhanh_id = k.chi_nhanh_id ${l.sql}`;
    const dong = await x.db.q(
      `select o.id, h.id as hang_hoa_id, h.ma, h.ten, d.ten as don_vi, o.so_lo, o.han_dung::text, k.so_luong as ton, o.han_dung - ${NAY} as con_ngay, round(k.so_luong * t.gia_von, 4) as gia_tri ${tu} order by o.han_dung nulls last, h.ten_tim, o.so_lo ${trang(c)}`,
      l.ts,
    );
    return c.json({ dong: dong.map((r) => anVon(x, r)), tong_so: (await x.db.q(`select count(*)::int as n ${tu}`, l.ts))[0]!.n });
  });

  app.post('/api/hang-hoa', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, zHang);
    return c.json({ id: await motLan(x, (t) => taoHang(t, x, b)) });
  });

  // Nhập từ file: máy khách đọc file rồi gửi từng dòng. Có dòng lỗi thì không ghi gì. Mã đã có: sửa các ô có ghi trong file; bỏ qua cột loại, tồn và giá vốn.
  app.post('/api/hang-hoa/nhap-file', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(
      c,
      z.object({
        thu: z.boolean(),
        dong: z.array(z.record(z.string(), z.unknown())).min(1, 'File không có dòng nào').max(5000, 'Mỗi lần nhập tối đa 5.000 dòng'),
      }),
    );
    /** `le` là số chữ số lẻ được nhận; null thì nhận hết, nơi dùng tự làm tròn. */
    const so = (max: number, le: number | null = 0) =>
      z
        .union([z.number(), z.string()])
        .nullish()
        .transform((v, k) => {
          if (v === null || v === undefined || v === '') return null;
          // Ô chữ kiểu Việt Nam: 12.500 hoặc 1.250,5
          const n =
            typeof v === 'number'
              ? v
              : /^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(v.trim())
                ? Number(v.trim().replaceAll('.', '').replace(',', '.'))
                : NaN;
          if (!(n >= 0 && n <= max) || (le !== null && Math.abs(n * 10 ** le - Math.round(n * 10 ** le)) > 1e-6)) {
            k.addIssue({ code: 'custom', message: 'phải là số' });
            return z.NEVER;
          }
          return n;
        });
    const coKhong = z
      .union([z.string(), z.number(), z.boolean()])
      .nullish()
      .transform((v, k) => {
        const s = boDau(String(v ?? '').trim());
        if (!s) return null;
        if (['co', 'x', '1', 'true'].includes(s)) return true;
        if (['khong', '0', 'false'].includes(s)) return false;
        k.addIssue({ code: 'custom', message: 'chỉ ghi Có hoặc Không' });
        return z.NEVER;
      });
    /** Ô thuộc tính ghi kiểu "Màu: Đỏ; Cỡ: XL". */
    const oThuocTinh = z
      .union([z.string(), z.number()])
      .nullish()
      .transform((v) =>
        String(v ?? '')
          .split(';')
          .filter((d) => d.trim())
          .map((d) => {
            const [ten = '', ...gt] = d.split(':');
            return { ten, gia_tri: gt.join(':') };
          }),
      )
      .pipe(zThuocTinh);
    const chuO = (max: number) =>
      z
        .union([z.string(), z.number()])
        .nullish()
        .transform((v) => String(v ?? '').trim())
        .pipe(z.string().max(max, 'quá dài'));
    const zO = z.object({
      ma: chuO(40),
      ten: chuO(300).pipe(z.string().min(1, 'đang trống')),
      nhom: chuO(100),
      don_vi: chuO(40),
      gia_ban: so(1e11),
      gia_von: so(1e11, null),
      ton: so(1e6, 3),
      ma_vach: chuO(60).pipe(z.string().regex(/^[\x21-\x7e]*$/, 'chỉ gồm chữ không dấu và số')),
      thuong_hieu: chuO(300),
      vi_tri: chuO(300),
      loai: chuO(40),
      ton_min: so(1e6, 3),
      ton_max: so(1e6, 3),
      trong_luong: so(1e8, 3),
      thuoc_tinh: oThuocTinh,
      ban_truc_tiep: coKhong,
      tich_diem: coKhong,
      chi_nhanh: chuO(3000),
      mau_ghi_chu: chuO(500),
      mo_ta: chuO(3000),
    });
    const TEN: Record<string, string> = {
      ma: 'Mã hàng',
      ten: 'Tên hàng',
      nhom: 'Nhóm hàng',
      don_vi: 'Đơn vị',
      gia_ban: 'Giá bán',
      gia_von: 'Giá vốn',
      ton: 'Tồn kho',
      ma_vach: 'Mã vạch',
      thuong_hieu: 'Thương hiệu',
      vi_tri: 'Vị trí',
      loai: 'Loại hàng',
      ton_min: 'Định mức tồn ít nhất',
      ton_max: 'Định mức tồn nhiều nhất',
      trong_luong: 'Trọng lượng',
      thuoc_tinh: 'Thuộc tính',
      ban_truc_tiep: 'Bán trực tiếp',
      tich_diem: 'Tích điểm',
      chi_nhanh: 'Chi nhánh kinh doanh',
      mau_ghi_chu: 'Mẫu ghi chú',
      mo_ta: 'Mô tả',
    };
    const LOAI = new Map<string, 'hang' | 'dich_vu'>([
      ['', 'hang'],
      ['hang', 'hang'],
      ['hang hoa', 'hang'],
      ['dich vu', 'dich_vu'],
    ]);
    return c.json(
      // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: một giao dịch gồm các bước kiểm rồi ghi nối tiếp; các nhánh là luật nghiệp vụ, tách ra sẽ phải chuyền cả chục biến
      await motLan(x, async (t) => {
        // Dữ liệu cũ có thể có hai mã chỉ khác chữ hoa, chữ thường: ưu tiên mã giống hệt.
        const hangCo = await t.q<{ id: string; ma: string }>('select id, ma from hang_hoa');
        const daCo = new Map([...hangCo.map((h) => [h.ma.toLowerCase(), h.id] as const), ...hangCo.map((h) => [`=${h.ma}`, h.id] as const)]);
        const vach = new Map(
          (
            await t.q<{ v: string; ma: string; la_goc: boolean }>(
              'select lower(d.ma_vach) as v, lower(h.ma) as ma, d.la_goc from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id where d.ma_vach is not null',
            )
          ).map((d) => [d.v, d]),
        );
        const trongFile = new Map<string, number>();
        const loi: { dong: number; loi: string }[] = [];
        const tot: (z.infer<typeof zO> & { cu?: string; cn?: string[] | null })[] = [];
        const chiNhanh = new Map((await t.q<{ id: string; ten: string }>('select id, lower(ten) as ten from chi_nhanh')).map((n) => [n.ten, n.id]));
        /** Trống: không nói gì. "Tất cả": mọi chi nhánh (null). Còn lại là tên các chi nhánh, cách nhau bằng dấu chấm phẩy. */
        const docChiNhanh = (o: string, i: number) => {
          if (!o) return undefined;
          if (boDau(o) === 'tat ca') return null;
          const ten = o.split(';').map((n) => n.trim()).filter(Boolean); // biome-ignore format: gọn
          const la = ten.find((n) => !chiNhanh.has(n.toLowerCase()));
          if (la || !ten.length) loi.push({ dong: i, loi: `Ô Chi nhánh kinh doanh: không có chi nhánh ${la ?? 'nào'}` });
          return ten.map((n) => chiNhanh.get(n.toLowerCase())!);
        };
        for (const [i, d] of b.dong.entries()) {
          const maO = String(d.ma ?? '').trim();
          const cu = maO ? (daCo.get(`=${maO}`) ?? daCo.get(maO.toLowerCase())) : undefined;
          const r = zO.safeParse(cu ? { ...d, ton: null, gia_von: null } : d);
          if (!r.success) {
            loi.push({ dong: i, loi: r.error.issues.map((e) => `Ô ${TEN[String(e.path[0])] ?? '?'} ${e.message}`).join('; ') });
            continue;
          }
          const h = r.data;
          // Màn hình bỏ các dòng trống trước khi gửi nên gửi kèm số dòng thật trong file.
          const soDong = Number(d.dong_file) || i + 1;
          for (const [k, ten] of [
            [h.ma && `m:${cu ?? h.ma.toLowerCase()}`, 'Mã hàng'],
            [h.ma_vach && `v:${h.ma_vach.toLowerCase()}`, 'Mã vạch'],
          ] as const) {
            if (!k) continue;
            if (trongFile.has(k)) loi.push({ dong: i, loi: `${ten} trùng với dòng ${trongFile.get(k)} trong file` });
            else trongFile.set(k, soDong);
          }
          const v = h.ma_vach ? vach.get(h.ma_vach.toLowerCase()) : undefined;
          if (v && !(v.la_goc && v.ma === h.ma.toLowerCase())) loi.push({ dong: i, loi: `Mã vạch đã dùng cho hàng ${v.ma.toUpperCase()}` });
          // Loại hàng chỉ đọc khi thêm mới; hàng đã có thì giữ loại đang dùng, như tồn kho và giá vốn.
          if (!cu && !LOAI.has(boDau(h.loai)))
            loi.push({ dong: i, loi: `Ô Loại hàng chỉ nhận Hàng hóa hoặc Dịch vụ. ${h.loai} phải thêm trên màn hình vì cần khai thành phần` });
          if (!cu && LOAI.get(boDau(h.loai)) === 'dich_vu' && h.ton) loi.push({ dong: i, loi: 'Dịch vụ không có tồn kho, hãy để trống ô Tồn kho' });
          tot.push({ ...h, cu, cn: docChiNhanh(h.chi_nhanh, i) });
        }
        if (tot.some((h) => !h.cu && h.ton)) canKhaiTon(x);
        const kq = { loi, moi: tot.filter((h) => !h.cu).length, sua: tot.filter((h) => h.cu).length, da_ghi: false };
        if (loi.length || b.thu) return kq;
        const nhom = new Map((await t.q<{ id: string; ten: string }>('select id, lower(ten) as ten from nhom_hang')).map((n) => [n.ten, n.id]));
        for (const h of tot) {
          let nid = nhom.get(h.nhom.toLowerCase());
          if (h.nhom && !nid) {
            nid = (await t.q<{ id: string }>('insert into nhom_hang (ten) values ($1) returning id', [h.nhom]))[0]!.id;
            nhom.set(h.nhom.toLowerCase(), nid);
          }
          if (h.cu) {
            await t.q(
              // Ô trống trong file là giữ nguyên chữ, số đang có.
              `update hang_hoa set ten = $2, ten_tim = $3, nhom_id = coalesce($4, nhom_id), thuong_hieu = coalesce(nullif($5, ''), thuong_hieu), vi_tri = coalesce(nullif($6, ''), vi_tri),
                 ton_min = coalesce($7, ton_min), ton_max = coalesce($8, ton_max), trong_luong = coalesce($9, trong_luong), thuoc_tinh = coalesce($10::jsonb, thuoc_tinh), ban_truc_tiep = coalesce($11, ban_truc_tiep),
                 tich_diem = coalesce($12, tich_diem), chi_nhanh_ids = case when $13 then $14::uuid[] else chi_nhanh_ids end, mau_ghi_chu = coalesce(nullif($15, ''), mau_ghi_chu), mo_ta = coalesce(nullif($16, ''), mo_ta), sua_luc = now() where id = $1`,
              [
                h.cu,
                h.ten,
                boDau(`${h.ten} ${h.ma}`),
                nid ?? null,
                h.thuong_hieu,
                h.vi_tri,
                h.ton_min,
                h.ton_max,
                h.trong_luong,
                h.thuoc_tinh.length ? JSON.stringify(h.thuoc_tinh) : null,
                h.ban_truc_tiep,
                h.tich_diem,
                h.cn !== undefined,
                h.cn ?? null,
                h.mau_ghi_chu,
                h.mo_ta,
              ],
            );
            await t.q(
              `update don_vi_tinh set gia_ban = coalesce($2, gia_ban), ma_vach = coalesce(nullif($3, ''), ma_vach) where hang_hoa_id = $1 and la_goc`,
              [h.cu, h.gia_ban, h.ma_vach],
            );
          } else
            await taoHang(
              t,
              x,
              zHang.parse({
                ma: h.ma,
                ten: h.ten,
                loai: LOAI.get(boDau(h.loai)),
                nhom_id: nid,
                thuong_hieu: h.thuong_hieu,
                vi_tri: h.vi_tri,
                don_vi: h.don_vi || 'cái',
                gia_ban: h.gia_ban ?? 0,
                ma_vach: h.ma_vach,
                ton_dau: h.ton ?? 0,
                gia_von_dau: veDong(h.gia_von ?? 0),
                ton_min: h.ton_min ?? 0,
                ton_max: h.ton_max ?? 0,
                trong_luong: h.trong_luong ?? 0,
                thuoc_tinh: h.thuoc_tinh,
                ban_truc_tiep: h.ban_truc_tiep ?? true,
                tich_diem: h.tich_diem ?? true,
                chi_nhanh_ids: h.cn,
                mau_ghi_chu: h.mau_ghi_chu,
                mo_ta: h.mo_ta,
              }),
            );
        }
        await nhatKy(t, x, 'hang_hoa', `Nhập file hàng hóa: thêm ${kq.moi}, sửa ${kq.sua}`);
        return { ...kq, da_ghi: true };
      }),
    );
  });

  app.put('/api/hang-hoa/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const id = zId.parse(c.req.param('id'));
    const gui = await body(c, zHang.extend({ vua_doi: zVuaDoi }));
    await motLan(x, async (t) => {
      // Khóa trước rồi mới đọc, để giá đọc được là giá người sửa trước vừa ghi xong.
      await t.q('select 1 from hang_hoa where id = $1 for update', [id]);
      const [cu] = await t.q('select h.*, d.gia_ban from hang_hoa h join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc where h.id = $1', [id]);
      if (!cu) throw new Loi(404, 'Không thấy hàng này');
      const b = ghepVuaDoi(gui, await hangDangGhi(t, id));
      if (cu.loai !== b.loai) await soatDangDung(t, id);
      if (
        cu.theo_doi !== b.theo_doi &&
        (cu.theo_doi !== 'khong' || b.theo_doi === 'serial') &&
        (await t.q('select 1 from ton_kho where hang_hoa_id = $1 and so_luong <> 0', [id])).length
      )
        throw vuong('Hàng đang còn tồn nên chưa đổi cách theo dõi được. Hãy đưa tồn về 0 trước');
      if (b.theo_doi === 'serial' && (await t.q('select 1 from thanh_phan where thanh_phan_id = $1 limit 1', [id])).length)
        throw vuong('Hàng đang là thành phần của combo hoặc hàng sản xuất nên không chuyển sang serial được');
      const ma = b.ma || (cu.ma as string);
      if (ma !== cu.ma) await soatMa(t, ma, id);
      const cot = await cotHang(t, b, ma);
      await t.q(
        `update hang_hoa set ${Object.keys(cot)
          .map((k, i) => `${k} = $${i + 2}`)
          .join(', ')}, sua_luc = now() where id = $1`,
        [id, ...Object.values(cot)],
      );
      await ghiDonVi(t, x, id, b);
      await ghiThanhPhan(t, id, b);
      await nhatKy(t, x, 'hang_hoa', `Sửa hàng ${ma} ${b.ten}${daDoi(cu, b, cot.chi_nhanh_ids)}`);
    });
    return c.json({ id });
  });

  app.post('/api/hang-hoa/:id/trang-thai', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, z.object({ hoat_dong: z.boolean() }));
    return c.json(
      await motLan(x, async (t) => {
        const [h] = await t.q('update hang_hoa set hoat_dong = $2 where id = $1 returning ma, ten', [zId.parse(c.req.param('id')), b.hoat_dong]);
        if (!h) throw new Loi(404, 'Không thấy hàng này');
        await nhatKy(t, x, 'hang_hoa', `${b.hoat_dong ? 'Bán lại' : 'Ngừng bán'} hàng ${h.ma} ${h.ten}`);
        return { ok: true };
      }),
    );
  });

  // Làm một việc cho nhiều hàng đang chọn. Xóa thì món nào vướng thì bỏ qua và nói rõ vì sao; việc khác thì đổi hết trong một lần.
  app.post('/api/hang-hoa/nhieu', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, zNhieu);
    const ids = [...new Set(b.hang)].sort();
    return c.json(
      await motLan(x, async (t) => {
        const { cau, xong, bo_qua } = b.viec === 'xoa' ? await xoaNhieu(t, ids) : await doiNhieu(t, b.viec, ids, b.nhom_id ?? null);
        if (!xong.length && !bo_qua.length) throw new Loi(404, 'Các hàng đã chọn không còn trong danh mục');
        const ma = xong.map((h) => h.ma).sort();
        if (ma.length) await nhatKy(t, x, 'hang_hoa', `${cau} ${ma.length} hàng: ${ma.join(', ')}`);
        return { so_hang: ma.length, bo_qua };
      }),
    );
  });

  app.delete('/api/hang-hoa/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const id = zId.parse(c.req.param('id'));
    await motLan(x, async (t) => {
      const h = await xoaHang(t, id);
      await nhatKy(t, x, 'hang_hoa', `Xóa hàng ${h.ma} ${h.ten}`);
    });
    return c.json({ ok: true });
  });
}
