import type { Hono } from 'hono';
import { z } from 'zod';
import { boDau, docThapPhan, THUE, veDong } from '../../shared/tinh.ts';
import { le3, zTien } from '../chung-tu.ts';
import type { Tx } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, co, docThietLap, motLan, type NguCanh, nhatKy } from '../ngu-canh.ts';
import { ghiKho, khoaTon, layMa } from '../so-cai.ts';
import { body, Loc, sapXep, trang, tuTim, zId } from './chung.ts';

const chu = z.string().trim().max(300).default('');
/** Loại ảnh xét theo mấy byte đầu của nội dung, không tin tên hay loại do trình duyệt khai. */
export function laAnh(s: string): boolean {
  if (!s) return true;
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(s);
  if (!m) return false;
  const b = Buffer.from(m[2] ?? '', 'base64');
  const loai =
    b.subarray(0, 3).toString('hex') === 'ffd8ff'
      ? 'jpeg'
      : b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        ? 'png'
        : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'
          ? 'webp'
          : '';
  return loai === m[1];
}
const maVach = z
  .string()
  .trim()
  .max(60)
  .regex(/^[\x21-\x7e]*$/, 'Mã vạch chỉ gồm chữ không dấu và số')
  .nullish()
  .transform((x) => x || null);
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
  anh: z.string().max(200_000, 'Ảnh quá lớn').refine(laAnh, 'Ảnh không hợp lệ. Hãy chọn ảnh JPG, PNG hoặc WEBP').default(''),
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

async function ghiDonVi(t: Tx, hang: string, b: Hang) {
  const [goc] = await t.q('select id from don_vi_tinh where hang_hoa_id = $1 and la_goc', [hang]);
  if (goc) await t.q('update don_vi_tinh set ten = $2, gia_ban = $3, ma_vach = $4 where id = $1', [goc.id, b.don_vi, b.gia_ban, b.ma_vach]);
  else
    await t.q('insert into don_vi_tinh (hang_hoa_id, ten, gia_ban, ma_vach, la_goc) values ($1,$2,$3,$4,true)', [
      hang,
      b.don_vi,
      b.gia_ban,
      b.ma_vach,
    ]);
  const cu = new Map(
    (
      await t.q<{ id: string; ten: string; quy_doi: string }>('select * from don_vi_tinh where hang_hoa_id = $1 and not la_goc and hoat_dong', [hang])
    ).map((d) => [d.id, d]),
  );
  const giu = new Set(b.don_vi_phu.map((d) => d.id).filter(Boolean));
  // Đơn vị bị bỏ vẫn còn trong phiếu cũ, nên chỉ ngừng dùng và nhả mã vạch.
  for (const id of cu.keys()) if (!giu.has(id)) await t.q('update don_vi_tinh set hoat_dong = false, ma_vach = null where id = $1', [id]);
  for (const d of b.don_vi_phu) {
    if (!d.id) {
      await t.q('insert into don_vi_tinh (hang_hoa_id, ten, quy_doi, gia_ban, ma_vach) values ($1,$2,$3,$4,$5)', [
        hang,
        d.ten,
        d.quy_doi,
        d.gia_ban,
        d.ma_vach,
      ]);
      continue;
    }
    const x = cu.get(d.id);
    if (!x) throw new Loi(400, 'Đơn vị phụ không thuộc hàng này');
    if (Number(x.quy_doi) !== d.quy_doi && (await t.q('select 1 from chung_tu_dong where don_vi_id = $1 limit 1', [d.id])).length) {
      throw vuong(`Đơn vị ${x.ten} đã có giao dịch, không đổi số quy đổi được. Hãy bỏ đơn vị này rồi thêm đơn vị mới`);
    }
    await t.q('update don_vi_tinh set ten = $2, quy_doi = $3, gia_ban = $4, ma_vach = $5 where id = $1', [
      d.id,
      d.ten,
      d.quy_doi,
      d.gia_ban,
      d.ma_vach,
    ]);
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
  const [g] = await t.q<{ ten: string }>(
    `select string_agg(ten, ', ' order by ten) as ten from (select h.ten from thanh_phan p join hang_hoa h on h.id = p.hang_hoa_id where p.thanh_phan_id = $1 order by h.ten limit 3) x`,
    [id],
  );
  if (g?.ten) throw vuong(`Món này đang nằm trong ${g.ten} nên không đổi loại được. Hãy bỏ món này ra khỏi đó trước`);
  if ((await t.q('select 1 from chung_tu_tp where hang_hoa_id = $1 limit 1', [id])).length)
    throw vuong('Món này đã bán trong combo hoặc đã dùng để sản xuất nên không đổi loại được. Hãy thêm một hàng mới');
}
const themCot = (b: Hang) => [b.theo_doi, b.san_xuat, b.bao_hanh, b.bao_tri, b.anh, b.cung_loai ?? null, b.thue];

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
  const [h] = await t.q<{ id: string }>(
    'insert into hang_hoa (ma, ten, ten_tim, loai, nhom_id, thuong_hieu, vi_tri, mo_ta, ton_min, ton_max, theo_doi, san_xuat, bao_hanh, bao_tri, anh, cung_loai, thue) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id',
    [ma, b.ten, boDau(`${b.ten} ${ma}`), b.loai, b.nhom_id ?? null, b.thuong_hieu, b.vi_tri, b.mo_ta, b.ton_min, b.ton_max, ...themCot(b)],
  );
  // Hàng gốc của mẫu cũng mang mã mẫu, để mở hàng nào cũng thấy đủ các màu, cỡ còn lại.
  if (b.cung_loai) await t.q('update hang_hoa set cung_loai = id where id = $1 and cung_loai is null', [b.cung_loai]);
  await ghiDonVi(t, h!.id, b);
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

// Combo không có tồn riêng: bán được bao nhiêu tùy thành phần ít nhất; giá vốn là tổng các thành phần.
const TON = `case when h.loai = 'combo' then coalesce((select greatest(min(floor(coalesce(q.so_luong, 0) / p.so_luong)), 0) from thanh_phan p join hang_hoa m on m.id = p.thanh_phan_id and m.loai = 'hang' left join ton_kho q on q.hang_hoa_id = p.thanh_phan_id and q.chi_nhanh_id = $1 where p.hang_hoa_id = h.id), 0) else coalesce(k.so_luong, 0) end`;
const VON = `case when h.loai = 'combo' then coalesce((select sum(p.so_luong * coalesce(q.gia_von, 0)) from thanh_phan p left join ton_kho q on q.hang_hoa_id = p.thanh_phan_id and q.chi_nhanh_id = $1 where p.hang_hoa_id = h.id), 0) else coalesce(k.gia_von, 0) end`;
const GOC = '(select v.ten from don_vi_tinh v where v.hang_hoa_id = h.id and v.la_goc)';
const ANH_BAN = '(extract(epoch from h.sua_luc) * 1000)::bigint as anh_ban';
const COT = `h.id, h.ma, h.ten, h.loai, h.nhom_id, n.ten as nhom, h.thuong_hieu, h.vi_tri, h.mo_ta, h.ton_min, h.ton_max, h.hoat_dong, h.tao_luc, h.theo_doi, h.san_xuat, h.bao_hanh, h.bao_tri, h.anh <> '' as co_anh, ${ANH_BAN}, h.cung_loai, h.thue,
  d.id as don_vi_id, d.ten as don_vi, d.gia_ban, d.ma_vach, ${TON} as ton, ${VON} as gia_von, coalesce(k.gia_tri, 0) as gia_tri`;
const TU = `from hang_hoa h join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc left join nhom_hang n on n.id = h.nhom_id
  left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1`;
const anVon = <T extends { gia_von?: string; gia_tri?: string }>(c: NguCanh, r: T) => {
  if (co(c, 'gia_von.xem')) return r;
  const { gia_von: _v, gia_tri: _t, ...con } = r;
  return con;
};

/** Quét serial hoặc số lô thì ra đúng hàng đang còn ở chi nhánh. */
const NAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;
const COLO = `(h.theo_doi <> 'khong' and d.la_goc and exists (select 1 from lo_hang o join ton_lo w on w.lo_id = o.id and w.so_luong > 0 and w.chi_nhanh_id = ? where o.hang_hoa_id = h.id and lower(o.so_lo) = lower(?)))`;

/** Mã số lạ thì báo không thấy, không trả danh sách rỗng làm người xem tưởng hàng chưa có giao dịch. */
const coHang = async (x: NguCanh, ma: string | undefined) => {
  const id = zId.parse(ma);
  if (!(await x.db.q('select 1 from hang_hoa where id = $1', [id])).length) throw new Loi(404, 'Không thấy hàng này');
  return id;
};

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
    if (c.req.query('nhom')) l.them('h.nhom_id = ?', zId.parse(c.req.query('nhom')));
    if (c.req.query('kho')) l.them(`h.loai = 'hang'`);
    if (c.req.query('san_xuat')) l.them('h.san_xuat');
    const r = await x.db.q(
      `select d.id as don_vi_id, h.id as hang_hoa_id, h.nhom_id, h.ma, h.ten, h.loai, h.theo_doi, h.san_xuat, h.bao_hanh, h.thue, h.anh <> '' as co_anh, ${ANH_BAN}, d.ten as don_vi, d.quy_doi, d.la_goc, coalesce(g.gia, d.gia_ban) as gia_ban, d.ma_vach, ${GOC} as don_vi_goc,
              ${TON} as ton, ${VON} as gia_von,
              (select json_build_object('id', o.id, 'so_lo', o.so_lo, 'han_dung', o.han_dung) from lo_hang o join ton_lo w on w.lo_id = o.id and w.so_luong > 0 and w.chi_nhanh_id = $1 where h.theo_doi <> 'khong' and o.hang_hoa_id = h.id and lower(o.so_lo) = $2 order by o.han_dung limit 1) as lo,
              (lower(d.ma_vach) = $2 or lower(h.ma) = $2) is true as trung_ma, count(*) over ()::int as tong_so
         from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1
         left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = $3::uuid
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
        `select d.id as don_vi_id, d.hang_hoa_id, h.nhom_id, h.loai, h.theo_doi, d.ten as don_vi, d.quy_doi, ${GOC} as don_vi_goc, coalesce(g.gia, d.gia_ban) as gia_ban, ${TON} as ton
         from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = $3::uuid
         left join ton_kho k on k.hang_hoa_id = d.hang_hoa_id and k.chi_nhanh_id = $1
        where d.hang_hoa_id = any($2::uuid[]) and d.hoat_dong order by d.quy_doi`,
        [x.cn, b.hang, b.bang_gia_id ?? null],
      ),
    );
  });

  app.get('/api/hang-hoa', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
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
    if (c.req.query('thuong_hieu')) l.them('h.thuong_hieu = ?', c.req.query('thuong_hieu'));
    if (c.req.query('vi_tri')) l.them('h.vi_tri = ?', c.req.query('vi_tri'));
    if (c.req.query('nhom')) l.them('h.nhom_id = ?', zId.parse(c.req.query('nhom')));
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
    const sx = sapXep(c, { ma: 'h.ma', ten: 'h.ten_tim', gia_ban: 'd.gia_ban', ton: TON, tao_luc: 'h.tao_luc' }, 'h.tao_luc desc, h.id');
    const dong = await x.db.q(`select ${COT} ${TU} ${l.sql} ${sx} ${trang(c)}`, l.ts);
    const [s] = await x.db.q<{ tong_so: number; ton: string; gia_tri: string }>(
      `select count(*)::int as tong_so, coalesce(sum(k.so_luong),0) as ton, coalesce(sum(k.gia_tri),0) as gia_tri ${TU} ${l.sql}`,
      l.ts,
    );
    return c.json({ dong: dong.map((h) => anVon(x, h)), tong_so: s!.tong_so, tong: anVon(x, { ton: s!.ton, gia_tri: s!.gia_tri }) });
  });

  app.get('/api/hang-hoa/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const id = zId.parse(c.req.param('id'));
    const [h] = await x.db.q(`select ${COT} ${TU} where h.id = $2`, [x.cn, id]);
    if (!h) throw new Loi(404, 'Không thấy hàng này');
    const phu = await x.db.q(
      'select id, ten, quy_doi, gia_ban, ma_vach from don_vi_tinh where hang_hoa_id = $1 and not la_goc and hoat_dong order by quy_doi',
      [id],
    );
    const cn = await x.db.q(
      `select c.ten, coalesce(k.so_luong, 0) as ton, coalesce(k.gia_von, 0) as gia_von from chi_nhanh c
        left join ton_kho k on k.chi_nhanh_id = c.id and k.hang_hoa_id = $1 where c.hoat_dong order by c.tao_luc, c.ten`,
      [id],
    );
    const tp = await x.db.q(
      `select p.thanh_phan_id as hang_hoa_id, p.so_luong, g.ma, g.ten, u.ten as don_vi, coalesce(k.so_luong, 0) as ton, coalesce(k.gia_von, 0) as gia_von from thanh_phan p join hang_hoa g on g.id = p.thanh_phan_id join don_vi_tinh u on u.hang_hoa_id = g.id and u.la_goc left join ton_kho k on k.hang_hoa_id = g.id and k.chi_nhanh_id = $1 where p.hang_hoa_id = $2 order by g.ten_tim`,
      [x.cn, id],
    );
    const cl = h.cung_loai
      ? await x.db.q('select id, ma, ten from hang_hoa where cung_loai = $1 and id <> $2 order by ten_tim limit 200', [h.cung_loai, id])
      : [];
    const [a] = await x.db.q<{ anh: string }>('select anh from hang_hoa where id = $1', [id]);
    return c.json({
      ...anVon(x, h),
      anh: a!.anh,
      thanh_phan: tp.map((k) => anVon(x, k)),
      hang_cung_loai: cl,
      don_vi_phu: phu,
      theo_chi_nhanh: cn.map((k) => anVon(x, k)),
    });
  });

  // Ảnh tải riêng để danh sách hàng luôn nhẹ, kể cả bản lưu trên máy lúc mất mạng.
  app.get('/api/hang-hoa/:id/anh', async (c) => {
    const [a] = await c.get('ctx').db.q<{ anh: string }>('select anh from hang_hoa where id = $1', [zId.parse(c.req.param('id'))]);
    const m = /^data:(image\/\w+);base64,(.+)$/.exec(a?.anh ?? '');
    if (!m) throw new Loi(404, 'Hàng này chưa có ảnh');
    return c.body(Uint8Array.from(Buffer.from(m[2]!, 'base64')), 200, {
      'content-type': m[1]!,
      'cache-control': 'private, max-age=60',
      'x-content-type-options': 'nosniff',
    });
  });

  app.get('/api/hang-hoa/:id/the-kho', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const ts = [x.cn, await coHang(x, c.req.param('id'))];
    const dong = await x.db.q<{ loai: string; gia_gd: number; gia_von: string }>(
      `select k.stt, k.loai, k.chung_tu_id, k.ma_chung_tu, k.so_luong, k.gia_gd, k.gia_von, k.ton_cuoi, k.thoi_gian, d.ten as doi_tac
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
        `select l.id, l.so_lo, l.han_dung::text, coalesce(k.so_luong, 0) as ton, l.han_dung < (now() at time zone 'Asia/Ho_Chi_Minh')::date as het_han
        from lo_hang l left join ton_lo k on k.lo_id = l.id and k.chi_nhanh_id = $1 where l.hang_hoa_id = $2 and ($3 or k.so_luong > 0) order by l.han_dung nulls last, l.tao_luc, l.id limit 2000`,
        [x.cn, await coHang(x, c.req.param('id')), !!c.req.query('tat_ca')],
      ),
    );
  });
  app.get('/api/lo/:id/lich-su', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const dong = await x.db.q(
      `select k.stt, k.so_luong, k.thoi_gian, n.ten as chi_nhanh, u.id as chung_tu_id, u.ma, u.loai, d.ten as doi_tac from the_lo k join chi_nhanh n on n.id = k.chi_nhanh_id left join chung_tu u on u.id = k.chung_tu_id left join doi_tac d on d.id = u.doi_tac_id
        where k.lo_id = $1 and k.chi_nhanh_id = any($2::uuid[]) order by k.stt desc limit 500`,
      [zId.parse(c.req.param('id')), x.nd.chiNhanh.map((n) => n.id)],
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

  // Nhập từ file: máy khách đọc file rồi gửi từng dòng. Có dòng lỗi thì không ghi gì. Mã đã có: chỉ sửa tên, nhóm, giá, mã vạch; bỏ qua cột tồn và giá vốn.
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
    };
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
        const tot: (z.infer<typeof zO> & { cu?: string })[] = [];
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
          tot.push({ ...h, cu });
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
              `update hang_hoa set ten = $2, ten_tim = $3, nhom_id = coalesce($4, nhom_id), thuong_hieu = coalesce(nullif($5, ''), thuong_hieu), vi_tri = coalesce(nullif($6, ''), vi_tri), sua_luc = now() where id = $1`,
              [h.cu, h.ten, boDau(`${h.ten} ${h.ma}`), nid ?? null, h.thuong_hieu, h.vi_tri],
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
                nhom_id: nid,
                thuong_hieu: h.thuong_hieu,
                vi_tri: h.vi_tri,
                don_vi: h.don_vi || 'cái',
                gia_ban: h.gia_ban ?? 0,
                ma_vach: h.ma_vach,
                ton_dau: h.ton ?? 0,
                gia_von_dau: veDong(h.gia_von ?? 0),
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
    const b = await body(c, zHang);
    await motLan(x, async (t) => {
      const [cu] = await t.q(
        'select h.*, d.gia_ban from hang_hoa h join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc where h.id = $1 for update of h',
        [id],
      );
      if (!cu) throw new Loi(404, 'Không thấy hàng này');
      if (
        cu.loai !== b.loai &&
        (await t.q('select 1 from the_kho where hang_hoa_id = $1 union all select 1 from chung_tu_dong where hang_hoa_id = $1 limit 1', [id])).length
      )
        throw vuong('Hàng đã có giao dịch, không đổi loại được');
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
      await t.q(
        'update hang_hoa set ma=$2, ten=$3, ten_tim=$4, loai=$5, nhom_id=$6, thuong_hieu=$7, vi_tri=$8, mo_ta=$9, ton_min=$10, ton_max=$11, theo_doi=$12, san_xuat=$13, bao_hanh=$14, bao_tri=$15, anh=$16, cung_loai=$17, thue=$18, sua_luc=now() where id=$1',
        [id, ma, b.ten, boDau(`${b.ten} ${ma}`), b.loai, b.nhom_id ?? null, b.thuong_hieu, b.vi_tri, b.mo_ta, b.ton_min, b.ton_max, ...themCot(b)],
      );
      await ghiDonVi(t, id, b);
      await ghiThanhPhan(t, id, b);
      await nhatKy(t, x, 'hang_hoa', `Sửa hàng ${ma} ${b.ten}${cu.gia_ban !== b.gia_ban ? `, giá bán ${cu.gia_ban} thành ${b.gia_ban}` : ''}`);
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

  app.delete('/api/hang-hoa/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const id = zId.parse(c.req.param('id'));
    await motLan(x, async (t) => {
      if (
        (await t.q('select 1 from the_kho where hang_hoa_id = $1 union all select 1 from chung_tu_dong where hang_hoa_id = $1 limit 1', [id])).length
      ) {
        throw vuong('Hàng đã có giao dịch nên không xóa được. Hãy chọn Ngừng bán');
      }
      await t.q('delete from ton_kho where hang_hoa_id = $1', [id]);
      const [h] = await t.q('delete from hang_hoa where id = $1 returning ma, ten', [id]);
      if (!h) throw new Loi(404, 'Không thấy hàng này');
      await nhatKy(t, x, 'hang_hoa', `Xóa hàng ${h.ma} ${h.ten}`);
    });
    return c.json({ ok: true });
  });

  app.get('/api/nhom-hang', async (c) =>
    c.json(
      await c
        .get('ctx')
        .db.q(
          'select n.id, n.ten, count(h.id)::int as so_hang from nhom_hang n left join hang_hoa h on h.nhom_id = n.id group by n.id order by n.ten',
        ),
    ),
  );
  app.post('/api/nhom-hang', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100) }));
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('insert into nhom_hang (ten) values ($1) returning id, ten', [b.ten]);
        await nhatKy(t, x, 'hang_hoa', `Thêm nhóm hàng ${b.ten}`);
        return r;
      }),
    );
  });

  const zNhom = z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100) });
  app.put('/api/nhom-hang/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, zNhom);
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('update nhom_hang set ten = $2 where id = $1 returning id', [zId.parse(c.req.param('id')), b.ten]);
        if (!r) throw new Loi(404, 'Không thấy nhóm này');
        await nhatKy(t, x, 'hang_hoa', `Đổi tên nhóm hàng thành ${b.ten}`);
        return r;
      }),
    );
  });
  app.delete('/api/nhom-hang/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const id = zId.parse(c.req.param('id'));
    return c.json(
      await motLan(x, async (t) => {
        if ((await t.q('select 1 from hang_hoa where nhom_id = $1 limit 1', [id])).length)
          throw vuong('Nhóm còn hàng nên chưa xóa được. Hãy chuyển hàng sang nhóm khác');
        const [r] = await t.q('delete from nhom_hang where id = $1 returning ten', [id]);
        if (!r) throw new Loi(404, 'Không thấy nhóm này');
        await nhatKy(t, x, 'hang_hoa', `Xóa nhóm hàng ${r.ten}`);
        return { ok: true };
      }),
    );
  });
  // Thương hiệu và vị trí là chữ ghi trên từng hàng: đổi tên là đổi cho mọi hàng đang dùng, tên mới trống là bỏ.
  app.get('/api/nhan-hang', async (c) => {
    const q = (cot: string) =>
      c.get('ctx').db.q(`select ${cot} as ten, count(*)::int as so_hang from hang_hoa where ${cot} <> '' group by 1 order by 1`);
    return c.json({ thuong_hieu: await q('thuong_hieu'), vi_tri: await q('vi_tri') });
  });
  app.put('/api/nhan-hang', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, z.object({ loai: z.enum(['thuong_hieu', 'vi_tri']), cu: z.string().min(1), moi: z.string().trim().max(300) }));
    return c.json(
      await motLan(x, async (t) => {
        const r = await t.q(`update hang_hoa set ${b.loai} = $2 where ${b.loai} = $1 returning id`, [b.cu, b.moi]);
        await nhatKy(
          t,
          x,
          'hang_hoa',
          `Đổi ${b.loai === 'vi_tri' ? 'vị trí' : 'thương hiệu'} ${b.cu} thành ${b.moi || '(bỏ trống)'} cho ${r.length} hàng`,
        );
        return { so_hang: r.length };
      }),
    );
  });

  app.get('/api/bang-gia', async (c) => c.json(await c.get('ctx').db.q('select * from bang_gia where hoat_dong order by ten')));
  app.post('/api/bang-gia', async (c) => {
    const x = c.get('ctx');
    can(x, 'gia.sua');
    const b = await body(c, z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên bảng giá').max(100) }));
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('insert into bang_gia (ten) values ($1) returning id, ten', [b.ten]);
        await nhatKy(t, x, 'bang_gia', `Thêm bảng giá ${b.ten}`);
        return r;
      }),
    );
  });
  app.put('/api/bang-gia/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'gia.sua');
    const b = await body(c, z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên bảng giá').max(100), hoat_dong: z.boolean().default(true) }));
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('update bang_gia set ten = $2, hoat_dong = $3 where id = $1 returning id', [
          zId.parse(c.req.param('id')),
          b.ten,
          b.hoat_dong,
        ]);
        if (!r) throw new Loi(404, 'Không thấy bảng giá');
        await nhatKy(t, x, 'bang_gia', `${b.hoat_dong ? 'Sửa' : 'Ngừng dùng'} bảng giá ${b.ten}`);
        return r;
      }),
    );
  });
  app.get('/api/bang-gia/:id/gia', async (c) => {
    const x = c.get('ctx');
    can(x, 'gia.sua');
    const l = new Loc();
    const bang = zId.parse(c.req.param('id'));
    if (!(await x.db.q('select 1 from bang_gia where id = $1', [bang])).length) throw new Loi(404, 'Không thấy bảng giá này');
    l.ts.push(x.cn, bang);
    l.them('h.hoat_dong and d.hoat_dong');
    const q = boDau(c.req.query('q') ?? '');
    if (q) l.them('h.ten_tim like all (?::text[])', tuTim(q));
    const tu = `from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = $2
                left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 ${l.sql}`;
    const dong = await x.db.q(
      `select d.id as don_vi_id, h.ma, h.ten, d.ten as don_vi, d.gia_ban as gia_chung, g.gia, coalesce(k.so_luong,0) as ton, round(coalesce(k.gia_von,0) * d.quy_doi, 4) as gia_von ${tu} order by h.ten_tim, h.id, d.quy_doi ${trang(c)}`,
      l.ts,
    );
    const [s] = await x.db.q(`select count(*)::int as n ${tu.replace('$1', '$1::uuid')}`, l.ts);
    return c.json({ dong: dong.map((r) => anVon(x, r)), tong_so: s!.n });
  });
  app.put('/api/bang-gia/:id/gia', async (c) => {
    const x = c.get('ctx');
    can(x, 'gia.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, z.object({ don_vi_id: zId, gia: zTien.nullable() }));
    return c.json(
      await motLan(x, async (t) => {
        if (b.gia === null) await t.q('delete from bang_gia_dong where bang_gia_id = $1 and don_vi_id = $2', [id, b.don_vi_id]);
        else
          await t.q('insert into bang_gia_dong values ($1,$2,$3) on conflict (bang_gia_id, don_vi_id) do update set gia = excluded.gia', [
            id,
            b.don_vi_id,
            b.gia,
          ]);
        const [h] = await t.q(
          'select h.ma, b.ten from hang_hoa h join don_vi_tinh d on d.hang_hoa_id = h.id, bang_gia b where d.id = $1 and b.id = $2',
          [b.don_vi_id, id],
        );
        await nhatKy(t, x, 'bang_gia', `Bảng giá ${h?.ten}: hàng ${h?.ma} ${b.gia === null ? 'về giá chung' : `giá ${b.gia}`}`);
        return { ok: true };
      }),
    );
  });
}
