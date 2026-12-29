// Danh mục quanh hàng hóa: nhóm hàng nhiều cấp, và các tên ghi thẳng trên hàng (thương hiệu, vị trí, đơn vị tính, thuộc tính).
import type { Hono } from 'hono';
import { z } from 'zod';
import type { DanhMucHang, NhomHang } from '../../shared/kieu.ts';
import { soatXoaHang } from '../dang-dung.ts';
import type { Tx } from '../db.ts';
import { CAP_NHOM } from '../hang.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, motLan, nhatKy } from '../ngu-canh.ts';
import { body, zId } from './chung.ts';

const zNhom = z.object({
  ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100),
  /** Không gửi ô này thì giữ nguyên nhóm cha đang có. */
  cha_id: zId.nullish(),
});

/** Nhóm cha phải có thật, không nằm trong chính cây của nhóm này, và cả cây sau khi chuyển vẫn trong số cấp cho phép. */
async function soatCha(t: Tx, cha: string, id: string | null) {
  // Hai người cùng chuyển nhóm có thể tạo thành vòng mà từng người không thấy.
  await t.q(`select pg_advisory_xact_lock(hashtextextended('nhom_hang', 3))`);
  const tren = await t.q<{ id: string; ten: string }>(
    'with recursive len as (select id, ten, cha_id from nhom_hang where id = $1 union select n.id, n.ten, n.cha_id from nhom_hang n join len on n.id = len.cha_id) select id, ten from len',
    [cha],
  );
  if (!tren.length) throw new Loi(400, 'Nhóm cha không còn trong danh sách');
  if (id && tren.some((n) => n.id === id)) throw vuong('Không chuyển một nhóm vào chính nó hoặc vào nhóm con của nó được');
  const [d] = id
    ? await t.q<{ cap: number }>(
        'with recursive duoi as (select id, 1 as cap from nhom_hang where id = $1 union select n.id, duoi.cap + 1 from nhom_hang n join duoi on n.cha_id = duoi.id) select max(cap)::int as cap from duoi',
        [id],
      )
    : [{ cap: 1 }];
  if (tren.length + (d?.cap ?? 1) > CAP_NHOM) throw vuong(`Nhóm hàng chỉ có tối đa ${CAP_NHOM} cấp. Hãy chọn nhóm cha ở cấp cao hơn`);
}

type LoaiNhan = 'thuong_hieu' | 'vi_tri' | 'don_vi' | 'thuoc_tinh' | 'gia_tri';
const TEN_NHAN: Record<LoaiNhan, string> = {
  thuong_hieu: 'thương hiệu',
  vi_tri: 'vị trí',
  don_vi: 'đơn vị tính',
  thuoc_tinh: 'thuộc tính',
  gia_tri: 'giá trị',
};

/** Đổi tên đơn vị ở mọi hàng đang dùng. Phiếu cũ giữ tên lúc lập. */
async function doiDonVi(t: Tx, cu: string, moi: string) {
  if (!moi) throw new Loi(400, 'Hàng nào cũng phải có đơn vị tính nên không bỏ trống được');
  const [trung] = await t.q<{ ten: string }>(
    `select h.ten from don_vi_tinh a join don_vi_tinh b on b.hang_hoa_id = a.hang_hoa_id and b.id <> a.id and b.hoat_dong and lower(b.ten) = lower($2) join hang_hoa h on h.id = a.hang_hoa_id
      where a.hoat_dong and a.ten = $1 order by h.ten_tim limit 1`,
    [cu, moi],
  );
  if (trung) throw vuong(`${trung.ten} đang có cả ${cu} và ${moi} nên không gộp được. Hãy sửa đơn vị của hàng đó trước`);
  return t.q<{ id: string }>('update don_vi_tinh set ten = $2 where ten = $1 and hoat_dong returning hang_hoa_id as id', [cu, moi]);
}

/** Đổi tên, gộp hoặc bỏ một thuộc tính. Gộp vào thuộc tính mà hàng đã có thì hai giá trị phải giống nhau, không tự bỏ bớt chữ của ai. */
async function doiThuocTinh(t: Tx, cu: string, moi: string) {
  if (moi) {
    const [lech] = await t.q<{ ten: string }>(
      `select h.ten from hang_hoa h, jsonb_array_elements(h.thuoc_tinh) a, jsonb_array_elements(h.thuoc_tinh) b
        where a->>'ten' = $1 and b->>'ten' <> $1 and lower(b->>'ten') = lower($2) and a->>'gia_tri' <> b->>'gia_tri' order by h.ten_tim limit 1`,
      [cu, moi],
    );
    if (lech) throw vuong(`${lech.ten} đang ghi ${cu} và ${moi} khác nhau nên không gộp được. Hãy sửa hàng đó trước`);
  }
  return t.q<{ id: string }>(
    `update hang_hoa h set thuoc_tinh = coalesce((select jsonb_agg(case when e.v->>'ten' = $1 then jsonb_set(e.v, '{ten}', to_jsonb($2::text)) else e.v end order by e.tt)
         from jsonb_array_elements(h.thuoc_tinh) with ordinality e(v, tt)
        where not (e.v->>'ten' = $1 and ($2 = '' or exists (select 1 from jsonb_array_elements(h.thuoc_tinh) x where x->>'ten' <> $1 and lower(x->>'ten') = lower($2))))), '[]')
      where exists (select 1 from jsonb_array_elements(h.thuoc_tinh) x where x->>'ten' = $1) returning h.id`,
    [cu, moi],
  );
}
/** Đổi tên hoặc bỏ một giá trị của một thuộc tính. */
const doiGiaTri = (t: Tx, ten: string, cu: string, moi: string) =>
  t.q<{ id: string }>(
    `update hang_hoa h set thuoc_tinh = coalesce((select jsonb_agg(case when e.v = $1::jsonb then jsonb_build_object('ten', $2::text, 'gia_tri', $3::text) else e.v end order by e.tt)
         from jsonb_array_elements(h.thuoc_tinh) with ordinality e(v, tt) where not (e.v = $1::jsonb and $3 = '')), '[]')
      where h.thuoc_tinh @> jsonb_build_array($1::jsonb) returning h.id`,
    [JSON.stringify({ ten, gia_tri: cu }), ten, moi],
  );

export function routeDanhMucHang(app: Hono<Bien>) {
  app.get('/api/nhom-hang', async (c) =>
    c.json(
      await c.get('ctx').db.q<NhomHang>(
        // Thứ tự theo đường đi nên nhóm con luôn đứng ngay dưới nhóm cha.
        `with recursive cay as (
           select id, ten, cha_id, 1 as cap, ten as duong, array[ten] as xep, array[id] as tren from nhom_hang where cha_id is null
           union all select n.id, n.ten, n.cha_id, cay.cap + 1, cay.duong || ' / ' || n.ten, cay.xep || n.ten, cay.tren || n.id from nhom_hang n join cay on n.cha_id = cay.id),
         dem as (select nhom_id, count(*)::int as n from hang_hoa where nhom_id is not null group by 1)
         select c.id, c.ten, c.cha_id, c.cap, c.duong, coalesce(d.n, 0) as so_hang,
           coalesce((select sum(x.n) from cay g join dem x on x.nhom_id = g.id where c.id = any(g.tren)), 0)::int as so_hang_ca
         from cay c left join dem d on d.nhom_id = c.id order by c.xep`,
      ),
    ),
  );
  app.post('/api/nhom-hang', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, zNhom);
    return c.json(
      await motLan(x, async (t) => {
        if (b.cha_id) await soatCha(t, b.cha_id, null);
        const [r] = await t.q('insert into nhom_hang (ten, cha_id) values ($1, $2) returning id, ten', [b.ten, b.cha_id ?? null]);
        await nhatKy(t, x, 'hang_hoa', `Thêm nhóm hàng ${b.ten}`);
        return r;
      }),
    );
  });
  app.put('/api/nhom-hang/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, zNhom);
    return c.json(
      await motLan(x, async (t) => {
        if (b.cha_id) await soatCha(t, b.cha_id, id);
        const [r] = await t.q('update nhom_hang set ten = $2, cha_id = case when $3 then $4::uuid else cha_id end where id = $1 returning id', [
          id,
          b.ten,
          b.cha_id !== undefined,
          b.cha_id ?? null,
        ]);
        if (!r) throw new Loi(404, 'Không thấy nhóm này');
        const [cha] = b.cha_id ? await t.q<{ ten: string }>('select ten from nhom_hang where id = $1', [b.cha_id]) : [];
        await nhatKy(
          t,
          x,
          'hang_hoa',
          `Sửa nhóm hàng ${b.ten}${b.cha_id === undefined ? '' : cha ? `, nằm trong nhóm ${cha.ten}` : ', nhóm ngoài cùng'}`,
        );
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
        const [con] = await t.q<{ ten: string }>('select ten from nhom_hang where cha_id = $1 order by ten limit 1', [id]);
        if (con) throw vuong(`Nhóm còn nhóm con ${con.ten} nên chưa xóa được. Hãy chuyển hoặc xóa nhóm con trước`);
        await soatXoaHang(t, 'nhom', id);
        const [r] = await t.q('delete from nhom_hang where id = $1 returning ten', [id]);
        if (!r) throw new Loi(404, 'Không thấy nhóm này');
        await nhatKy(t, x, 'hang_hoa', `Xóa nhóm hàng ${r.ten}`);
        return { ok: true };
      }),
    );
  });

  // Các tên này là chữ ghi trên từng hàng: đổi tên là đổi cho mọi hàng đang dùng, tên mới trống là bỏ, trùng tên đang có là gộp.
  app.get('/api/nhan-hang', async (c) => {
    const { db } = c.get('ctx');
    const q = (cot: string) => db.q<DanhMucHang['vi_tri'][number]>(`select ${cot} as ten, count(*)::int as so_hang from hang_hoa where ${cot} <> '' group by 1 order by 1`); // biome-ignore format: gọn
    const gt = await db.q<{ ten: string; gia_tri: string; so_hang: number }>(
      `select e->>'ten' as ten, e->>'gia_tri' as gia_tri, count(distinct h.id)::int as so_hang from hang_hoa h, jsonb_array_elements(h.thuoc_tinh) e where h.thuoc_tinh <> '[]' group by 1, 2 order by 1, 2`,
    );
    const thuocTinh = new Map<string, DanhMucHang['thuoc_tinh'][number]>();
    for (const g of gt) {
      const t = thuocTinh.get(g.ten) ?? { ten: g.ten, so_hang: 0, gia_tri: [] };
      // Mỗi hàng chỉ ghi một giá trị cho một thuộc tính nên cộng lại đúng bằng số hàng.
      t.so_hang += g.so_hang;
      t.gia_tri.push({ ten: g.gia_tri, so_hang: g.so_hang });
      thuocTinh.set(g.ten, t);
    }
    const kq: DanhMucHang = {
      thuong_hieu: await q('thuong_hieu'),
      vi_tri: await q('vi_tri'),
      don_vi: await db.q('select ten, count(*)::int as so_hang from don_vi_tinh where hoat_dong group by 1 order by 1'),
      thuoc_tinh: [...thuocTinh.values()],
    };
    return c.json(kq);
  });
  app.put('/api/nhan-hang', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(
      c,
      z
        .object({
          loai: z.enum(['thuong_hieu', 'vi_tri', 'don_vi', 'thuoc_tinh', 'gia_tri']),
          /** Tên thuộc tính, chỉ dùng khi đổi một giá trị của nó. */
          thuoc_tinh: z.string().max(50).default(''),
          cu: z.string().min(1).max(300),
          moi: z.string().trim().max(300),
        })
        .refine((v) => v.loai !== 'don_vi' || v.moi.length <= 40, 'Tên đơn vị dài quá 40 chữ')
        .refine((v) => v.loai !== 'thuoc_tinh' || (v.moi.length <= 50 && !/[:;]/.test(v.moi)), 'Tên thuộc tính tối đa 50 chữ, không có dấu hai chấm, chấm phẩy') // biome-ignore format: gọn
        .refine((v) => v.loai !== 'gia_tri' || (v.moi.length <= 200 && !v.moi.includes(';')), 'Giá trị thuộc tính tối đa 200 chữ, không có dấu chấm phẩy'), // biome-ignore format: gọn
    );
    return c.json(
      await motLan(x, async (t) => {
        const r =
          b.loai === 'don_vi'
            ? await doiDonVi(t, b.cu, b.moi)
            : b.loai === 'thuoc_tinh'
              ? await doiThuocTinh(t, b.cu, b.moi)
              : b.loai === 'gia_tri'
                ? await doiGiaTri(t, b.thuoc_tinh, b.cu, b.moi)
                : await t.q(`update hang_hoa set ${b.loai} = $2 where ${b.loai} = $1 returning id`, [b.cu, b.moi]);
        const ten = b.loai === 'gia_tri' ? `giá trị của thuộc tính ${b.thuoc_tinh}` : TEN_NHAN[b.loai];
        await nhatKy(t, x, 'hang_hoa', `Đổi ${ten} ${b.cu} thành ${b.moi || '(bỏ trống)'} cho ${r.length} hàng`);
        return { so_hang: r.length };
      }),
    );
  });
}
