// Bảng giá: danh sách bảng, giá của nhiều bảng cạnh nhau, đổi giá từng dòng và đổi hàng loạt theo công thức.
import type { Hono } from 'hono';
import { z } from 'zod';
import type { DongGia } from '../../shared/kieu.ts';
import { boDau, giaCongThuc } from '../../shared/tinh.ts';
import { zTien } from '../chung-tu.ts';
import type { Tx } from '../db.ts';
import { anVon, CAY_NHOM, VON as GIA_VON, giaNhapCuoi, TON } from '../hang.ts';
import { Loi, sai } from '../loi.ts';
import { type Bien, can, motLan, type NguCanh, nhatKy } from '../ngu-canh.ts';
import { body, Loc, trang, tuTim, zId } from './chung.ts';

/** Số bảng giá xem cạnh nhau nhiều nhất. */
const BANG_MAX = 5;
/** Các ô lọc của màn Bảng giá. Đổi giá hàng loạt gửi lại đúng các ô này nên luôn trúng những dòng đang thấy. */
const zLocGia = z.object({
  q: z.string().max(200).default(''),
  nhom: zId.or(z.literal('')).default(''),
  ton: z.enum(['', 'con', 'het', 'duoi_min', 'vuot_max']).default(''),
  /** So giá bán (chung hoặc mã một bảng giá) với giá vốn hoặc giá nhập cuối. */
  so_gia: zId.or(z.enum(['', 'chung'])).default(''),
  so_phep: z.enum(['', 'nho', 'nho_bang', 'bang', 'lon_bang', 'lon']).default(''),
  so_voi: z.enum(['von', 'nhap_cuoi']).default('von'),
});
type LocGia = z.infer<typeof zLocGia>;
const PHEP: Record<string, string> = { nho: '<', nho_bang: '<=', bang: '=', lon_bang: '>=', lon: '>' };
const VON = `round((${GIA_VON}) * d.quy_doi, 4)`;
const NHAP = `round(${giaNhapCuoi('h.id')} * d.quy_doi, 4)`;
const TU = `from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1`;

function locGia(x: NguCanh, o: LocGia) {
  const l = new Loc();
  l.ts.push(x.cn);
  l.them('h.hoat_dong and d.hoat_dong');
  const q = boDau(o.q);
  if (q) l.them('h.ten_tim like all (?::text[])', tuTim(q));
  if (o.nhom) l.them(`h.nhom_id in ${CAY_NHOM}`, o.nhom);
  const ton = `(${TON})`;
  if (o.ton === 'con') l.them(`${ton} > 0`);
  if (o.ton === 'het') l.them(`h.loai = 'hang' and ${ton} <= 0`);
  if (o.ton === 'duoi_min') l.them(`h.loai = 'hang' and ${ton} < h.ton_min`);
  if (o.ton === 'vuot_max') l.them(`h.ton_max > 0 and ${ton} > h.ton_max`);
  if (o.so_gia && o.so_phep) {
    can(x, 'gia_von.xem', 'So với giá vốn, giá nhập thì cần quyền xem giá vốn');
    const goc = o.so_voi === 'von' ? VON : NHAP;
    if (o.so_gia === 'chung') l.them(`d.gia_ban ${PHEP[o.so_phep]} ${goc}`);
    else l.them(`coalesce((select g.gia from bang_gia_dong g where g.don_vi_id = d.id and g.bang_gia_id = ?), d.gia_ban) ${PHEP[o.so_phep]} ${goc}`, o.so_gia); // biome-ignore format: gọn
  }
  return l;
}
async function coBang(t: Tx, ids: string[]) {
  if (ids.length && (await t.q('select 1 from bang_gia where id = any($1::uuid[])', [ids])).length !== new Set(ids).size)
    throw new Loi(404, 'Không thấy bảng giá này');
}

const zCongThuc = z.object({
  /** Chỉ tính thử, chưa ghi. */
  thu: z.boolean(),
  goc: z.enum(['chung', 'bang', 'von', 'nhap_cuoi']),
  kieu: z.enum(['phan_tram', 'tien']),
  muc: z.number().min(-1e9).max(1e9),
  tron: z.union([z.literal(1), z.literal(100), z.literal(500), z.literal(1000)]).default(1),
  loc: zLocGia,
}).refine((b) => (b.kieu === 'tien' ? Number.isInteger(b.muc) : b.muc >= -100 && b.muc <= 1000 && Math.abs(b.muc * 100 - Math.round(b.muc * 100)) < 1e-6), 'Mức đổi không hợp lệ: phần trăm từ -100 đến 1.000, tối đa 2 số lẻ; số tiền là số nguyên'); // biome-ignore format: gọn
const TEN_GOC = { chung: 'giá chung', bang: 'giá của bảng này', von: 'giá vốn', nhap_cuoi: 'giá nhập cuối' };

export function routeBangGia(app: Hono<Bien>) {
  /** `tat_ca`: kể cả bảng đã ngừng dùng, cho màn Thiết lập. Nơi chọn bảng giá thì chỉ thấy bảng đang dùng. */
  app.get('/api/bang-gia', async (c) =>
    c.json(await c.get('ctx').db.q(`select * from bang_gia ${c.req.query('tat_ca') ? '' : 'where hoat_dong'} order by hoat_dong desc, ten`)),
  );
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
        const id = zId.parse(c.req.param('id'));
        const [cu] = await t.q<{ hoat_dong: boolean }>('select hoat_dong from bang_gia where id = $1 for update', [id]);
        if (!cu) throw new Loi(404, 'Không thấy bảng giá');
        await t.q('update bang_gia set ten = $2, hoat_dong = $3 where id = $1', [id, b.ten, b.hoat_dong]);
        await nhatKy(t, x, 'bang_gia', `${!b.hoat_dong ? 'Ngừng dùng' : cu.hoat_dong ? 'Sửa' : 'Dùng lại'} bảng giá ${b.ten}`);
        return { id };
      }),
    );
  });

  // Giá của tối đa 5 bảng cạnh nhau. Mỗi dòng là một đơn vị bán. Bảng nào được hỏi cũng có mặt trong `gia`, chưa đặt giá thì là null:
  // màn Bảng giá nhìn vào đó để biết số của bảng vừa chọn đã về hay chưa.
  app.get('/api/bang-gia/gia', async (c) => {
    const x = c.get('ctx');
    can(x, 'gia.sua');
    const bang = z
      .array(zId)
      .max(BANG_MAX, `Xem cùng lúc tối đa ${BANG_MAX} bảng giá`)
      .parse((c.req.query('bang') ?? '').split(',').filter(Boolean));
    await coBang(x.db, bang);
    const l = locGia(
      x,
      zLocGia.parse({
        q: c.req.query('q'),
        nhom: c.req.query('nhom'),
        ton: c.req.query('ton'),
        so_gia: c.req.query('so_gia'),
        so_phep: c.req.query('so_phep'),
        so_voi: c.req.query('so_voi'),
      }),
    );
    const [s] = await x.db.q<{ n: number }>(`select count(*)::int as n ${TU} ${l.sql}`, l.ts);
    l.ts.push(bang);
    const dong = await x.db.q<DongGia>(
      `select d.id as don_vi_id, h.ma, h.ten, d.ten as don_vi, d.quy_doi, d.gia_ban as gia_chung, h.loai, ${TON} as ton, ${VON} as gia_von, ${NHAP} as gia_nhap_cuoi,
          coalesce((select json_object_agg(b.id, g.gia) from unnest($${l.ts.length}::uuid[]) b(id) left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = b.id), '{}') as gia
        ${TU} ${l.sql} order by h.ten_tim, h.id, d.quy_doi ${trang(c)}`,
      l.ts,
    );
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

  // Tính lại giá của một bảng cho mọi dòng đang lọc: lấy giá gốc, cộng hoặc trừ, làm tròn. Dòng không có giá gốc hoặc ra 0 đồng thì bỏ qua.
  app.post('/api/bang-gia/:id/cong-thuc', async (c) => {
    const x = c.get('ctx');
    can(x, 'gia.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, zCongThuc);
    if (b.goc === 'von' || b.goc === 'nhap_cuoi') can(x, 'gia_von.xem', 'Tính từ giá vốn, giá nhập thì cần quyền xem giá vốn');
    const l = locGia(x, b.loc);
    return c.json(
      await motLan(x, async (t) => {
        const [bg] = await t.q<{ ten: string }>('select ten from bang_gia where id = $1 for update', [id]);
        if (!bg) throw new Loi(404, 'Không thấy bảng giá này');
        l.ts.push(id);
        const cu = `(select g.gia from bang_gia_dong g where g.don_vi_id = d.id and g.bang_gia_id = $${l.ts.length})`;
        const goc = { chung: 'd.gia_ban', bang: `coalesce(${cu}, d.gia_ban)`, von: VON, nhap_cuoi: NHAP }[b.goc];
        const ds = await t.q<{ id: string; ten: string; don_vi: string; goc: string | number | null; cu: number }>(
          `select d.id, h.ten, d.ten as don_vi, ${goc} as goc, coalesce(${cu}, d.gia_ban) as cu ${TU} ${l.sql} order by h.ten_tim, h.id, d.quy_doi`,
          l.ts,
        );
        const moi = ds.map((d) => ({ id: d.id, ten: d.ten, don_vi: d.don_vi, cu: d.cu, moi: giaCongThuc(d.goc ?? 0, b.kieu, b.muc, b.tron) }));
        const ghi = moi.filter((d, i) => Number(ds[i]!.goc) > 0 && d.moi > 0);
        if (ghi.some((d) => !zTien.safeParse(d.moi).success)) throw sai('Có giá tính ra quá lớn. Hãy xem lại mức đổi');
        const kq = { so_dong: ghi.length, bo_qua: moi.length - ghi.length, dong: ghi.slice(0, 20), da_ghi: false };
        if (b.thu || !ghi.length) return kq;
        await t.q(
          'insert into bang_gia_dong (bang_gia_id, don_vi_id, gia) select $1, * from unnest($2::uuid[], $3::bigint[]) on conflict (bang_gia_id, don_vi_id) do update set gia = excluded.gia',
          [id, ghi.map((d) => d.id), ghi.map((d) => d.moi)],
        );
        await nhatKy(
          t,
          x,
          'bang_gia',
          `Bảng giá ${bg.ten}: đổi giá ${ghi.length} dòng bằng ${TEN_GOC[b.goc]} ${b.muc < 0 ? 'trừ' : 'cộng'} ${Math.abs(b.muc)}${b.kieu === 'tien' ? ' đ' : '%'}, làm tròn ${b.tron} đ`,
        );
        return { ...kq, da_ghi: true };
      }),
    );
  });
}
