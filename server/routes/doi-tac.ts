import type { Hono } from 'hono';
import { z } from 'zod';
import type { Quyen } from '../../shared/quyen.ts';
import { boDau } from '../../shared/tinh.ts';
import { zTien } from '../chung-tu.ts';
import type { Tx } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { can, co, nhatKy, tien, type Bien, type NguCanh } from '../ngu-canh.ts';
import { daoQuy, ghiNo, ghiQuy, layMa } from '../so-cai.ts';
import { body, Loc, locNgay, sapXep, trang, tuTim, zId } from './chung.ts';

const zLoai = z.enum(['khach', 'ncc']);
const chu = z.string().trim().max(300).default('');
const zDt = z.object({
  loai: zLoai, ma: z.string().trim().max(40).default(''), ten: z.string().trim().min(1, 'Chưa nhập tên').max(200),
  sdt: z.string().trim().max(20).regex(/^[0-9+ .-]*$/, 'Số điện thoại chỉ gồm số').default('').transform((s) => s.replace(/[ .-]/g, '')),
  dia_chi: chu, email: chu, ma_so_thue: chu, nhom: chu, ghi_chu: chu,
});
const zPt = z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat');

const quyenSua = (loai: string): Quyen => (loai === 'khach' ? 'khach.sua' : 'ncc.sua');
const quyenNo = (loai: string): Quyen => (loai === 'khach' ? 'khach.no' : 'ncc.sua');
function canXem(x: NguCanh, loai: string) {
  const du: Quyen[] = loai === 'khach' ? ['khach.sua', 'khach.no', 'ban.tao'] : ['ncc.sua', 'nhap.tao'];
  if (!du.some((q) => co(x, q))) throw new Loi(403, 'Bạn không có quyền xem danh sách này');
}

async function khoaDoiTac(t: Tx, x: NguCanh, id: string) {
  const [d] = await t.q('select * from doi_tac where id = $1 for update', [id]);
  if (!d || d.chi_nhanh_id !== x.cn) throw new Loi(404, 'Không thấy đối tác ở chi nhánh này');
  return d;
}

export function routeDoiTac(app: Hono<Bien>) {
  app.get('/api/doi-tac', async (c) => {
    const x = c.get('ctx');
    const loai = zLoai.parse(c.req.query('loai'));
    canXem(x, loai);
    const l = new Loc().them('d.loai = ? and d.chi_nhanh_id = ?', loai, x.cn);
    const q = boDau(c.req.query('q') ?? '');
    if (q) l.them('d.ten_tim like all (?::text[])', tuTim(q));
    if (c.req.query('no_tu')) l.them('d.no >= ?', Number(c.req.query('no_tu')));
    if (c.req.query('no_den')) l.them('d.no <= ?', Number(c.req.query('no_den')));
    if (c.req.query('nhom')) l.them('d.nhom = ?', c.req.query('nhom'));
    const tt = c.req.query('trang_thai') ?? 'dang_dung';
    if (tt !== 'tat_ca') l.them('d.hoat_dong = ?', tt === 'dang_dung');
    const ban = loai === 'khach' ? ['HD', 'TH'] : ['PN', 'TN'];
    const mua = `(select coalesce(sum(case when c.loai = '${ban[0]}' then c.tong else -c.tong end), 0)::bigint from chung_tu c where c.doi_tac_id = d.id and c.loai in ('${ban[0]}','${ban[1]}') and c.trang_thai = 'hoan_thanh')`;
    const sx = sapXep(c, { ten: 'd.ten_tim', ma: 'd.ma', no: 'd.no', tong_mua: mua }, 'd.tao_luc desc, d.id');
    const dong = await x.db.q(`select d.*, ${mua} as tong_mua from doi_tac d ${l.sql} ${sx} ${trang(c)}`, l.ts);
    const [s] = await x.db.q(`select count(*)::int as tong_so, coalesce(sum(d.no),0)::bigint as no, coalesce(sum(${mua}),0)::bigint as tong_mua from doi_tac d ${l.sql}`, l.ts);
    return c.json({ dong, tong_so: s!.tong_so, tong: { no: s!.no, tong_mua: s!.tong_mua } });
  });

  app.post('/api/doi-tac', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, zDt);
    can(x, quyenSua(b.loai));
    return c.json(await x.db.tx(async (t) => {
      const ma = b.ma || (await layMa(t, b.loai === 'khach' ? 'KH' : 'NCC'));
      const [d] = await t.q(`insert into doi_tac (loai, chi_nhanh_id, ma, ten, ten_tim, sdt, dia_chi, email, ma_so_thue, nhom, ghi_chu)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`, [b.loai, x.cn, ma, b.ten, boDau(`${b.ten} ${ma} ${b.sdt}`), b.sdt, b.dia_chi, b.email, b.ma_so_thue, b.nhom, b.ghi_chu]);
      await nhatKy(t, x, 'doi_tac', `Thêm ${b.loai === 'khach' ? 'khách hàng' : 'nhà cung cấp'} ${ma} ${b.ten}`);
      return d!;
    }));
  });

  app.put('/api/doi-tac/:id', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, zDt.extend({ hoat_dong: z.boolean().default(true) }));
    can(x, quyenSua(b.loai));
    await x.db.tx(async (t) => {
      const d = await khoaDoiTac(t, x, zId.parse(c.req.param('id')));
      if (d.loai !== b.loai) throw new Loi(400, 'Sai loại đối tác');
      if (!b.hoat_dong && d.no !== 0) throw vuong('Còn công nợ nên chưa ngừng được');
      const ma = b.ma || d.ma;
      await t.q('update doi_tac set ma=$2, ten=$3, ten_tim=$4, sdt=$5, dia_chi=$6, email=$7, ma_so_thue=$8, nhom=$9, ghi_chu=$10, hoat_dong=$11 where id=$1',
        [d.id, ma, b.ten, boDau(`${b.ten} ${ma} ${b.sdt}`), b.sdt, b.dia_chi, b.email, b.ma_so_thue, b.nhom, b.ghi_chu, b.hoat_dong]);
      await nhatKy(t, x, 'doi_tac', `Sửa ${ma} ${b.ten}`);
    });
    return c.json({ ok: true });
  });

  app.delete('/api/doi-tac/:id', async (c) => {
    const x = c.get('ctx');
    await x.db.tx(async (t) => {
      const d = await khoaDoiTac(t, x, zId.parse(c.req.param('id')));
      can(x, quyenSua(d.loai));
      const [r] = await t.q('select 1 from chung_tu where doi_tac_id = $1 union all select 1 from so_no where doi_tac_id = $1 union all select 1 from phieu_quy where doi_tac_id = $1 limit 1', [d.id]);
      if (r) throw vuong('Đã có giao dịch nên không xóa được. Hãy chọn Ngừng theo dõi');
      await t.q('delete from doi_tac where id = $1', [d.id]);
      await nhatKy(t, x, 'doi_tac', `Xóa ${d.ma} ${d.ten}`);
    });
    return c.json({ ok: true });
  });

  app.get('/api/doi-tac/:id/so-no', async (c) => {
    const x = c.get('ctx');
    const id = zId.parse(c.req.param('id'));
    const [d] = await x.db.q('select * from doi_tac where id = $1 and chi_nhanh_id = $2', [id, x.cn]);
    if (!d) throw new Loi(404, 'Không thấy đối tác ở chi nhánh này');
    if (!co(x, quyenSua(d.loai))) can(x, quyenNo(d.loai));
    const dong = await x.db.q(`select s.*, p.ma as ma_phieu, p.da_huy from so_no s left join phieu_quy p on p.id = s.phieu_id where s.doi_tac_id = $1 order by s.stt desc ${trang(c)}`, [id]);
    const [n] = await x.db.q('select count(*)::int as n from so_no where doi_tac_id = $1', [id]);
    return c.json({ doi_tac: d, dong, tong_so: n!.n });
  });

  app.post('/api/doi-tac/:id/thanh-toan', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ khoa_lap: zId, so_tien: zTien, chiet_khau: zTien.default(0), phuong_thuc: zPt, tai_khoan_id: zId.nullish(), ghi_chu: chu, cho_tra_truoc: z.boolean().default(false) }));
    if (!b.so_tien && !b.chiet_khau) throw new Loi(400, 'Chưa nhập số tiền');
    return c.json(await x.db.tx(async (t) => {
      const d = await khoaDoiTac(t, x, zId.parse(c.req.param('id')));
      can(x, quyenNo(d.loai));
      // Khóa lập gắn với phiếu quỹ, hoặc với dòng chiết khấu khi không thu tiền.
      const [cu] = await t.q('select id, ma from phieu_quy where khoa_lap = $1', [b.khoa_lap]);
      if (cu) return { ...cu, no: d.no };
      if (b.chiet_khau > Math.max(d.no, 0)) throw vuong('Chiết khấu lớn hơn số nợ');
      if (b.so_tien + b.chiet_khau > d.no && !b.cho_tra_truoc) throw vuong(`Số tiền lớn hơn số nợ ${tien(Math.max(d.no, 0))}. Xác nhận nếu muốn ghi phần dư là trả trước`);
      let p: { id: string; ma: string } | undefined;
      const khach = d.loai === 'khach';
      if (b.so_tien) {
        p = await ghiQuy(t, { khoaLap: b.khoa_lap, chiNhanh: x.cn, chieu: khach ? 'thu' : 'chi', soTien: b.so_tien, loai: khach ? 'thu_no' : 'tra_no', phuongThuc: b.phuong_thuc, taiKhoan: b.tai_khoan_id, doiTac: d.id, nguoi: d.ten, dienGiai: b.ghi_chu || (khach ? 'Thu nợ khách' : 'Trả nợ nhà cung cấp'), nguoiTao: x.nd.id });
        await ghiNo(t, { doiTac: d.id, loai: khach ? 'thu_no' : 'tra_no', soTien: -b.so_tien, phieu: p.id, ma: p.ma, ghiChu: b.ghi_chu });
      }
      if (b.chiet_khau) await ghiNo(t, { doiTac: d.id, loai: 'chiet_khau', soTien: -b.chiet_khau, ma: p?.ma ?? 'Chiết khấu', ghiChu: b.ghi_chu });
      await nhatKy(t, x, 'cong_no', `${khach ? 'Thu nợ' : 'Trả nợ'} ${d.ten} ${tien(b.so_tien)}${b.chiet_khau ? `, chiết khấu ${tien(b.chiet_khau)}` : ''}`);
      return { id: p?.id, ma: p?.ma, no: d.no - b.so_tien - b.chiet_khau };
    }));
  });

  app.post('/api/doi-tac/:id/dieu-chinh', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ no_moi: z.number().int().min(-1e12).max(1e12), no_cu: z.number().int(), ghi_chu: z.string().trim().min(1, 'Phải ghi lý do điều chỉnh').max(300) }));
    return c.json(await x.db.tx(async (t) => {
      const d = await khoaDoiTac(t, x, zId.parse(c.req.param('id')));
      can(x, quyenNo(d.loai));
      if (d.no !== b.no_cu) throw vuong('Công nợ vừa thay đổi. Hãy mở lại rồi điều chỉnh');
      await ghiNo(t, { doiTac: d.id, loai: 'dieu_chinh', soTien: b.no_moi - d.no, ma: 'Điều chỉnh', ghiChu: b.ghi_chu });
      await nhatKy(t, x, 'cong_no', `Điều chỉnh nợ ${d.ten} từ ${tien(d.no)} thành ${tien(b.no_moi)}: ${b.ghi_chu}`);
      return { no: b.no_moi };
    }));
  });

  // ---------------------------------------------------------------- sổ quỹ

  app.get('/api/tai-khoan-quy', async (c) => c.json(await c.get('ctx').db.q(`select id, loai, ten, so_tai_khoan from tai_khoan_quy where hoat_dong order by loai = 'tien_mat' desc, ten`)));
  app.post('/api/tai-khoan-quy', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, z.object({ loai: z.enum(['ngan_hang', 'vi']), ten: z.string().trim().min(1, 'Chưa nhập tên tài khoản').max(100), so_tai_khoan: chu }));
    return c.json((await x.db.q('insert into tai_khoan_quy (loai, ten, so_tai_khoan) values ($1,$2,$3) returning *', [b.loai, b.ten, b.so_tai_khoan]))[0]);
  });

  app.get('/api/so-quy', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.xem');
    const nen = () => {
      const l = new Loc().them('p.chi_nhanh_id = ?', x.cn);
      const quy = c.req.query('quy');
      if (quy && quy !== 'tat_ca') l.them('k.loai = ?', quy);
      return l;
    };
    const l = nen();
    locNgay(l, c, 'p.thoi_gian');
    const tu = 'from phieu_quy p join tai_khoan_quy k on k.id = p.tai_khoan_id';
    const [s] = await x.db.q(`select coalesce(sum(p.so_tien) filter (where p.chieu='thu'),0)::bigint as thu, coalesce(sum(p.so_tien) filter (where p.chieu='chi'),0)::bigint as chi ${tu} ${l.sql}`, l.ts);
    let dau = 0;
    if (c.req.query('tu')) {
      const t = nen().them(`p.thoi_gian < (?::date)::timestamp at time zone 'Asia/Ho_Chi_Minh'`, z.iso.date().parse(c.req.query('tu')));
      dau = (await x.db.q(`select coalesce(sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end),0)::bigint as n ${tu} ${t.sql}`, t.ts))[0]!.n;
    }
    if (c.req.query('chieu')) l.them('p.chieu = ?', c.req.query('chieu'));
    const q = boDau(c.req.query('q') ?? '');
    if (q) l.them('lower(p.ma) like all (?::text[]) or lower(p.nguoi) like all (?::text[])', tuTim(q), tuTim((c.req.query('q') ?? '').toLowerCase().trim()));
    const dong = await x.db.q(`select p.*, k.ten as tai_khoan, n.ten as nguoi_tao, c.ma as ma_chung_tu ${tu} join nguoi_dung n on n.id = p.nguoi_tao_id left join chung_tu c on c.id = p.chung_tu_id ${l.sql} order by p.thoi_gian desc, p.ma desc ${trang(c)}`, l.ts);
    const [n] = await x.db.q(`select count(*)::int as n ${tu} ${l.sql}`, l.ts);
    return c.json({ dong, tong_so: n!.n, tong: { dau_ky: dau, thu: s!.thu, chi: s!.chi, ton: dau + s!.thu - s!.chi } });
  });

  app.post('/api/so-quy', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const b = await body(c, z.object({ khoa_lap: zId, chieu: z.enum(['thu', 'chi']), so_tien: zTien.min(1, 'Số tiền phải lớn hơn 0'), phuong_thuc: zPt, tai_khoan_id: zId.nullish(), dien_giai: z.string().trim().min(1, 'Chưa ghi nội dung thu chi').max(300), nguoi: chu, hach_toan: z.boolean().default(true) }));
    return c.json(await x.db.tx(async (t) => {
      await t.q('select pg_advisory_xact_lock(hashtextextended($1, 0))', [b.khoa_lap]);
      const [cu] = await t.q('select id, ma from phieu_quy where khoa_lap = $1', [b.khoa_lap]);
      if (cu) return cu;
      const p = await ghiQuy(t, { khoaLap: b.khoa_lap, chiNhanh: x.cn, chieu: b.chieu, soTien: b.so_tien, loai: 'khac', phuongThuc: b.phuong_thuc, taiKhoan: b.tai_khoan_id, dienGiai: b.dien_giai, nguoi: b.nguoi, hachToan: b.hach_toan, nguoiTao: x.nd.id });
      await nhatKy(t, x, 'so_quy', `Lập phiếu ${b.chieu} ${p.ma}, ${tien(b.so_tien)}: ${b.dien_giai}`);
      return p;
    }));
  });

  app.post('/api/so-quy/:id/huy', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    return c.json(await x.db.tx(async (t) => {
      const [p] = await t.q('select * from phieu_quy where id = $1 for update', [zId.parse(c.req.param('id'))]);
      if (!p || p.chi_nhanh_id !== x.cn) throw new Loi(404, 'Không thấy phiếu ở chi nhánh này');
      if (p.chung_tu_id) throw vuong('Phiếu này sinh ra từ chứng từ. Hãy hủy chứng từ đó');
      if (p.dao_cua_id) throw vuong('Đây là phiếu hủy, không hủy tiếp được');
      if (p.nguoi_tao_id !== x.nd.id || p.loai !== 'khac') can(x, 'chung_tu.huy', 'Bạn không có quyền hủy phiếu này');
      if (p.loai === 'tam_ung' && (await t.q(`select 1 from bang_luong where nguoi_dung_id = $1 and chi_nhanh_id = $2 and thang = date_trunc('month', $3::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date`, [p.nhan_vien_id, p.chi_nhanh_id, p.thoi_gian])).length) throw vuong('Lương tháng này đã chốt và đã trừ khoản ứng này. Bỏ chốt lương trước');
      if (p.doi_tac_id) await t.q('select 1 from doi_tac where id = $1 for update', [p.doi_tac_id]);
      const m = await daoQuy(t, p, x.nd.id);
      if (p.loai === 'thu_no' || p.loai === 'tra_no') await ghiNo(t, { doiTac: p.doi_tac_id, loai: 'huy', soTien: p.so_tien, phieu: m.id, ma: m.ma, ghiChu: `Hủy ${p.ma}` });
      await nhatKy(t, x, 'so_quy', `Hủy phiếu ${p.ma}, ${tien(p.so_tien)}`);
      return m;
    }));
  });
}
