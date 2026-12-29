import type { Hono } from 'hono';
import { z } from 'zod';
import type { PhieuSua, PhieuSuaDayDu, PhuTung } from '../../shared/kieu-noi.ts';
import { boDau } from '../../shared/tinh.ts';
import { SUA_TRE } from '../canh-bao.ts';
import { zTien } from '../chung-tu.ts';
import type { BangDoiTac, BangQuy, Tx } from '../db.ts';
import { DONG_VA_TRA } from '../lo.ts';
import { Loi, sai, vuong } from '../loi.ts';
import { type Bien, can, co, motLan, type NguCanh, nhatKy, tien } from '../ngu-canh.ts';
import { nguoiLam, soatHanMuc } from '../quay.ts';
import { daoQuy, ghiNo, ghiQuy, layMa } from '../so-cai.ts';
import { xemKhach } from '../xem-khach.ts';
import { body, Loc, locNgay, tenNguoi, trang, tuTim, zId } from './chung.ts';

const NAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;
const chu = z.string().trim().max(500).default('');
const TRANG_THAI: Record<string, string> = {
  tiep_nhan: 'Mới nhận',
  dang_sua: 'Đang sửa',
  xong: 'Đã sửa xong',
  da_tra: 'Đã trả khách',
  huy: 'Đã hủy',
};

interface BangSua {
  id: string;
  ma: string;
  chi_nhanh_id: string;
  doi_tac_id: string | null;
  ten_hang: string;
  phi: number;
  phieu_id: string | null;
  ky_thuat_id: string | null;
  trang_thai: string;
}
const TU_SUA = `from sua_chua s left join doi_tac k on k.id = s.doi_tac_id left join nguoi_dung n on n.id = s.ky_thuat_id left join chung_tu_dong y on y.id = s.dong_id left join chung_tu c on c.id = y.chung_tu_id
  left join hang_hoa h on h.id = y.hang_hoa_id left join phieu_quy p on p.id = s.phieu_id`;
const COT_SUA = `s.id, s.ma, s.doi_tac_id, s.dong_id, s.ten_hang, s.serial, s.tinh_trang, s.ket_qua, s.trong_bao_hanh, s.ky_thuat_id, s.hen_tra::text, s.phi, s.trang_thai, s.tao_luc, s.phieu_id,
  ${SUA_TRE} as qua_hen, k.ma as khach_ma, k.ten as khach, k.sdt, n.ten as ky_thuat, c.id as hoa_don_id, c.ma as ma_hoa_don, y.hang_hoa_id, h.ma as ma_hang, p.ma as ma_phieu,
  coalesce((select sum(z.so_tien) from so_no z where z.sua_chua_id = s.id), 0)::bigint as ghi_no,
  (select count(*)::int from chung_tu w where w.sua_chua_id = s.id and w.trang_thai = 'hoan_thanh') as so_phieu_xuat`;
/**
 * Serial `o` là một trong các số máy ghi ở phiếu sửa `s`, một phiếu có thể ghi nhiều số.
 * Phiếu nhận theo dòng hóa đơn `y` thì phải đúng mặt hàng đã bán, vì hai mặt hàng có thể trùng số.
 */
const MAY_SUA = `o.hang_hoa_id in (select id from hang_hoa where theo_doi = 'serial') and lower(o.so_lo) = any(string_to_array(lower(s.serial), ', ')) and (y.id is null or o.hang_hoa_id = y.hang_hoa_id)`;
const LOC_SUA: Record<string, string> = {
  id: 's.id = ?',
  khach: 's.doi_tac_id = ?',
  dong: 's.dong_id = ?',
  hoa_don: 'y.chung_tu_id = ?',
  hang: 'y.hang_hoa_id = ?',
  ky_thuat: 's.ky_thuat_id = ?',
  lo: `exists (select 1 from lo_hang o where o.id = ? and ${MAY_SUA})`,
};

const zDoi = z.object({
  trang_thai: z.enum(['tiep_nhan', 'dang_sua', 'xong', 'da_tra', 'huy']),
  phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat'),
  tai_khoan_id: zId.nullish(),
  /** Khách trả ngay bao nhiêu, phần còn thiếu ghi nợ. Không gửi là trả đủ. */
  khach_tra: zTien.optional(),
  /** Tiền sửa đang hiện trên màn hình lúc bấm trả máy. */
  phi: zTien.optional(),
});
/** Máy khác vừa ghi lại tiền sửa trong lúc hộp trả máy đang mở: thu theo số cũ thì phần chênh thành nợ của khách mà không ai hay, nên báo số mới để xem lại. */
function soatPhi(s: BangSua, b: z.infer<typeof zDoi>) {
  if (b.trang_thai !== 'da_tra' || b.phi === undefined || b.phi === s.phi) return;
  throw new Loi(409, `Tiền sửa của ${s.ma} vừa đổi từ ${tien(b.phi)} thành ${tien(s.phi)}. Xem lại rồi bấm trả hàng`, { phi_doi: true });
}
/** Khách lấy máy: thu phần trả ngay, phần còn thiếu ghi vào công nợ của khách, cùng luật cho nợ như lúc bán hàng. */
async function thuTienSua(t: Tx, x: NguCanh, s: BangSua, b: z.infer<typeof zDoi>) {
  const thu = b.khach_tra ?? s.phi;
  const no = s.phi - thu;
  if (no < 0) throw sai(`Tiền khách trả lớn hơn tiền sửa ${tien(s.phi)}`);
  const [k] = s.doi_tac_id ? await t.q<BangDoiTac>('select * from doi_tac where id = $1 for update', [s.doi_tac_id]) : [];
  if (no) {
    if (!k) throw vuong('Khách lẻ phải trả đủ tiền. Muốn ghi nợ thì bấm Sửa phiếu rồi chọn khách hàng');
    can(x, 'ban.no', 'Bạn không có quyền cho khách nợ');
    await soatHanMuc(t, k, no);
  }
  const phieu = thu
    ? await ghiQuy(t, {
        chiNhanh: x.cn,
        chieu: 'thu',
        soTien: thu,
        loai: 'sua_chua',
        phuongThuc: b.phuong_thuc,
        taiKhoan: b.tai_khoan_id,
        doiTac: s.doi_tac_id,
        nguoi: k?.ten ?? 'Khách lẻ',
        dienGiai: `Tiền sửa chữa ${s.ma}`,
        hachToan: true,
        nguoiTao: x.nd.id,
      })
    : null;
  if (no) await ghiNo(t, { doiTac: k!.id, loai: 'sua_chua', soTien: no, suaChua: s.id, ma: s.ma, ghiChu: `Tiền sửa ${s.ten_hang}` });
  return { phieu, cau: `${thu ? `, thu ${tien(thu)}` : ''}${no ? `, ghi nợ ${tien(no)}` : ''}` };
}
/** Mở lại phiếu đã trả khách: hủy phiếu thu và bỏ phần nợ đã ghi. */
async function hoanTienSua(t: Tx, x: NguCanh, s: BangSua) {
  const [n] = await t.q<{ doi_tac_id: string; no: number }>(
    'select doi_tac_id, sum(so_tien)::bigint as no from so_no where sua_chua_id = $1 group by doi_tac_id having sum(so_tien) <> 0',
    [s.id],
  );
  if (!s.phieu_id && !n) return;
  can(x, 'chung_tu.huy', 'Phiếu đã thu tiền hoặc ghi nợ. Cần người có quyền hủy chứng từ để mở lại');
  // Khách trước, quỹ sau, cùng thứ tự khóa với lúc thu tiền.
  if (n) await ghiNo(t, { doiTac: n.doi_tac_id, loai: 'sua_chua', soTien: -n.no, suaChua: s.id, ma: s.ma, ghiChu: `Mở lại ${s.ma}` });
  if (s.phieu_id) {
    const [p] = await t.q<BangQuy>('select * from phieu_quy where id = $1 for update', [s.phieu_id]);
    await daoQuy(t, p!, x.nd.id);
  }
}

export function routeBaoHanh(app: Hono<Bien>) {
  // Phiếu bảo hành suy ra từ dòng hóa đơn đã bán, trừ phần khách đã trả lại.
  app.get('/api/bao-hanh', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_hanh.sua');
    // Hàng chỉ có bảo trì thì không có ngày hết bảo hành.
    const HAN = `(case when y.bao_hanh > 0 then ((c.thoi_gian at time zone 'Asia/Ho_Chi_Minh')::date + make_interval(months => y.bao_hanh))::date end)`;
    // Lần bảo trì kế tiếp tính từ ngày bán.
    const BT = `(select min(d)::date from generate_series(1, 60) i, lateral (select (c.thoi_gian at time zone 'Asia/Ho_Chi_Minh')::date + make_interval(months => y.bao_tri * i) as d) z where y.bao_tri > 0 and d >= ${NAY})`;
    const l = new Loc().them(
      `c.loai = 'HD' and c.trang_thai = 'hoan_thanh' and c.chi_nhanh_id = ? and (y.bao_hanh > 0 or y.bao_tri > 0) and y.so_luong > y.so_da_tra`,
      x.cn,
    );
    const tt = c.req.query('trang_thai');
    if (tt === 'con') l.them(`${HAN} >= ${NAY}`);
    if (tt === 'sap') l.them(`y.bao_hanh > 0 and ${HAN} between ${NAY} and ${NAY} + 30`);
    if (tt === 'het') l.them(`${HAN} < ${NAY}`);
    if (tt === 'bao_tri') l.them(`${BT} <= ${NAY} + 14`);
    if (c.req.query('khach')) l.them('c.doi_tac_id = ?', zId.parse(c.req.query('khach')));
    if (c.req.query('dong')) l.them('y.id = ?', zId.parse(c.req.query('dong')));
    const q = boDau(c.req.query('q') ?? '');
    if (q)
      l.them(
        'h.ten_tim like all (?::text[]) or lower(c.ma) like all (?::text[]) or k.ten_tim like all (?::text[]) or exists (select 1 from the_lo z join lo_hang o on o.id = z.lo_id where z.dong_id = y.id and lower(o.so_lo) like all (?::text[]))',
        tuTim(q),
        tuTim(q),
        tuTim(q),
        tuTim(q),
      );
    const tu = `from chung_tu_dong y join chung_tu c on c.id = y.chung_tu_id join hang_hoa h on h.id = y.hang_hoa_id left join doi_tac k on k.id = c.doi_tac_id ${l.sql}`;
    const dong = await x.db.q<{ sdt: string | null; khach_id: string | null; theo_doi: string; lo: { so_lo: string }[] | null }>(
      `select y.id, c.id as chung_tu_id, c.ma, c.thoi_gian, h.ma as ma_hang, h.ten, h.theo_doi, y.so_luong - y.so_da_tra as so_luong, y.ten_don_vi, y.bao_hanh, y.bao_tri, k.id as khach_id, k.ma as khach_ma, k.ten as khach, k.sdt, ${HAN}::text as het_bao_hanh, ${HAN} - ${NAY} as con_ngay, ${BT}::text as bao_tri_toi,
        (select count(*)::int from sua_chua w where w.dong_id = y.id and w.trang_thai <> 'huy') as so_lan_sua,
        (select json_agg(json_build_object('id', o.id, 'so_lo', o.so_lo) order by o.so_lo) from (select z.lo_id from the_lo z where z.dong_id = ${DONG_VA_TRA('y.id')} group by 1 having sum(z.so_luong) < 0) z join lo_hang o on o.id = z.lo_id) as lo ${tu} order by c.thoi_gian desc, y.thu_tu ${trang(c)}`,
      l.ts,
    );
    // Số lô thì cả trăm món chung một số, không phải số của đúng chiếc máy, nên không điền vào phiếu sửa.
    const coSerial = dong.map((d) => ({ ...d, serial: d.theo_doi === 'serial' ? (d.lo?.map((o) => o.so_lo).join(', ') ?? null) : null }));
    return c.json({
      dong: await xemKhach(x, coSerial, (d) => d.khach_id),
      tong_so: (await x.db.q<{ n: number }>(`select count(*)::int as n ${tu}`, l.ts))[0]!.n,
    });
  });

  app.get('/api/sua-chua', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_hanh.sua');
    const l = new Loc().them('s.chi_nhanh_id = ?', x.cn);
    locNgay(l, c, 's.tao_luc');
    if (c.req.query('trang_thai')) l.them('s.trang_thai = any(?::text[])', c.req.query('trang_thai')!.split(','));
    if (c.req.query('qua_hen')) l.them(SUA_TRE);
    // Đứng ở khách, hóa đơn, món đã bán, hàng hóa hay thợ sửa đều hỏi được phiếu sửa của mình.
    for (const [o, sql] of Object.entries(LOC_SUA)) if (c.req.query(o)) l.them(sql, zId.parse(c.req.query(o)));
    const q = boDau(c.req.query('q') ?? '');
    if (q)
      l.them(
        'lower(s.ma) like all (?::text[]) or s.ten_hang ilike ? or lower(s.serial) like all (?::text[]) or k.ten_tim like all (?::text[])',
        tuTim(q),
        `%${c.req.query('q')}%`,
        tuTim(q),
        tuTim(q),
      );
    const dong = await x.db.q<PhieuSua>(`select ${COT_SUA} ${TU_SUA} ${l.sql} order by s.tao_luc desc, s.ma ${trang(c)}`, l.ts);
    return c.json({
      dong: await xemKhach(x, dong, (d) => d.doi_tac_id),
      tong_so: (await x.db.q<{ n: number }>(`select count(*)::int as n ${TU_SUA} ${l.sql}`, l.ts))[0]!.n,
    });
  });
  /** Một phiếu sửa kèm phụ tùng đã xuất kho và những lần sửa khác của đúng món này. */
  app.get('/api/sua-chua/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_hanh.sua');
    const id = zId.parse(c.req.param('id'));
    const [s] = await x.db.q<PhieuSua & { nguoi_tao: string }>(
      `select ${COT_SUA}, ${tenNguoi('s.nguoi_tao_id')} as nguoi_tao ${TU_SUA} where s.id = $1 and s.chi_nhanh_id = $2`,
      [id, x.cn],
    );
    if (!s) throw new Loi(404, 'Không thấy phiếu sửa chữa này');
    const phuTung = await x.db.q<PhuTung & { gia_von: number }>(
      `select y.id, w.id as chung_tu_id, w.ma, w.thoi_gian, y.hang_hoa_id, h.ma as ma_hang, h.ten, y.ten_don_vi as don_vi, y.so_luong, round(y.so_luong * v.gia_ban)::bigint as tien_ban, round(y.gia_tri_von)::bigint as gia_von
         from chung_tu w join chung_tu_dong y on y.chung_tu_id = w.id join hang_hoa h on h.id = y.hang_hoa_id join don_vi_tinh v on v.id = y.don_vi_id
        where w.sua_chua_id = $1 and w.trang_thai = 'hoan_thanh' order by w.thoi_gian, w.ma, y.thu_tu`,
      [id],
    );
    const lanKhac = await x.db.q<PhieuSuaDayDu['lan_khac'][number]>(
      `select o.id, o.ma, o.tao_luc, o.trang_thai, o.tinh_trang, o.ket_qua from sua_chua o where o.chi_nhanh_id = $2 and o.id <> $1 and (o.dong_id = $3 or ($4 <> '' and lower(o.serial) = lower($4))) order by o.tao_luc desc limit 50`,
      [id, x.cn, s.dong_id, s.serial],
    );
    // Chỉ chỉ ra máy đã đi qua chi nhánh người xem làm việc, vì lịch sử của số máy khác thì họ không mở được.
    const lo = await x.db.q<PhieuSuaDayDu['lo'][number]>(
      `select o.id, o.so_lo from sua_chua s left join chung_tu_dong y on y.id = s.dong_id join lo_hang o on ${MAY_SUA}
        where s.id = $1 and exists (select 1 from the_lo z where z.lo_id = o.id and z.chi_nhanh_id = any($2::uuid[])) order by o.so_lo limit 50`,
      [id, x.nd.chiNhanh.map((n) => n.id)],
    );
    const cong = (k: 'tien_ban' | 'gia_von') => phuTung.reduce((a, d) => a + d[k], 0);
    const von = co(x, 'gia_von.xem');
    const kq: PhieuSuaDayDu = {
      ...(await xemKhach(x, [s], (d) => d.doi_tac_id))[0]!,
      phu_tung: von ? phuTung : phuTung.map(({ gia_von: _, ...d }) => d),
      tien_phu_tung: cong('tien_ban'),
      ...(von ? { von_phu_tung: cong('gia_von') } : {}),
      lan_khac: lanKhac,
      lo,
    };
    return c.json(kq);
  });
  const zSc = z.object({
    doi_tac_id: zId.nullish(),
    dong_id: zId.nullish(),
    ten_hang: z.string().trim().min(1, 'Chưa nhập tên máy, tên hàng').max(300),
    serial: chu,
    tinh_trang: z.string().trim().min(1, 'Chưa ghi tình trạng hỏng').max(1000),
    ket_qua: chu,
    trong_bao_hanh: z.boolean().default(false),
    ky_thuat_id: zId.nullish(),
    hen_tra: z.iso.date().nullish(),
    phi: zTien.default(0),
  });
  const kiem = async (t: Tx, x: NguCanh, b: z.infer<typeof zSc>, cu?: BangSua) => {
    await nguoiLam(t, x, b.ky_thuat_id, cu?.ky_thuat_id, 'thợ sửa');
    if (b.doi_tac_id && !(await t.q(`select 1 from doi_tac where id = $1 and loai = 'khach' and chi_nhanh_id = $2`, [b.doi_tac_id, x.cn])).length)
      throw new Loi(400, 'Khách này không có hoặc không thuộc chi nhánh này. Hãy chọn lại');
    if (
      b.dong_id &&
      !(await t.q('select 1 from chung_tu_dong y join chung_tu c on c.id = y.chung_tu_id where y.id = $1 and c.chi_nhanh_id = $2', [b.dong_id, x.cn]))
        .length
    )
      throw new Loi(400, 'Phiếu bảo hành không thuộc chi nhánh này');
  };
  const cot = (b: z.infer<typeof zSc>) => ({
    doi_tac_id: b.doi_tac_id ?? null,
    dong_id: b.dong_id ?? null,
    ten_hang: b.ten_hang,
    serial: b.serial,
    tinh_trang: b.tinh_trang,
    ket_qua: b.ket_qua,
    trong_bao_hanh: b.trong_bao_hanh,
    ky_thuat_id: b.ky_thuat_id ?? null,
    hen_tra: b.hen_tra ?? null,
    phi: b.phi,
  });
  app.post('/api/sua-chua', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_hanh.sua');
    const b = await body(c, zSc);
    return c.json(
      await motLan(x, async (t) => {
        await kiem(t, x, b);
        const o = { ma: await layMa(t, 'SC'), chi_nhanh_id: x.cn, nguoi_tao_id: x.nd.id, ...cot(b) };
        const k = Object.keys(o);
        const [r] = await t.q<{ id: string; ma: string }>(
          `insert into sua_chua (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id, ma`,
          Object.values(o),
        );
        await nhatKy(t, x, 'bao_hanh', `Nhận sửa ${o.ma}: ${b.ten_hang}`);
        return r!;
      }),
    );
  });
  /** Hủy phiếu sửa mà phụ tùng đã rời kho thì hàng đi đâu không ai biết, nên phải cho hàng về kho trước. */
  const soatPhuTung = async (t: Tx, id: string) => {
    const xuat = await t.q<{ ma: string }>(`select ma from chung_tu where sua_chua_id = $1 and trang_thai = 'hoan_thanh' order by ma`, [id]);
    if (xuat.length)
      throw vuong(`Phụ tùng đã xuất cho phiếu này ở ${xuat.map((w) => w.ma).join(', ')}. Hãy hủy phiếu xuất đó để hàng về kho rồi mới hủy phiếu sửa`);
  };
  const khoa = async (t: Tx, x: NguCanh, id: string) => {
    const [s] = await t.q<BangSua>('select * from sua_chua where id = $1 for update', [zId.parse(id)]);
    if (!s || s.chi_nhanh_id !== x.cn) throw new Loi(404, 'Không thấy phiếu sửa chữa này');
    return s;
  };
  app.put('/api/sua-chua/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_hanh.sua');
    const b = await body(c, zSc);
    await motLan(x, async (t) => {
      const s = await khoa(t, x, c.req.param('id'));
      if (['da_tra', 'huy'].includes(s.trang_thai)) throw vuong(`Phiếu ${s.ma} đã kết thúc nên không sửa được`);
      await kiem(t, x, b, s);
      const o = cot(b);
      await t.q(
        `update sua_chua set ${Object.keys(o)
          .map((k, i) => `${k} = $${i + 2}`)
          .join(', ')} where id = $1`,
        [s.id, ...Object.values(o)],
      );
      await nhatKy(t, x, 'bao_hanh', `Sửa phiếu ${s.ma}`);
    });
    return c.json({ ok: true });
  });
  /** Trả khách có phí thì thu tiền, thiếu thì ghi nợ; mở lại thì hủy cả hai. */
  app.post('/api/sua-chua/:id/trang-thai', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_hanh.sua');
    const b = await body(c, zDoi);
    return c.json(
      await motLan(x, async (t) => {
        const s = await khoa(t, x, c.req.param('id'));
        if (s.trang_thai === b.trang_thai) return { ma_phieu: null };
        soatPhi(s, b);
        if (b.trang_thai === 'huy') await soatPhuTung(t, s.id);
        if (s.trang_thai === 'da_tra') await hoanTienSua(t, x, s);
        const { phieu, cau } = b.trang_thai === 'da_tra' && s.phi ? await thuTienSua(t, x, s, b) : { phieu: null, cau: '' };
        await t.q('update sua_chua set trang_thai = $2, phieu_id = $3 where id = $1', [s.id, b.trang_thai, phieu?.id ?? null]);
        await nhatKy(t, x, 'bao_hanh', `Phiếu sửa chữa ${s.ma}: ${TRANG_THAI[s.trang_thai]} thành ${TRANG_THAI[b.trang_thai]}${cau}`);
        return { ma_phieu: phieu?.ma ?? null };
      }),
    );
  });
}
