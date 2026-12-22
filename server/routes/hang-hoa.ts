import type { Hono } from 'hono';
import { z } from 'zod';
import { boDau, docThapPhan } from '../../shared/tinh.ts';
import { zTien } from '../chung-tu.ts';
import type { Tx } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { can, co, nhatKy, type Bien, type NguCanh } from '../ngu-canh.ts';
import { ghiKho, khoaTon, layMa } from '../so-cai.ts';
import { body, Loc, sapXep, trang, tuTim, zId } from './chung.ts';

const chu = z.string().trim().max(300).default('');
const maVach = z.string().trim().max(60).regex(/^[\x21-\x7e]*$/, 'Mã vạch chỉ gồm chữ không dấu và số').nullish().transform((x) => x || null);
const soLuong = z.coerce.number().min(0).max(1_000_000).default(0);
const zHang = z.object({
  ma: z.string().trim().max(40).default(''), ten: z.string().trim().min(1, 'Chưa nhập tên hàng').max(300), loai: z.enum(['hang', 'dich_vu']).default('hang'),
  nhom_id: zId.nullish(), thuong_hieu: chu, vi_tri: chu, mo_ta: z.string().trim().max(3000).default(''), ton_min: soLuong, ton_max: soLuong,
  don_vi: z.string().trim().min(1, 'Chưa nhập đơn vị').max(40), gia_ban: zTien, ma_vach: maVach,
  don_vi_phu: z.array(z.object({ id: zId.nullish(), ten: z.string().trim().min(1, 'Chưa nhập tên đơn vị phụ').max(40), quy_doi: z.coerce.number().gt(1, 'Quy đổi phải lớn hơn 1').max(100_000), gia_ban: zTien, ma_vach: maVach })).max(10).default([]),
  ton_dau: soLuong, gia_von_dau: zTien.default(0),
});
type Hang = z.infer<typeof zHang>;

async function ghiDonVi(t: Tx, hang: string, b: Hang) {
  const [goc] = await t.q('select id from don_vi_tinh where hang_hoa_id = $1 and la_goc', [hang]);
  if (goc) await t.q('update don_vi_tinh set ten = $2, gia_ban = $3, ma_vach = $4 where id = $1', [goc.id, b.don_vi, b.gia_ban, b.ma_vach]);
  else await t.q('insert into don_vi_tinh (hang_hoa_id, ten, gia_ban, ma_vach, la_goc) values ($1,$2,$3,$4,true)', [hang, b.don_vi, b.gia_ban, b.ma_vach]);
  const cu = new Map((await t.q('select * from don_vi_tinh where hang_hoa_id = $1 and not la_goc and hoat_dong', [hang])).map((d) => [d.id as string, d]));
  const giu = new Set(b.don_vi_phu.map((d) => d.id).filter(Boolean));
  // Đơn vị bị bỏ vẫn còn trong phiếu cũ, nên chỉ ngừng dùng và nhả mã vạch.
  for (const id of cu.keys()) if (!giu.has(id)) await t.q('update don_vi_tinh set hoat_dong = false, ma_vach = null where id = $1', [id]);
  for (const d of b.don_vi_phu) {
    if (!d.id) {
      await t.q('insert into don_vi_tinh (hang_hoa_id, ten, quy_doi, gia_ban, ma_vach) values ($1,$2,$3,$4,$5)', [hang, d.ten, d.quy_doi, d.gia_ban, d.ma_vach]);
      continue;
    }
    const x = cu.get(d.id);
    if (!x) throw new Loi(400, 'Đơn vị phụ không thuộc hàng này');
    if (Number(x.quy_doi) !== d.quy_doi && (await t.q('select 1 from chung_tu_dong where don_vi_id = $1 limit 1', [d.id])).length) {
      throw vuong(`Đơn vị ${x.ten} đã có giao dịch, không đổi số quy đổi được. Hãy bỏ đơn vị này rồi thêm đơn vị mới`);
    }
    await t.q('update don_vi_tinh set ten = $2, quy_doi = $3, gia_ban = $4, ma_vach = $5 where id = $1', [d.id, d.ten, d.quy_doi, d.gia_ban, d.ma_vach]);
  }
}

export async function taoHang(t: Tx, c: NguCanh, b: Hang): Promise<string> {
  const ma = b.ma || (await layMa(t, 'SP'));
  const [h] = await t.q<{ id: string }>(
    'insert into hang_hoa (ma, ten, ten_tim, loai, nhom_id, thuong_hieu, vi_tri, mo_ta, ton_min, ton_max) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id',
    [ma, b.ten, boDau(`${b.ten} ${ma}`), b.loai, b.nhom_id ?? null, b.thuong_hieu, b.vi_tri, b.mo_ta, b.ton_min, b.ton_max]);
  await ghiDonVi(t, h!.id, b);
  if (b.ton_dau > 0 && b.loai === 'hang') {
    const bang = await khoaTon(t, c.cn, [h!.id]);
    const sl = docThapPhan(b.ton_dau.toFixed(3), 3);
    await ghiKho(t, bang, { chiNhanh: c.cn, hang: h!.id, ten: b.ten, loai: 'dau_ky', ma: 'Tồn đầu', sl, giaTri: sl * BigInt(b.gia_von_dau) * 10n, giaGd: b.gia_von_dau, choAm: false });
  }
  await nhatKy(t, c, 'hang_hoa', `Thêm hàng ${ma} ${b.ten}`);
  return h!.id;
}

const COT = `h.id, h.ma, h.ten, h.loai, h.nhom_id, n.ten as nhom, h.thuong_hieu, h.vi_tri, h.mo_ta, h.ton_min, h.ton_max, h.hoat_dong, h.tao_luc,
  d.id as don_vi_id, d.ten as don_vi, d.gia_ban, d.ma_vach, coalesce(k.so_luong, 0) as ton, coalesce(k.gia_von, 0) as gia_von, coalesce(k.gia_tri, 0) as gia_tri`;
const TU = `from hang_hoa h join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc left join nhom_hang n on n.id = h.nhom_id
  left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1`;
const anVon = (c: NguCanh, r: Record<string, any>) => {
  if (co(c, 'gia_von.xem')) return r;
  const { gia_von: _v, gia_tri: _t, ...con } = r;
  return con;
};

export function routeHangHoa(app: Hono<Bien>) {
  // Tìm nhanh cho quầy và cho form lập phiếu: mỗi dòng là một đơn vị bán được.
  app.get('/api/hang-hoa/tim', async (c) => {
    const x = c.get('ctx');
    const tho = (c.req.query('q') ?? '').trim();
    const l = new Loc();
    l.ts.push(x.cn, tho.toLowerCase(), c.req.query('bang_gia') || null);
    l.them('h.hoat_dong and d.hoat_dong');
    if (tho) l.them(`h.ten_tim like all (?::text[]) or lower(d.ma_vach) = lower(?) or lower(h.ma) = lower(?)`, tuTim(boDau(tho)), tho, tho);
    if (c.req.query('nhom')) l.them('h.nhom_id = ?', zId.parse(c.req.query('nhom')));
    if (c.req.query('kho')) l.them(`h.loai = 'hang'`);
    const r = await x.db.q(
      `select d.id as don_vi_id, h.id as hang_hoa_id, h.nhom_id, h.ma, h.ten, h.loai, d.ten as don_vi, d.quy_doi, d.la_goc, coalesce(g.gia, d.gia_ban) as gia_ban, d.ma_vach,
              coalesce(k.so_luong, 0) as ton, coalesce(k.gia_von, 0) as gia_von,
              (lower(d.ma_vach) = $2 or lower(h.ma) = $2) is true as trung_ma, count(*) over ()::int as tong_so
         from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1
         left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = $3::uuid
        ${l.sql} order by (lower(d.ma_vach) = $2) is true desc, (lower(h.ma) = $2) desc, h.ten_tim, h.id, d.quy_doi ${trang(c)}`, l.ts);
    return c.json(r.map((h) => anVon(x, h)));
  });

  // Đơn vị và giá hiện hành của một nhóm hàng đang có trong giỏ (đổi đơn vị, đổi bảng giá, mở lại nháp).
  app.post('/api/hang-hoa/don-vi', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ hang: z.array(zId).max(1000), bang_gia_id: zId.nullish() }));
    return c.json(await x.db.q(
      `select d.id as don_vi_id, d.hang_hoa_id, h.nhom_id, d.ten as don_vi, d.quy_doi, coalesce(g.gia, d.gia_ban) as gia_ban, coalesce(k.so_luong, 0) as ton
         from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = $3::uuid
         left join ton_kho k on k.hang_hoa_id = d.hang_hoa_id and k.chi_nhanh_id = $1
        where d.hang_hoa_id = any($2::uuid[]) and d.hoat_dong order by d.quy_doi`, [x.cn, b.hang, b.bang_gia_id ?? null]));
  });

  app.get('/api/hang-hoa', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const l = new Loc();
    l.ts.push(x.cn);
    const q = boDau(c.req.query('q') ?? '');
    if (q) l.them('h.ten_tim like all (?::text[]) or exists (select 1 from don_vi_tinh v where v.hang_hoa_id = h.id and lower(v.ma_vach) = ?)', tuTim(q), q);
    if (c.req.query('nhom')) l.them('h.nhom_id = ?', zId.parse(c.req.query('nhom')));
    if (c.req.query('loai')) l.them('h.loai = ?', c.req.query('loai'));
    const tt = c.req.query('trang_thai') ?? 'dang_ban';
    if (tt !== 'tat_ca') l.them('h.hoat_dong = ?', tt === 'dang_ban');
    const ton = c.req.query('ton');
    if (ton === 'duoi_min') l.them(`h.loai = 'hang' and coalesce(k.so_luong,0) < h.ton_min`);
    if (ton === 'vuot_max') l.them('h.ton_max > 0 and coalesce(k.so_luong,0) > h.ton_max');
    if (ton === 'con') l.them('coalesce(k.so_luong,0) > 0');
    if (ton === 'het') l.them(`h.loai = 'hang' and coalesce(k.so_luong,0) <= 0`);
    const sx = sapXep(c, { ma: 'h.ma', ten: 'h.ten_tim', gia_ban: 'd.gia_ban', ton: 'coalesce(k.so_luong,0)', tao_luc: 'h.tao_luc' }, 'h.tao_luc desc, h.id');
    const dong = await x.db.q(`select ${COT} ${TU} ${l.sql} ${sx} ${trang(c)}`, l.ts);
    const [s] = await x.db.q(`select count(*)::int as tong_so, coalesce(sum(k.so_luong),0) as ton, coalesce(sum(k.gia_tri),0) as gia_tri ${TU} ${l.sql}`, l.ts);
    return c.json({ dong: dong.map((h) => anVon(x, h)), tong_so: s!.tong_so, tong: anVon(x, { ton: s!.ton, gia_tri: s!.gia_tri }) });
  });

  app.get('/api/hang-hoa/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const id = zId.parse(c.req.param('id'));
    const [h] = await x.db.q(`select ${COT} ${TU} where h.id = $2`, [x.cn, id]);
    if (!h) throw new Loi(404, 'Không thấy hàng này');
    const phu = await x.db.q('select id, ten, quy_doi, gia_ban, ma_vach from don_vi_tinh where hang_hoa_id = $1 and not la_goc and hoat_dong order by quy_doi', [id]);
    const cn = await x.db.q(`select c.ten, coalesce(k.so_luong, 0) as ton, coalesce(k.gia_von, 0) as gia_von from chi_nhanh c
        left join ton_kho k on k.chi_nhanh_id = c.id and k.hang_hoa_id = $1 where c.hoat_dong order by c.tao_luc, c.ten`, [id]);
    return c.json({ ...anVon(x, h), don_vi_phu: phu, theo_chi_nhanh: cn.map((k) => anVon(x, k)) });
  });

  app.get('/api/hang-hoa/:id/the-kho', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.xem');
    const ts = [x.cn, zId.parse(c.req.param('id'))];
    const dong = await x.db.q(
      `select k.stt, k.loai, k.chung_tu_id, k.ma_chung_tu, k.so_luong, k.gia_gd, k.gia_von, k.ton_cuoi, k.thoi_gian, d.ten as doi_tac
         from the_kho k left join chung_tu c on c.id = k.chung_tu_id left join doi_tac d on d.id = c.doi_tac_id
        where k.chi_nhanh_id = $1 and k.hang_hoa_id = $2 order by k.stt desc ${trang(c)}`, ts);
    const [s] = await x.db.q('select count(*)::int as tong_so from the_kho where chi_nhanh_id = $1 and hang_hoa_id = $2', ts);
    const xemNhap = co(x, 'nhap.tao') || co(x, 'gia_von.xem');
    return c.json({ dong: dong.map((k) => anVon(x, xemNhap || !['nhap', 'tra_nhap', 'dau_ky'].includes(k.loai) ? k : { ...k, gia_gd: null })), tong_so: s!.tong_so });
  });

  app.post('/api/hang-hoa', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, zHang);
    return c.json({ id: await x.db.tx((t) => taoHang(t, x, b)) });
  });

  // Nhập từ file: máy khách đọc file rồi gửi từng dòng. Có dòng lỗi thì không ghi gì. Mã đã có: chỉ sửa tên, nhóm, giá, mã vạch; không đụng tồn.
  app.post('/api/hang-hoa/nhap-file', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, z.object({ thu: z.boolean(), dong: z.array(z.record(z.string(), z.unknown())).min(1, 'File không có dòng nào').max(5000, 'Mỗi lần nhập tối đa 5.000 dòng') }));
    const so = (max: number, le = 0) => z.union([z.number(), z.string()]).nullish().transform((v, k) => {
      if (v === null || v === undefined || v === '') return null;
      // Ô chữ kiểu Việt Nam: 12.500 hoặc 1.250,5
      const n = typeof v === 'number' ? v : /^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(v.trim()) ? Number(v.trim().replaceAll('.', '').replace(',', '.')) : NaN;
      if (!(n >= 0 && n <= max) || Math.abs(n * 10 ** le - Math.round(n * 10 ** le)) > 1e-6) {
        k.addIssue({ code: 'custom', message: 'phải là số' });
        return z.NEVER;
      }
      return n;
    });
    const chuO = (max: number) => z.union([z.string(), z.number()]).nullish().transform((v) => String(v ?? '').trim()).pipe(z.string().max(max, 'quá dài'));
    const zO = z.object({ ma: chuO(40), ten: chuO(300).pipe(z.string().min(1, 'đang trống')), nhom: chuO(100), don_vi: chuO(40), gia_ban: so(1e11), gia_von: so(1e11), ton: so(1e6, 3), ma_vach: chuO(60).pipe(z.string().regex(/^[\x21-\x7e]*$/, 'chỉ gồm chữ không dấu và số')), thuong_hieu: chuO(300), vi_tri: chuO(300) });
    const TEN: Record<string, string> = { ma: 'Mã hàng', ten: 'Tên hàng', nhom: 'Nhóm hàng', don_vi: 'Đơn vị', gia_ban: 'Giá bán', gia_von: 'Giá vốn', ton: 'Tồn kho', ma_vach: 'Mã vạch', thuong_hieu: 'Thương hiệu', vi_tri: 'Vị trí' };
    return c.json(await x.db.tx(async (t) => {
      const daCo = new Map((await t.q('select h.id, lower(h.ma) as ma, h.loai from hang_hoa h')).map((h) => [h.ma as string, h]));
      const vach = new Map((await t.q('select lower(d.ma_vach) as v, lower(h.ma) as ma, d.la_goc from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id where d.ma_vach is not null')).map((d) => [d.v as string, d]));
      const trongFile = new Map<string, number>();
      const loi: { dong: number; loi: string }[] = [];
      const tot: (z.infer<typeof zO> & { cu?: string })[] = [];
      b.dong.forEach((d, i) => {
        const r = zO.safeParse(d);
        if (!r.success) return void loi.push({ dong: i, loi: r.error.issues.map((e) => `Ô ${TEN[String(e.path[0])] ?? '?'} ${e.message}`).join('; ') });
        const h = r.data;
        const cu = h.ma ? daCo.get(h.ma.toLowerCase()) : undefined;
        for (const [k, ten] of [[h.ma && `m:${h.ma.toLowerCase()}`, 'Mã hàng'], [h.ma_vach && `v:${h.ma_vach.toLowerCase()}`, 'Mã vạch']] as const) {
          if (!k) continue;
          if (trongFile.has(k)) loi.push({ dong: i, loi: `${ten} trùng với dòng ${trongFile.get(k)! + 1} trong file` });
          else trongFile.set(k, i);
        }
        const v = h.ma_vach ? vach.get(h.ma_vach.toLowerCase()) : undefined;
        if (v && !(v.la_goc && v.ma === h.ma.toLowerCase())) loi.push({ dong: i, loi: `Mã vạch đã dùng cho hàng ${String(v.ma).toUpperCase()}` });
        tot.push({ ...h, cu: cu?.id });
      });
      const kq = { loi, moi: tot.filter((h) => !h.cu).length, sua: tot.filter((h) => h.cu).length, da_ghi: false };
      if (loi.length || b.thu) return kq;
      const nhom = new Map((await t.q('select id, lower(ten) as ten from nhom_hang')).map((n) => [n.ten as string, n.id as string]));
      for (const h of tot) {
        let nid = nhom.get(h.nhom.toLowerCase());
        if (h.nhom && !nid) nhom.set(h.nhom.toLowerCase(), (nid = (await t.q('insert into nhom_hang (ten) values ($1) returning id', [h.nhom]))[0]!.id as string));
        if (h.cu) {
          await t.q(`update hang_hoa set ten = $2, ten_tim = $3, nhom_id = coalesce($4, nhom_id), thuong_hieu = coalesce(nullif($5, ''), thuong_hieu), vi_tri = coalesce(nullif($6, ''), vi_tri), sua_luc = now() where id = $1`, [h.cu, h.ten, boDau(`${h.ten} ${h.ma}`), nid ?? null, h.thuong_hieu, h.vi_tri]);
          await t.q(`update don_vi_tinh set gia_ban = coalesce($2, gia_ban), ma_vach = coalesce(nullif($3, ''), ma_vach) where hang_hoa_id = $1 and la_goc`, [h.cu, h.gia_ban, h.ma_vach]);
        } else await taoHang(t, x, zHang.parse({ ma: h.ma, ten: h.ten, nhom_id: nid, thuong_hieu: h.thuong_hieu, vi_tri: h.vi_tri, don_vi: h.don_vi || 'cái', gia_ban: h.gia_ban ?? 0, ma_vach: h.ma_vach, ton_dau: h.ton ?? 0, gia_von_dau: h.gia_von ?? 0 }));
      }
      await nhatKy(t, x, 'hang_hoa', `Nhập file hàng hóa: thêm ${kq.moi}, sửa ${kq.sua}`);
      return { ...kq, da_ghi: true };
    }));
  });

  app.put('/api/hang-hoa/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, zHang);
    await x.db.tx(async (t) => {
      const [cu] = await t.q('select h.*, d.gia_ban from hang_hoa h join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc where h.id = $1 for update of h', [id]);
      if (!cu) throw new Loi(404, 'Không thấy hàng này');
      if (cu.loai !== b.loai && (await t.q('select 1 from the_kho where hang_hoa_id = $1 union all select 1 from chung_tu_dong where hang_hoa_id = $1 limit 1', [id])).length) throw vuong('Hàng đã có giao dịch, không đổi loại được');
      const ma = b.ma || cu.ma;
      await t.q('update hang_hoa set ma=$2, ten=$3, ten_tim=$4, loai=$5, nhom_id=$6, thuong_hieu=$7, vi_tri=$8, mo_ta=$9, ton_min=$10, ton_max=$11, sua_luc=now() where id=$1',
        [id, ma, b.ten, boDau(`${b.ten} ${ma}`), b.loai, b.nhom_id ?? null, b.thuong_hieu, b.vi_tri, b.mo_ta, b.ton_min, b.ton_max]);
      await ghiDonVi(t, id, b);
      await nhatKy(t, x, 'hang_hoa', `Sửa hàng ${ma} ${b.ten}${cu.gia_ban !== b.gia_ban ? `, giá bán ${cu.gia_ban} thành ${b.gia_ban}` : ''}`);
    });
    return c.json({ id });
  });

  app.post('/api/hang-hoa/:id/trang-thai', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, z.object({ hoat_dong: z.boolean() }));
    const [h] = await x.db.q('update hang_hoa set hoat_dong = $2 where id = $1 returning ma, ten', [zId.parse(c.req.param('id')), b.hoat_dong]);
    if (!h) throw new Loi(404, 'Không thấy hàng này');
    await nhatKy(x.db, x, 'hang_hoa', `${b.hoat_dong ? 'Bán lại' : 'Ngừng bán'} hàng ${h.ma} ${h.ten}`);
    return c.json({ ok: true });
  });

  app.delete('/api/hang-hoa/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const id = zId.parse(c.req.param('id'));
    await x.db.tx(async (t) => {
      if ((await t.q('select 1 from the_kho where hang_hoa_id = $1 union all select 1 from chung_tu_dong where hang_hoa_id = $1 limit 1', [id])).length) {
        throw vuong('Hàng đã có giao dịch nên không xóa được. Hãy chọn Ngừng bán');
      }
      await t.q('delete from ton_kho where hang_hoa_id = $1', [id]);
      const [h] = await t.q('delete from hang_hoa where id = $1 returning ma, ten', [id]);
      if (!h) throw new Loi(404, 'Không thấy hàng này');
      await nhatKy(t, x, 'hang_hoa', `Xóa hàng ${h.ma} ${h.ten}`);
    });
    return c.json({ ok: true });
  });

  app.get('/api/nhom-hang', async (c) => c.json(await c.get('ctx').db.q('select n.id, n.ten, count(h.id)::int as so_hang from nhom_hang n left join hang_hoa h on h.nhom_id = n.id group by n.id order by n.ten')));
  app.post('/api/nhom-hang', async (c) => {
    const x = c.get('ctx');
    can(x, 'hang.sua');
    const b = await body(c, z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100) }));
    return c.json((await x.db.q('insert into nhom_hang (ten) values ($1) returning id, ten', [b.ten]))[0]);
  });

  app.get('/api/bang-gia', async (c) => c.json(await c.get('ctx').db.q('select * from bang_gia where hoat_dong order by ten')));
  app.post('/api/bang-gia', async (c) => {
    const x = c.get('ctx');
    can(x, 'gia.sua');
    const b = await body(c, z.object({ ten: z.string().trim().min(1, 'Chưa nhập tên bảng giá').max(100) }));
    return c.json((await x.db.q('insert into bang_gia (ten) values ($1) returning id, ten', [b.ten]))[0]);
  });
  app.get('/api/bang-gia/:id/gia', async (c) => {
    const x = c.get('ctx');
    can(x, 'gia.sua');
    const l = new Loc();
    l.ts.push(x.cn, zId.parse(c.req.param('id')));
    l.them('h.hoat_dong and d.hoat_dong');
    const q = boDau(c.req.query('q') ?? '');
    if (q) l.them('h.ten_tim like all (?::text[])', tuTim(q));
    const tu = `from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = $2
                left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 ${l.sql}`;
    const dong = await x.db.q(`select d.id as don_vi_id, h.ma, h.ten, d.ten as don_vi, d.gia_ban as gia_chung, g.gia, coalesce(k.so_luong,0) as ton, round(coalesce(k.gia_von,0) * d.quy_doi, 4) as gia_von ${tu} order by h.ten_tim, h.id, d.quy_doi ${trang(c)}`, l.ts);
    const [s] = await x.db.q(`select count(*)::int as n ${tu.replace('$1', '$1::uuid')}`, l.ts);
    return c.json({ dong: dong.map((r) => anVon(x, r)), tong_so: s!.n });
  });
  app.put('/api/bang-gia/:id/gia', async (c) => {
    const x = c.get('ctx');
    can(x, 'gia.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, z.object({ don_vi_id: zId, gia: zTien.nullable() }));
    if (b.gia === null) await x.db.q('delete from bang_gia_dong where bang_gia_id = $1 and don_vi_id = $2', [id, b.don_vi_id]);
    else await x.db.q('insert into bang_gia_dong values ($1,$2,$3) on conflict (bang_gia_id, don_vi_id) do update set gia = excluded.gia', [id, b.don_vi_id, b.gia]);
    const [h] = await x.db.q('select h.ma, b.ten from hang_hoa h join don_vi_tinh d on d.hang_hoa_id = h.id, bang_gia b where d.id = $1 and b.id = $2', [b.don_vi_id, id]);
    await nhatKy(x.db, x, 'bang_gia', `Bảng giá ${h?.ten}: hàng ${h?.ma} ${b.gia === null ? 'về giá chung' : `giá ${b.gia}`}`);
    return c.json({ ok: true });
  });
}
