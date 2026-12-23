import type { Hono } from 'hono';
import { z } from 'zod';
import type { Quyen } from '../../shared/quyen.ts';
import { boDau } from '../../shared/tinh.ts';
import { zTien } from '../chung-tu.ts';
import type { BangDoiTac, BangQuy, Tx } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, cheSdt, co, motLan, type NguCanh, nhatKy, tien } from '../ngu-canh.ts';
import { conUng, daoQuy, ghiNo, ghiQuy, layMa } from '../so-cai.ts';
import { xemKhach } from '../xem-khach.ts';
import { doiSoKhach } from '../zalo.ts';
import { body, Loc, locNgay, sapXep, trang, tuTim, zId } from './chung.ts';

const zLoai = z.enum(['khach', 'ncc', 'giao_hang']);
const TEN_LOAI = { khach: 'khách hàng', ncc: 'nhà cung cấp', giao_hang: 'đối tác giao hàng' };
const MA_LOAI = { khach: 'KH', ncc: 'NCC', giao_hang: 'GH' };
const chu = z.string().trim().max(300).default('');
const zDt = z.object({
  loai: zLoai,
  ma: z.string().trim().max(40).default(''),
  ten: z.string().trim().min(1, 'Chưa nhập tên').max(200),
  sdt: z
    .string()
    .trim()
    .max(20)
    .regex(/^[0-9+ .-]*$/, 'Số điện thoại chỉ gồm số')
    .default('')
    .transform((s) => s.replace(/[ .-]/g, '')),
  dia_chi: chu,
  email: chu,
  ma_so_thue: chu,
  nhom: chu,
  ghi_chu: chu,
  no_toi_da: zTien.default(0),
});
const zPt = z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat');

const quyenSua = (loai: string): Quyen => (loai === 'khach' ? 'khach.sua' : loai === 'ncc' ? 'ncc.sua' : 'giao_hang.sua');
const quyenNo = (loai: string): Quyen => (loai === 'khach' ? 'khach.no' : loai === 'ncc' ? 'ncc.sua' : 'giao_hang.sua');
function canXem(x: NguCanh, loai: string) {
  const du: Quyen[] =
    loai === 'khach' ? ['khach.sua', 'khach.no', 'ban.tao'] : loai === 'ncc' ? ['ncc.sua', 'nhap.tao'] : ['giao_hang.sua', 'ban.tao'];
  if (!du.some((q) => co(x, q))) throw new Loi(403, 'Bạn không có quyền xem danh sách này');
}

/** Hồ sơ gửi ra màn hình: che số điện thoại, và bỏ cột dùng để tìm vì trong đó có cả số điện thoại đầy đủ. */
const hoSo = async (x: NguCanh, ds: BangDoiTac[]) => {
  const bo = ds.map(({ ten_tim: _tim, ...d }) => d);
  // Nhà cung cấp, bên giao hàng không tính vào mức xem khách mỗi ngày.
  return bo[0]?.loai === 'khach' ? xemKhach(x, bo, (d) => d.id) : bo.map((d) => ({ ...d, sdt: cheSdt(x, d.sdt) }));
};

async function khoaDoiTac(t: Tx, x: NguCanh, id: string) {
  const [d] = await t.q<BangDoiTac>('select * from doi_tac where id = $1 for update', [id]);
  if (!d || d.chi_nhanh_id !== x.cn) throw new Loi(404, 'Không thấy đối tác ở chi nhánh này');
  return d;
}

/** Gõ tên nhóm mới ở form khách thì tạo luôn nhóm. */
const themNhom = (t: Tx, b: { loai: string; nhom: string }) =>
  b.loai === 'khach' && b.nhom ? t.q('insert into nhom_khach (ten) values ($1) on conflict do nothing', [b.nhom]) : undefined;

/** Nhóm có giảm giá hoặc bảng giá riêng thì xếp khách vào nhóm cũng là cho giảm giá. */
async function canXepNhom(t: Tx, x: NguCanh, b: { loai: string; nhom: string }) {
  if (b.loai !== 'khach' || !b.nhom || co(x, 'ban.giam_gia')) return;
  if ((await t.q('select 1 from nhom_khach where ten = $1 and (giam > 0 or bang_gia_id is not null)', [b.nhom])).length)
    throw new Loi(403, `Nhóm ${b.nhom} được giảm giá. Cần người có quyền giảm giá xếp khách vào nhóm này`);
}

/**
 * Hủy phiếu thì trả lại đúng số đã ghi vào sổ nợ (bên giao hàng có thể ghi ngược dấu), kể cả phần chiết khấu cho cùng lúc.
 * Dòng chiết khấu nối với phiếu bằng mã phiếu; lúc trả lại vẫn ghi là chiết khấu để báo cáo kết quả kinh doanh trừ đúng dòng.
 */
async function traLaiNo(t: Tx, p: BangQuy, huy: { id: string; ma: string }) {
  const [n] = await t.q<{ tien: number; chiet_khau: number }>(
    `select coalesce(sum(so_tien) filter (where phieu_id = $1), 0)::bigint as tien, coalesce(sum(so_tien) filter (where loai = 'chiet_khau' and ma = $2), 0)::bigint as chiet_khau
      from so_no where doi_tac_id = $3`,
    [p.id, p.ma, p.doi_tac_id],
  );
  const chung = { doiTac: p.doi_tac_id!, ma: huy.ma, ghiChu: `Hủy ${p.ma}` };
  await ghiNo(t, { ...chung, loai: 'huy', soTien: -n!.tien, phieu: huy.id });
  await ghiNo(t, { ...chung, loai: 'chiet_khau', soTien: -n!.chiet_khau });
}

/** Bên giao hàng: số dương là mình trả phí, số âm là họ nộp tiền thu hộ. */
const quyetToanGiao = (
  x: NguCanh,
  id: string,
  b: {
    khoa_lap: string;
    so_tien: number;
    chiet_khau: number;
    phuong_thuc: string;
    tai_khoan_id?: string | null;
    ghi_chu: string;
    cho_quy_am: boolean;
  },
) =>
  motLan(x, async (t) => {
    can(x, 'quy.lap');
    const d = await khoaDoiTac(t, x, id);
    if (!b.so_tien) throw new Loi(400, 'Chưa nhập số tiền');
    const [cu] = await t.q<{ id: string; ma: string }>('select id, ma from phieu_quy where khoa_lap = $1', [b.khoa_lap]);
    if (cu) return { ...cu, no: d.no };
    if (b.chiet_khau) throw new Loi(400, 'Muốn giảm phí giao thì dùng Điều chỉnh');
    if (b.so_tien > Math.abs(d.no)) throw vuong(`Số tiền lớn hơn số cần quyết toán ${tien(Math.abs(d.no))}`);
    const chi = d.no > 0;
    const p = await ghiQuy(t, {
      khoaLap: b.khoa_lap,
      chiNhanh: x.cn,
      chieu: chi ? 'chi' : 'thu',
      soTien: b.so_tien,
      loai: chi ? 'tra_no' : 'thu_no',
      phuongThuc: b.phuong_thuc,
      taiKhoan: b.tai_khoan_id,
      doiTac: d.id,
      nguoi: d.ten,
      dienGiai: b.ghi_chu || (chi ? 'Trả phí giao hàng' : 'Nhận tiền thu hộ'),
      nguoiTao: x.nd.id,
      choQuyAm: b.cho_quy_am,
    });
    const soTien = chi ? -b.so_tien : b.so_tien;
    await ghiNo(t, { doiTac: d.id, loai: chi ? 'tra_no' : 'thu_no', soTien, phieu: p.id, ma: p.ma, ghiChu: b.ghi_chu });
    await nhatKy(t, x, 'cong_no', `${chi ? 'Trả phí giao hàng cho' : 'Nhận tiền thu hộ từ'} ${d.ma} ${tien(b.so_tien)}`);
    return { ...p, no: d.no + soTien };
  });

export function routeDoiTac(app: Hono<Bien>) {
  app.get('/api/doi-tac', async (c) => {
    const x = c.get('ctx');
    const loai = zLoai.parse(c.req.query('loai'));
    canXem(x, loai);
    const l = new Loc().them('d.loai = ? and d.chi_nhanh_id = ?', loai, x.cn);
    const q = boDau(c.req.query('q') ?? '');
    if (q) l.them('d.ten_tim like all (?::text[])', tuTim(q));
    if (c.req.query('no_tu')) l.them('d.no >= ?', z.coerce.number().int().parse(c.req.query('no_tu')));
    if (c.req.query('no_den')) l.them('d.no <= ?', z.coerce.number().int().parse(c.req.query('no_den')));
    if (c.req.query('nhom')) l.them('d.nhom = ?', c.req.query('nhom'));
    const tt = c.req.query('trang_thai') ?? 'dang_dung';
    if (tt !== 'tat_ca') l.them('d.hoat_dong = ?', tt === 'dang_dung');
    const ban = loai === 'khach' ? ['HD', 'TH'] : ['PN', 'TN'];
    const mua = `(select coalesce(sum(case when c.loai = '${ban[0]}' then c.tong else -c.tong end), 0)::bigint from chung_tu c where c.doi_tac_id = d.id and c.loai in ('${ban[0]}','${ban[1]}') and c.trang_thai = 'hoan_thanh')`;
    // Ô tìm ở quầy chỉ bày 10 người. Nếu chỉ xếp theo ngày tạo thì gõ đủ cả tên mà người cần tìm vẫn có thể bị khuất,
    // vì mã của nhiều người khác cũng chứa các chữ số đó. Người khớp đúng mã, số điện thoại, tên phải đứng đầu.
    const n = l.ts.length;
    const khop = q ? `(lower(d.ma) = $${n + 1} or d.sdt = $${n + 1}) desc, (d.ten_tim like $${n + 2}) desc, ` : '';
    const sx = sapXep(c, { ten: 'd.ten_tim', ma: 'd.ma', no: 'd.no', tong_mua: mua }, `${khop}d.tao_luc desc, d.id`);
    const tsKhop = q ? [q, `${q.replace(/[\\%_]/g, '\\$&')}%`] : [];
    const dong = await x.db.q<BangDoiTac>(
      `select d.*, n.giam as nhom_giam, n.bang_gia_id as nhom_bang_gia, ${mua} as tong_mua from doi_tac d left join nhom_khach n on d.loai = 'khach' and n.ten = d.nhom ${l.sql} ${sx} ${trang(c)}`,
      [...l.ts, ...tsKhop],
    );
    const [s] = await x.db.q<{ tong_so: number; no: number; tong_mua: number }>(
      `select count(*)::int as tong_so, coalesce(sum(d.no),0)::bigint as no, coalesce(sum(${mua}),0)::bigint as tong_mua from doi_tac d ${l.sql}`,
      l.ts,
    );
    return c.json({ dong: await hoSo(x, dong), tong_so: s!.tong_so, tong: { no: s!.no, tong_mua: s!.tong_mua } });
  });

  app.post('/api/doi-tac', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, zDt);
    can(x, quyenSua(b.loai));
    return c.json(
      await motLan(x, async (t) => {
        await canXepNhom(t, x, b);
        const ma = b.ma || (await layMa(t, MA_LOAI[b.loai]));
        const [d] = await t.q<BangDoiTac>(
          `insert into doi_tac (loai, chi_nhanh_id, ma, ten, ten_tim, sdt, dia_chi, email, ma_so_thue, nhom, ghi_chu, no_toi_da)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning *`,
          [b.loai, x.cn, ma, b.ten, boDau(`${b.ten} ${ma} ${b.sdt}`), b.sdt, b.dia_chi, b.email, b.ma_so_thue, b.nhom, b.ghi_chu, b.no_toi_da],
        );
        await themNhom(t, b);
        await nhatKy(t, x, 'doi_tac', `Thêm ${TEN_LOAI[b.loai]} ${ma}`);
        return d!;
      }),
    );
  });

  app.put('/api/doi-tac/:id', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, zDt.extend({ hoat_dong: z.boolean().default(true) }));
    can(x, quyenSua(b.loai));
    const hoiLai = await motLan(x, async (t) => {
      const d = await khoaDoiTac(t, x, zId.parse(c.req.param('id')));
      if (d.loai !== b.loai) throw new Loi(400, 'Sai loại đối tác');
      if (!b.hoat_dong && d.no !== 0) throw vuong('Còn công nợ nên chưa ngừng được');
      if (b.nhom !== d.nhom) await canXepNhom(t, x, b);
      if (b.no_toi_da !== d.no_toi_da && d.loai === 'khach')
        can(x, 'no.dieu_chinh', 'Bạn không có quyền đổi hạn mức nợ của khách. Hãy nhờ người quản lý');
      const ma = b.ma || d.ma;
      await t.q(
        'update doi_tac set ma=$2, ten=$3, ten_tim=$4, sdt=$5, dia_chi=$6, email=$7, ma_so_thue=$8, nhom=$9, ghi_chu=$10, hoat_dong=$11, no_toi_da=$12 where id=$1',
        [d.id, ma, b.ten, boDau(`${b.ten} ${ma} ${b.sdt}`), b.sdt, b.dia_chi, b.email, b.ma_so_thue, b.nhom, b.ghi_chu, b.hoat_dong, b.no_toi_da],
      );
      await themNhom(t, b);
      const hoi = await doiSoKhach(t, d.id, d.sdt, b.sdt);
      await nhatKy(t, x, 'doi_tac', `Sửa ${TEN_LOAI[b.loai]} ${ma}${hoi ? '. Đổi số điện thoại nên phải hỏi lại khách có nhận tin Zalo không' : ''}`);
      return hoi;
    });
    return c.json({ ok: true, hoi_lai_zalo: hoiLai });
  });

  app.delete('/api/doi-tac/:id', async (c) => {
    const x = c.get('ctx');
    await motLan(x, async (t) => {
      const d = await khoaDoiTac(t, x, zId.parse(c.req.param('id')));
      can(x, quyenSua(d.loai));
      const [r] = await t.q(
        'select 1 from chung_tu where doi_tac_id = $1 union all select 1 from so_no where doi_tac_id = $1 union all select 1 from phieu_quy where doi_tac_id = $1 limit 1',
        [d.id],
      );
      if (r) throw vuong('Đã có giao dịch nên không xóa được. Muốn ẩn đi thì bấm Sửa rồi bỏ chọn ô Đang giao dịch');
      await t.q('delete from doi_tac where id = $1', [d.id]);
      await nhatKy(t, x, 'doi_tac', `Xóa ${d.ma}`);
    });
    return c.json({ ok: true });
  });

  app.get('/api/doi-tac/:id/so-no', async (c) => {
    const x = c.get('ctx');
    const id = zId.parse(c.req.param('id'));
    const [d] = await x.db.q<BangDoiTac>('select * from doi_tac where id = $1 and chi_nhanh_id = $2', [id, x.cn]);
    if (!d) throw new Loi(404, 'Không thấy đối tác ở chi nhánh này');
    if (!co(x, quyenSua(d.loai))) can(x, quyenNo(d.loai));
    const dong = await x.db.q(
      `select s.*, p.ma as ma_phieu, p.da_huy from so_no s left join phieu_quy p on p.id = s.phieu_id where s.doi_tac_id = $1 order by s.stt desc ${trang(c)}`,
      [id],
    );
    const [n] = await x.db.q<{ n: number }>('select count(*)::int as n from so_no where doi_tac_id = $1', [id]);
    return c.json({ doi_tac: (await hoSo(x, [d]))[0], dong, tong_so: n!.n });
  });

  app.post('/api/doi-tac/:id/thanh-toan', async (c) => {
    const x = c.get('ctx');
    const b = await body(
      c,
      z.object({
        khoa_lap: zId,
        so_tien: zTien,
        chiet_khau: zTien.default(0),
        phuong_thuc: zPt,
        tai_khoan_id: zId.nullish(),
        ghi_chu: chu,
        cho_tra_truoc: z.boolean().default(false),
        cho_quy_am: z.boolean().default(false),
      }),
    );
    const loaiDt = (await x.db.q<{ loai: string }>('select loai from doi_tac where id = $1', [zId.parse(c.req.param('id'))]))[0]?.loai;
    x.khoaLenh = { khoa: b.khoa_lap, duong: `POST ${c.req.path}` };
    if (loaiDt === 'giao_hang') return c.json(await quyetToanGiao(x, c.req.param('id'), b));
    if (!b.so_tien && !b.chiet_khau) throw new Loi(400, 'Chưa nhập số tiền');
    return c.json(
      // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: một giao dịch gồm các bước kiểm rồi ghi nối tiếp; các nhánh là luật nghiệp vụ, tách ra sẽ phải chuyền cả chục biến
      await motLan(x, async (t) => {
        const d = await khoaDoiTac(t, x, zId.parse(c.req.param('id')));
        can(x, quyenNo(d.loai));
        if (b.chiet_khau) can(x, 'no.dieu_chinh', 'Bạn không có quyền giảm nợ cho khách. Hãy nhờ người quản lý');
        // Khóa lập gắn với phiếu quỹ, hoặc với dòng chiết khấu khi không thu tiền.
        const [cu] = await t.q<{ id: string; ma: string }>('select id, ma from phieu_quy where khoa_lap = $1', [b.khoa_lap]);
        if (cu) return { ...cu, no: d.no };
        if (b.chiet_khau > Math.max(d.no, 0)) throw vuong('Chiết khấu lớn hơn số nợ');
        if (b.so_tien + b.chiet_khau > d.no && !b.cho_tra_truoc)
          throw vuong(`Số tiền lớn hơn số nợ ${tien(Math.max(d.no, 0))}. Xác nhận nếu muốn ghi phần dư là trả trước`);
        let p: { id: string; ma: string } | undefined;
        const khach = d.loai === 'khach';
        if (b.so_tien) {
          p = await ghiQuy(t, {
            khoaLap: b.khoa_lap,
            chiNhanh: x.cn,
            chieu: khach ? 'thu' : 'chi',
            soTien: b.so_tien,
            loai: khach ? 'thu_no' : 'tra_no',
            phuongThuc: b.phuong_thuc,
            taiKhoan: b.tai_khoan_id,
            doiTac: d.id,
            nguoi: d.ten,
            dienGiai: b.ghi_chu || (khach ? 'Thu nợ khách' : 'Trả nợ nhà cung cấp'),
            nguoiTao: x.nd.id,
            choQuyAm: b.cho_quy_am,
          });
          await ghiNo(t, { doiTac: d.id, loai: khach ? 'thu_no' : 'tra_no', soTien: -b.so_tien, phieu: p.id, ma: p.ma, ghiChu: b.ghi_chu });
        }
        if (b.chiet_khau) await ghiNo(t, { doiTac: d.id, loai: 'chiet_khau', soTien: -b.chiet_khau, ma: p?.ma ?? 'Chiết khấu', ghiChu: b.ghi_chu });
        await nhatKy(
          t,
          x,
          'cong_no',
          `${khach ? 'Thu nợ' : 'Trả nợ'} ${d.ma} ${tien(b.so_tien)}${b.chiet_khau ? `, chiết khấu ${tien(b.chiet_khau)}` : ''}`,
        );
        return { id: p?.id, ma: p?.ma, no: d.no - b.so_tien - b.chiet_khau };
      }),
    );
  });

  app.post('/api/doi-tac/:id/dieu-chinh', async (c) => {
    const x = c.get('ctx');
    const b = await body(
      c,
      z.object({
        no_moi: z.number().int().min(-1e12).max(1e12),
        no_cu: z.number().int(),
        ghi_chu: z.string().trim().min(1, 'Phải ghi lý do điều chỉnh').max(300),
      }),
    );
    return c.json(
      await motLan(x, async (t) => {
        const d = await khoaDoiTac(t, x, zId.parse(c.req.param('id')));
        can(x, 'no.dieu_chinh');
        if (d.no !== b.no_cu) throw vuong('Công nợ vừa thay đổi. Hãy mở lại rồi điều chỉnh');
        await ghiNo(t, { doiTac: d.id, loai: 'dieu_chinh', soTien: b.no_moi - d.no, ma: 'Điều chỉnh', ghiChu: b.ghi_chu });
        await nhatKy(t, x, 'cong_no', `Điều chỉnh nợ ${d.ma} từ ${tien(d.no)} thành ${tien(b.no_moi)}: ${b.ghi_chu}`);
        return { no: b.no_moi };
      }),
    );
  });

  // ---------------------------------------------------------------- sổ quỹ

  app.get('/api/tai-khoan-quy', async (c) =>
    c.json(
      await c
        .get('ctx')
        .db.q(
          `select id, loai, ten, so_tai_khoan, ngan_hang, chu_tai_khoan, hoat_dong from tai_khoan_quy ${c.req.query('tat_ca') ? '' : 'where hoat_dong'} order by loai = 'tien_mat' desc, ten`,
        ),
    ),
  );
  const zTk = z.object({
    loai: z.enum(['ngan_hang', 'vi']),
    ten: z.string().trim().min(1, 'Chưa nhập tên tài khoản').max(100),
    so_tai_khoan: z
      .string()
      .trim()
      .max(30)
      .regex(/^[0-9A-Za-z]*$/, 'Số tài khoản chỉ gồm chữ và số')
      .default(''),
    ngan_hang: z
      .string()
      .regex(/^(\d{6})?$/, 'Mã ngân hàng gồm 6 số')
      .default(''),
    chu_tai_khoan: chu,
    hoat_dong: z.boolean().default(true),
  });
  app.post('/api/tai-khoan-quy', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zTk);
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('insert into tai_khoan_quy (loai, ten, so_tai_khoan, ngan_hang, chu_tai_khoan) values ($1,$2,$3,$4,$5) returning *', [
          b.loai,
          b.ten,
          b.so_tai_khoan,
          b.ngan_hang,
          b.chu_tai_khoan,
        ]);
        await nhatKy(t, x, 'thiet_lap', `Thêm tài khoản ${b.ten}`);
        return r;
      }),
    );
  });
  app.put('/api/tai-khoan-quy/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zTk);
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q(
          `update tai_khoan_quy set ten=$2, so_tai_khoan=$3, ngan_hang=$4, chu_tai_khoan=$5, hoat_dong=$6 where id=$1 and loai=$7 returning id`,
          [zId.parse(c.req.param('id')), b.ten, b.so_tai_khoan, b.ngan_hang, b.chu_tai_khoan, b.hoat_dong, b.loai],
        );
        if (!r) throw new Loi(404, 'Không thấy tài khoản này');
        await nhatKy(t, x, 'thiet_lap', `Sửa tài khoản ${b.ten}, số ${b.so_tai_khoan}${b.hoat_dong ? '' : ', đã ngừng'}`);
        return r;
      }),
    );
  });
  app.delete('/api/tai-khoan-quy/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q(`delete from tai_khoan_quy where id = $1 and loai <> 'tien_mat' returning ten`, [zId.parse(c.req.param('id'))]);
        if (!r) throw new Loi(404, 'Không thấy tài khoản này');
        await nhatKy(t, x, 'thiet_lap', `Xóa tài khoản ${r.ten}`);
        return { ok: true };
      }),
    );
  });

  // ---------------------------------------------------------------- nhóm khách
  app.get('/api/nhom-khach', async (c) =>
    c.json(
      await c
        .get('ctx')
        .db.q(
          `select n.*, b.ten as bang_gia, (select count(*)::int from doi_tac d where d.loai = 'khach' and d.nhom = n.ten and d.chi_nhanh_id = $1) as so_khach from nhom_khach n left join bang_gia b on b.id = n.bang_gia_id order by n.ten`,
          [c.get('ctx').cn],
        ),
    ),
  );
  const zNhom = z.object({
    ten: z.string().trim().min(1, 'Chưa nhập tên nhóm').max(100),
    giam: z.coerce.number().min(0).max(100).default(0),
    bang_gia_id: zId.nullish(),
    mua_tu: zTien.default(0),
    ghi_chu: chu,
  });
  app.post('/api/nhom-khach', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(c, zNhom);
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('insert into nhom_khach (ten, giam, bang_gia_id, mua_tu, ghi_chu) values ($1,$2,$3,$4,$5) returning id', [
          b.ten,
          b.giam,
          b.bang_gia_id ?? null,
          b.mua_tu,
          b.ghi_chu,
        ]);
        await nhatKy(t, x, 'doi_tac', `Thêm nhóm khách ${b.ten}, giảm ${b.giam}%`);
        return r;
      }),
    );
  });
  app.put('/api/nhom-khach/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(c, zNhom);
    await motLan(x, async (t) => {
      const [cu] = await t.q('select ten from nhom_khach where id = $1 for update', [zId.parse(c.req.param('id'))]);
      if (!cu) throw new Loi(404, 'Không thấy nhóm này');
      await t.q('update nhom_khach set ten=$2, giam=$3, bang_gia_id=$4, mua_tu=$5, ghi_chu=$6 where id=$1', [
        c.req.param('id'),
        b.ten,
        b.giam,
        b.bang_gia_id ?? null,
        b.mua_tu,
        b.ghi_chu,
      ]);
      if (cu.ten !== b.ten) await t.q(`update doi_tac set nhom = $2 where loai = 'khach' and nhom = $1`, [cu.ten, b.ten]);
      await nhatKy(t, x, 'doi_tac', `Sửa nhóm khách ${b.ten}, giảm ${b.giam}%`);
    });
    return c.json({ ok: true });
  });
  app.delete('/api/nhom-khach/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    await motLan(x, async (t) => {
      const [r] = await t.q('delete from nhom_khach where id = $1 returning ten', [zId.parse(c.req.param('id'))]);
      if (!r) throw new Loi(404, 'Không thấy nhóm này');
      await t.q(`update doi_tac set nhom = '' where loai = 'khach' and nhom = $1`, [r.ten]);
      await nhatKy(t, x, 'doi_tac', `Xóa nhóm khách ${r.ten}`);
    });
    return c.json({ ok: true });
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
    const [s] = await x.db.q<{ thu: number; chi: number }>(
      `select coalesce(sum(p.so_tien) filter (where p.chieu='thu'),0)::bigint as thu, coalesce(sum(p.so_tien) filter (where p.chieu='chi'),0)::bigint as chi ${tu} ${l.sql}`,
      l.ts,
    );
    let dau = 0;
    if (c.req.query('tu')) {
      const t = nen().them(`p.thoi_gian < (?::date)::timestamp at time zone 'Asia/Ho_Chi_Minh'`, z.iso.date().parse(c.req.query('tu')));
      dau = (
        await x.db.q<{ n: number }>(
          `select coalesce(sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end),0)::bigint as n ${tu} ${t.sql}`,
          t.ts,
        )
      )[0]!.n;
    }
    if (c.req.query('chieu')) l.them('p.chieu = ?', c.req.query('chieu'));
    const q = boDau(c.req.query('q') ?? '');
    if (q) l.them('p.tim like all (?::text[])', tuTim(q));
    const dong = await x.db.q<{ tim: string }>(
      `select p.*, k.ten as tai_khoan, n.ten as nguoi_tao, c.ma as ma_chung_tu ${tu} join nguoi_dung n on n.id = p.nguoi_tao_id left join chung_tu c on c.id = p.chung_tu_id ${l.sql} order by p.thoi_gian desc, p.ma desc ${trang(c)}`,
      l.ts,
    );
    const [n] = await x.db.q<{ n: number }>(`select count(*)::int as n ${tu} ${l.sql}`, l.ts);
    return c.json({
      dong: dong.map(({ tim: _, ...d }) => d),
      tong_so: n!.n,
      tong: { dau_ky: dau, thu: s!.thu, chi: s!.chi, ton: dau + s!.thu - s!.chi },
    });
  });

  app.post('/api/so-quy', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const b = await body(
      c,
      z.object({
        khoa_lap: zId,
        chieu: z.enum(['thu', 'chi']),
        so_tien: zTien.min(1, 'Số tiền phải lớn hơn 0'),
        phuong_thuc: zPt,
        tai_khoan_id: zId.nullish(),
        dien_giai: z.string().trim().min(1, 'Chưa ghi nội dung thu chi').max(300),
        nguoi: chu,
        hach_toan: z.boolean().default(true),
        cho_quy_am: z.boolean().default(false),
      }),
    );
    x.khoaLenh = { khoa: b.khoa_lap, duong: 'POST /api/so-quy' };
    return c.json(
      await motLan(x, async (t) => {
        await t.q('select pg_advisory_xact_lock(hashtextextended($1, 0))', [b.khoa_lap]);
        const [cu] = await t.q<{ id: string; ma: string }>('select id, ma from phieu_quy where khoa_lap = $1', [b.khoa_lap]);
        if (cu) return cu;
        const p = await ghiQuy(t, {
          khoaLap: b.khoa_lap,
          chiNhanh: x.cn,
          chieu: b.chieu,
          soTien: b.so_tien,
          loai: 'khac',
          phuongThuc: b.phuong_thuc,
          taiKhoan: b.tai_khoan_id,
          dienGiai: b.dien_giai,
          nguoi: b.nguoi,
          hachToan: b.hach_toan,
          nguoiTao: x.nd.id,
          choQuyAm: b.cho_quy_am,
        });
        await nhatKy(t, x, 'so_quy', `Lập phiếu ${b.chieu} ${p.ma}, ${tien(b.so_tien)}: ${b.dien_giai}`);
        return p;
      }),
    );
  });

  app.post('/api/so-quy/:id/huy', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    return c.json(
      await motLan(x, async (t) => {
        const [p] = await t.q<BangQuy>('select * from phieu_quy where id = $1 for update', [zId.parse(c.req.param('id'))]);
        if (!p || p.chi_nhanh_id !== x.cn) throw new Loi(404, 'Không thấy phiếu ở chi nhánh này');
        if (p.chung_tu_id) throw vuong('Phiếu này sinh ra từ chứng từ. Hãy hủy chứng từ đó');
        if (p.dao_cua_id) throw vuong('Đây là phiếu hủy, không hủy tiếp được');
        if (p.nguoi_tao_id !== x.nd.id || p.loai !== 'khac') can(x, 'chung_tu.huy', 'Bạn không có quyền hủy phiếu này');
        if (p.loai === 'tam_ung' && (await conUng(t, p.nhan_vien_id!, p.chi_nhanh_id)) < p.so_tien)
          throw vuong('Bảng lương đã chốt có trừ khoản ứng này. Bỏ chốt lương trước');
        if (p.loai === 'sua_chua') throw vuong('Phiếu này sinh ra từ phiếu sửa chữa. Hãy mở lại phiếu sửa chữa đó');
        if (p.doi_tac_id) await t.q('select 1 from doi_tac where id = $1 for update', [p.doi_tac_id]);
        const m = await daoQuy(t, p, x.nd.id);
        if (p.loai === 'thu_no' || p.loai === 'tra_no') await traLaiNo(t, p, m);
        await nhatKy(t, x, 'so_quy', `Hủy phiếu ${p.ma}, ${tien(p.so_tien)}`);
        return m;
      }),
    );
  });
}
