// Sổ quỹ, tài khoản quỹ, danh mục loại thu chi, danh bạ người nộp nhận khác.
import type { Hono } from 'hono';
import { z } from 'zod';
import type { LoaiThuChi, NguoiNop, NguoiTim, PhieuQuyDayDu, PhieuQuyXem } from '../../shared/kieu.ts';
import type { Quyen } from '../../shared/quyen.ts';
import { boDau } from '../../shared/tinh.ts';
import { PHIEU_CUA_CA } from '../ca.ts';
import { zTien } from '../chung-tu.ts';
import { coDu } from '../dang-dung.ts';
import { LOC_SAO, themSao } from '../dau-sao.ts';
import type { Tx } from '../db.ts';
import { noiQuy } from '../lien-quan.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, co, motLan, type NguCanh, nhatKy, tien } from '../ngu-canh.ts';
import { ghiQuy, layMa } from '../so-cai.ts';
import {
  COT_NGUOI,
  cheNguoi,
  chuyenQuy,
  DOI_TUONG,
  duocHuyQuy,
  huyPhieuQuy,
  kiemLoai,
  kiemNguoi,
  kiemNguoiLam,
  NHOM_NGUOI,
  NOI_NGUOI,
  quyDaGhi,
  zChu,
  zChuyenQuy,
  zNguoi,
} from '../thu-chi.ts';
import { xemKhach } from '../xem-khach.ts';
import { body, type C, Loc, locNgay, sapXep, tenNguoi, trang, tuTim, zId } from './chung.ts';

const zPt = z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat');
const canMot = (x: NguCanh, ds: Quyen[]) => {
  if (!ds.some((q) => co(x, q))) throw new Loi(403, 'Bạn không có quyền làm việc này');
};

// ---------------------------------------------------------------- danh sách phiếu

const TU = `from phieu_quy p join tai_khoan_quy k on k.id = p.tai_khoan_id ${NOI_NGUOI('p')}`;
/** Tên người, tên loại, mã phiếu gốc chỉ để hiện nên tra riêng, không nối bảng (xem COT_TEN ở chung-tu.ts). */
const COT = `p.*, k.ten as tai_khoan, k.so_tai_khoan, ${tenNguoi('p.nguoi_tao_id')} as nguoi_tao, ${tenNguoi('coalesce(p.nguoi_lam_id, p.nguoi_tao_id)')} as nguoi_lam,
  (select l.ten from loai_thu_chi l where l.id = p.loai_thu_chi_id) as loai_thu_chi, (select c.ma from chung_tu c where c.id = p.chung_tu_id) as ma_chung_tu, ${NHOM_NGUOI} as nhom_nguoi, ${COT_NGUOI},
  (select string_agg(v.noi_dung, '; ' order by v.thoi_gian) from khop_tien e join tien_ve v on v.id = e.tien_ve_id where e.phieu_id = p.id and e.go_luc is null and v.noi_dung <> '') as noi_dung_ck
  ${TU}`;

const TRANG_THAI = { con: 'not p.da_huy and p.dao_cua_id is null', da_huy: 'p.da_huy', phieu_huy: 'p.dao_cua_id is not null' };
const zLoc = z.object({
  quy: z.enum(['tat_ca', 'tien_mat', 'ngan_hang', 'vi']).optional(),
  tai_khoan: zId.optional(),
  chieu: z.enum(['thu', 'chi']).optional(),
  /** Loại máy ghi (ban_hang, thu_no...) hoặc `tu:` kèm mã loại tự đặt. `khac` là phiếu lập tay chưa ghi loại. */
  loai: z
    .string()
    .regex(/^([a-z][a-z_]{0,19}|tu:[0-9a-f-]{36})$/)
    .optional(),
  trang_thai: z.enum(['con', 'da_huy', 'phieu_huy']).optional(),
  hach_toan: z.enum(['1', '0']).optional(),
  nguoi_tao: zId.optional(),
  nhan_vien: zId.optional(),
  /** Phiếu ghi cho đúng một khách, nhà cung cấp, bên giao, một người trong danh bạ, một hồ sơ nhân viên. */
  doi_tac: zId.optional(),
  nguoi_nop: zId.optional(),
  ho_so_nv: zId.optional(),
  /** Phiếu tiền mặt tính vào một ca bán hàng. */
  ca: zId.optional(),
  doi_tuong: z.enum(DOI_TUONG).optional(),
  /** Phiếu thu nợ, trả nợ: có làm đổi số nợ của khách, nhà cung cấp, bên giao. */
  cong_no: z.enum(['1', '0']).optional(),
});
type LocQuy = z.infer<typeof zLoc>;
/** Ô lọc để trống gửi lên là chuỗi rỗng, coi như không lọc. */
const docLoc = (c: C) => zLoc.parse(Object.fromEntries(Object.entries(c.req.query()).filter(([, v]) => v !== '')));

/** Phạm vi quỹ: chi nhánh, loại quỹ, tài khoản. Trong phạm vi này đầu kỳ + thu - chi = tồn. */
const phamVi = (x: NguCanh, b: LocQuy) => {
  const l = new Loc().them('p.chi_nhanh_id = ?', x.cn);
  if (b.quy && b.quy !== 'tat_ca') l.them('k.loai = ?', b.quy);
  if (b.tai_khoan) l.them('p.tai_khoan_id = ?', b.tai_khoan);
  return l;
};
function locLoai(l: Loc, loai: string) {
  if (loai.startsWith('tu:')) l.them('p.loai_thu_chi_id = ?', zId.parse(loai.slice(3)));
  else if (loai === 'khac') l.them(`p.loai = 'khac' and p.loai_thu_chi_id is null`);
  else l.them('p.loai = ?', loai);
}
/** Lọc hẹp trong phạm vi quỹ. Không dùng để tính tồn. */
function locHep(l: Loc, b: LocQuy, q: string) {
  if (b.chieu) l.them('p.chieu = ?', b.chieu);
  if (b.loai) locLoai(l, b.loai);
  if (b.trang_thai) l.them(TRANG_THAI[b.trang_thai]);
  if (b.hach_toan) l.them('p.hach_toan = ?', b.hach_toan === '1');
  if (b.nguoi_tao) l.them('p.nguoi_tao_id = ?', b.nguoi_tao);
  if (b.nhan_vien) l.them('coalesce(p.nguoi_lam_id, p.nguoi_tao_id) = ?', b.nhan_vien);
  if (b.doi_tac) l.them('p.doi_tac_id = ?', b.doi_tac);
  if (b.nguoi_nop) l.them('p.nguoi_nop_id = ?', b.nguoi_nop);
  if (b.ho_so_nv) l.them('p.nhan_vien_id = ?', b.ho_so_nv);
  if (b.ca) l.them(PHIEU_CUA_CA, b.ca);
  if (b.doi_tuong) l.them(`${NHOM_NGUOI} = ?`, b.doi_tuong);
  if (b.cong_no) l.them(`p.loai ${b.cong_no === '1' ? '' : 'not '}in ('thu_no','tra_no')`);
  if (q) l.them('p.tim like all (?::text[])', tuTim(q));
}

/** Tìm theo từng ô: chữ gõ vào ô nào chỉ dò đúng ô đó. */
const O_TIM: Record<string, string> = {
  tim_ma: 'lower(p.ma) like all (?::text[])',
  tim_ghi_chu: `bo_dau(p.dien_giai || ' ' || p.ghi_chu) like all (?::text[])`,
  tim_noi_dung_ck:
    'exists (select 1 from khop_tien e join tien_ve v on v.id = e.tien_ve_id where e.phieu_id = p.id and e.go_luc is null and bo_dau(v.noi_dung) like all (?::text[]))',
};
const THU_CHI = `coalesce(sum(p.so_tien) filter (where p.chieu='thu'),0)::bigint as thu, coalesce(sum(p.so_tien) filter (where p.chieu='chi'),0)::bigint as chi`;
async function danhSach(c: C) {
  const x = c.get('ctx');
  can(x, 'quy.xem');
  const b = docLoc(c);
  const l = phamVi(x, b);
  locNgay(l, c, 'p.thoi_gian');
  const [s] = await x.db.q<{ thu: number; chi: number }>(`select ${THU_CHI} ${TU} ${l.sql}`, l.ts);
  let dau = 0;
  if (c.req.query('tu')) {
    const t = phamVi(x, b).them(`p.thoi_gian < (?::date)::timestamp at time zone 'Asia/Ho_Chi_Minh'`, z.iso.date().parse(c.req.query('tu')));
    const [d] = await x.db.q<{ thu: number; chi: number }>(`select ${THU_CHI} ${TU} ${t.sql}`, t.ts);
    dau = d!.thu - d!.chi;
  }
  locHep(l, b, boDau(c.req.query('q') ?? ''));
  for (const [o, sql] of Object.entries(O_TIM)) {
    const q = tuTim(boDau(c.req.query(o) ?? ''));
    if (q.length) l.them(sql, q);
  }
  if (c.req.query('sao')) l.them(LOC_SAO('quy', 'p.id'), x.nd.id);
  const sx = sapXep(
    c,
    { ma: 'p.ma', thoi_gian: 'p.thoi_gian', so_tien: `case p.chieu when 'thu' then p.so_tien else -p.so_tien end` },
    'p.thoi_gian desc, p.ma desc',
  );
  const dong = await x.db.q<PhieuQuyXem & { tim: string }>(`select ${COT} ${l.sql} ${sx} ${trang(c)}`, l.ts);
  const [n] = await x.db.q<{ n: number; thu: number; chi: number }>(`select count(*)::int as n, ${THU_CHI} ${TU} ${l.sql}`, l.ts);
  return {
    dong: (await themSao(x.db, x, 'quy', dong)).map(({ tim: _, ...d }) => cheNguoi(x, d, d.nhom_nguoi)),
    tong_so: n!.n,
    // loc_thu, loc_chi: cộng đúng những dòng đang lọc. Bốn số đầu luôn là của cả quỹ trong kỳ.
    tong: { dau_ky: dau, thu: s!.thu, chi: s!.chi, ton: dau + s!.thu - s!.chi, loc_thu: n!.thu, loc_chi: n!.chi },
  };
}

async function motPhieu(x: NguCanh, id: string): Promise<PhieuQuyDayDu> {
  can(x, 'quy.xem');
  const [r] = await x.db.q<PhieuQuyDayDu & { tim: string }>(
    `select h.*, cn.ten as chi_nhanh, cn.dia_chi as chi_nhanh_dia_chi, cn.sdt as chi_nhanh_sdt,
       (select row_to_json(e) from (select g.id, g.ma, y.ten as tai_khoan from phieu_quy g join tai_khoan_quy y on y.id = g.tai_khoan_id where g.chuyen_tu_id = h.id or g.id = h.chuyen_tu_id limit 1) e) as cap
     from (select ${COT} where p.id = $1 and p.chi_nhanh_id = $2) h join chi_nhanh cn on cn.id = h.chi_nhanh_id`,
    [id, x.cn],
  );
  if (!r) throw new Loi(404, 'Không thấy phiếu ở chi nhánh này');
  const { tim: _, ...p } = { ...r, noi: await noiQuy(x, id), duoc_huy: duocHuyQuy(x, r) };
  const che = cheNguoi(x, p, p.nhom_nguoi);
  if (p.nhom_nguoi !== 'khach' || !p.doi_tac_id) return che;
  const [k] = await xemKhach(x, [{ id: p.doi_tac_id, sdt: p.sdt_nguoi }], (d) => d.id);
  return { ...che, sdt_nguoi: k!.sdt };
}

// ---------------------------------------------------------------- lập phiếu

const zPhieu = zNguoi.extend({
  khoa_lap: zId,
  chieu: z.enum(['thu', 'chi']),
  so_tien: zTien.min(1, 'Số tiền phải lớn hơn 0'),
  phuong_thuc: zPt,
  tai_khoan_id: zId.nullish(),
  dien_giai: z.string().trim().min(1, 'Chưa ghi nội dung thu chi').max(300),
  loai_thu_chi_id: zId.nullish(),
  ghi_chu: zChu,
  /** Không gửi thì theo loại thu chi; không có loại thì có tính. */
  hach_toan: z.boolean().optional(),
  cho_quy_am: z.boolean().default(false),
});
async function lapPhieu(t: Tx, x: NguCanh, b: z.infer<typeof zPhieu>) {
  const cu = await quyDaGhi(t, x, b.khoa_lap);
  if (cu) return cu;
  const nguoi = await kiemNguoi(t, x, b);
  const loai = b.loai_thu_chi_id ? await kiemLoai(t, b.loai_thu_chi_id, b.chieu) : null;
  const p = await ghiQuy(t, {
    khoaLap: b.khoa_lap,
    chiNhanh: x.cn,
    chieu: b.chieu,
    soTien: b.so_tien,
    loai: 'khac',
    phuongThuc: b.phuong_thuc,
    taiKhoan: b.tai_khoan_id,
    dienGiai: b.dien_giai,
    nguoi: nguoi.ten,
    doiTac: nguoi.doiTac,
    nhanVien: nguoi.nhanVien,
    nguoiNop: nguoi.nguoiNop,
    doiTuong: b.doi_tuong,
    loaiThuChi: loai?.id,
    nguoiLam: await kiemNguoiLam(t, x, b.nguoi_lam_id),
    ghiChu: b.ghi_chu,
    hachToan: b.hach_toan ?? loai?.hach_toan ?? true,
    nguoiTao: x.nd.id,
    choQuyAm: b.cho_quy_am,
  });
  await nhatKy(t, x, 'so_quy', `Lập phiếu ${b.chieu} ${p.ma}, ${tien(b.so_tien)}: ${b.dien_giai}`);
  return p;
}

// ---------------------------------------------------------------- tài khoản quỹ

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
  chu_tai_khoan: zChu,
  /** Trống là mọi chi nhánh. Không gửi thì giữ như đang có. */
  chi_nhanh_ids: z.array(zId).min(1, 'Chọn ít nhất một chi nhánh').max(200).nullish(),
  ghi_chu: z.string().trim().max(300).optional(),
  hoat_dong: z.boolean().default(true),
});
async function kiemChiNhanh(t: Tx, ids: string[] | null | undefined) {
  if (!ids) return ids;
  const duy = [...new Set(ids)];
  await coDu(t, 'chi_nhanh', 'id', duy, 'Có chi nhánh không còn. Hãy chọn lại');
  return duy;
}

function routeTaiKhoan(app: Hono<Bien>) {
  app.get('/api/tai-khoan-quy', async (c) => {
    const x = c.get('ctx');
    const tatCa = !!c.req.query('tat_ca');
    const ds = await x.db.q<{ ghi_chu: string }>(
      `select id, loai, ten, so_tai_khoan, ngan_hang, chu_tai_khoan, hoat_dong, chi_nhanh_ids, ghi_chu from tai_khoan_quy
        ${tatCa ? '' : 'where hoat_dong and (chi_nhanh_ids is null or $1 = any(chi_nhanh_ids))'} order by loai = 'tien_mat' desc, ten`,
      tatCa ? [] : [x.cn],
    );
    return c.json(co(x, 'thiet_lap.sua') ? ds : ds.map((k) => ({ ...k, ghi_chu: '' })));
  });
  app.post('/api/tai-khoan-quy', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zTk);
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q(
          'insert into tai_khoan_quy (loai, ten, so_tai_khoan, ngan_hang, chu_tai_khoan, chi_nhanh_ids, ghi_chu) values ($1,$2,$3,$4,$5,$6,$7) returning *',
          [b.loai, b.ten, b.so_tai_khoan, b.ngan_hang, b.chu_tai_khoan, (await kiemChiNhanh(t, b.chi_nhanh_ids)) ?? null, b.ghi_chu ?? ''],
        );
        await nhatKy(t, x, 'thiet_lap', `Thêm tài khoản ${b.ten}`);
        return r;
      }),
    );
  });
  app.put('/api/tai-khoan-quy/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zTk);
    const id = zId.parse(c.req.param('id'));
    return c.json(
      await motLan(x, async (t) => {
        const cn = await kiemChiNhanh(t, b.chi_nhanh_ids);
        const [r] = await t.q(
          `update tai_khoan_quy set ten=$2, so_tai_khoan=$3, ngan_hang=$4, chu_tai_khoan=$5, hoat_dong=$6, chi_nhanh_ids = case when $8 then $9::uuid[] else chi_nhanh_ids end, ghi_chu = coalesce($10, ghi_chu)
            where id=$1 and loai=$7 returning id`,
          [id, b.ten, b.so_tai_khoan, b.ngan_hang, b.chu_tai_khoan, b.hoat_dong, b.loai, cn !== undefined, cn ?? null, b.ghi_chu ?? null],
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
        const id = zId.parse(c.req.param('id'));
        const [r] = await t.q(`delete from tai_khoan_quy where id = $1 and loai <> 'tien_mat' returning ten`, [id]);
        if (!r) throw new Loi(404, 'Không thấy tài khoản này');
        await t.q('update cau_hinh_tien_ve set khong_theo_doi = array_remove(khong_theo_doi, $1) where $1 = any(khong_theo_doi)', [id]);
        await nhatKy(t, x, 'thiet_lap', `Xóa tài khoản ${r.ten}`);
        return { ok: true };
      }),
    );
  });
}

// ---------------------------------------------------------------- danh mục loại thu chi

const zLoai = z.object({
  chieu: z.enum(['thu', 'chi']),
  ten: z.string().trim().min(1, 'Chưa nhập tên loại').max(100),
  hach_toan: z.boolean().default(true),
  ghi_chu: zChu,
});
// Không đếm phiếu quỹ của phiếu mua dịch vụ và phiếu hủy: người dùng đã thấy chúng ở phiếu gốc.
const SO_PHIEU = `(select count(*)::int from phieu_quy p where p.loai_thu_chi_id = l.id and p.chung_tu_id is null and p.dao_cua_id is null) + (select count(*)::int from chung_tu c where c.loai_thu_chi_id = l.id)`;

function routeLoai(app: Hono<Bien>) {
  app.get('/api/loai-thu-chi', async (c) => {
    const x = c.get('ctx');
    canMot(x, ['quy.xem', 'quy.lap', 'nhap.tao', 'thiet_lap.sua']);
    return c.json(
      await x.db.q<LoaiThuChi>(
        `select l.id, l.chieu, l.ten, l.hach_toan, l.ghi_chu, l.hoat_dong, ${SO_PHIEU} as so_phieu from loai_thu_chi l ${c.req.query('tat_ca') ? '' : 'where l.hoat_dong'} order by l.chieu, l.ten`,
      ),
    );
  });
  app.post('/api/loai-thu-chi', async (c) => {
    const x = c.get('ctx');
    canMot(x, ['quy.lap', 'thiet_lap.sua']);
    const b = await body(c, zLoai);
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q<LoaiThuChi>(
          'insert into loai_thu_chi (chieu, ten, hach_toan, ghi_chu) values ($1,$2,$3,$4) returning id, chieu, ten, hach_toan, ghi_chu, hoat_dong, 0 as so_phieu',
          [b.chieu, b.ten, b.hach_toan, b.ghi_chu],
        );
        await nhatKy(t, x, 'thiet_lap', `Thêm loại ${b.chieu} ${b.ten}`);
        return r!;
      }),
    );
  });
  app.put('/api/loai-thu-chi/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zLoai.omit({ chieu: true }).extend({ hoat_dong: z.boolean().default(true) }));
    const id = zId.parse(c.req.param('id'));
    await motLan(x, async (t) => {
      const [cu] = await t.q<{ hach_toan: boolean }>('select hach_toan from loai_thu_chi where id = $1 for update', [id]);
      if (!cu) throw new Loi(404, 'Không thấy loại thu chi này');
      // Phiếu mua dịch vụ đọc ô này từ danh mục, nên đổi là đổi luôn báo cáo các tháng đã qua.
      if (cu.hach_toan !== b.hach_toan && (await t.q('select 1 from chung_tu where loai_thu_chi_id = $1 limit 1', [id])).length)
        throw vuong('Loại này đã có phiếu mua dịch vụ, đổi ô kết quả kinh doanh sẽ làm sai báo cáo cũ. Hãy thêm loại mới rồi ngừng dùng loại này');
      await t.q('update loai_thu_chi set ten=$2, hach_toan=$3, ghi_chu=$4, hoat_dong=$5 where id=$1', [
        id,
        b.ten,
        b.hach_toan,
        b.ghi_chu,
        b.hoat_dong,
      ]);
      await nhatKy(t, x, 'thiet_lap', `Sửa loại thu chi ${b.ten}${b.hoat_dong ? '' : ', đã ngừng'}`);
    });
    return c.json({ ok: true });
  });
  app.delete('/api/loai-thu-chi/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    await motLan(x, async (t) => {
      const [r] = await t.q('delete from loai_thu_chi where id = $1 returning ten', [zId.parse(c.req.param('id'))]);
      if (!r) throw new Loi(404, 'Không thấy loại thu chi này');
      await nhatKy(t, x, 'thiet_lap', `Xóa loại thu chi ${r.ten}`);
    });
    return c.json({ ok: true });
  });
}

// ---------------------------------------------------------------- người nộp, nhận

const zNop = z.object({
  ten: z.string().trim().min(1, 'Chưa nhập tên').max(200),
  sdt: z
    .string()
    .trim()
    .max(20)
    .regex(/^[0-9+ .-]*$/, 'Số điện thoại chỉ gồm số')
    .default('')
    .transform((s) => s.replace(/[ .-]/g, '')),
  dia_chi: zChu,
  ghi_chu: zChu,
});
const COT_NOP = 'id, ma, ten, sdt, dia_chi, ghi_chu, hoat_dong';
function routeNguoi(app: Hono<Bien>) {
  /** Nhân viên của chi nhánh, chỉ mã và tên, để ghi lên phiếu. Người lập phiếu chi không nhất thiết được xem hồ sơ nhân viên. */
  app.get('/api/nhan-vien-thu-chi', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    return c.json(
      await x.db.q<NguoiTim>(
        `select n.id, n.ma, n.ten from nhan_vien n join nhan_vien_chi_nhanh k on k.nhan_vien_id = n.id and k.chi_nhanh_id = $1 where n.hoat_dong and bo_dau(n.ten || ' ' || n.ma) like all ($2::text[]) order by n.ten limit 12`,
        [x.cn, tuTim(boDau(c.req.query('q') ?? ''))],
      ),
    );
  });
  app.get('/api/nguoi-nop-nhan', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.xem');
    const l = new Loc().them('chi_nhanh_id = ?', x.cn);
    const tt = z
      .enum(['dang_dung', 'ngung', 'tat_ca'])
      .default('dang_dung')
      .parse(c.req.query('trang_thai') || undefined);
    if (tt !== 'tat_ca') l.them('hoat_dong = ?', tt === 'dang_dung');
    const q = boDau(c.req.query('q') ?? '');
    if (q) l.them(`bo_dau(ten || ' ' || ma || ' ' || sdt) like all (?::text[])`, tuTim(q));
    const theo = sapXep(c, { ten: 'ten', ma: 'ma' }, 'ten, id');
    const dong = await x.db.q<NguoiNop>(`select ${COT_NOP} from nguoi_nop_nhan ${l.sql} ${theo} ${trang(c)}`, l.ts);
    const [n] = await x.db.q<{ n: number }>(`select count(*)::int as n from nguoi_nop_nhan ${l.sql}`, l.ts);
    return c.json({ dong, tong_so: n!.n });
  });
  app.post('/api/nguoi-nop-nhan', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const b = await body(c, zNop);
    return c.json(
      await motLan(x, async (t) => {
        const ma = await layMa(t, 'NN');
        const [r] = await t.q<NguoiNop>(
          `insert into nguoi_nop_nhan (chi_nhanh_id, ma, ten, sdt, dia_chi, ghi_chu) values ($1,$2,$3,$4,$5,$6) returning ${COT_NOP}`,
          [x.cn, ma, b.ten, b.sdt, b.dia_chi, b.ghi_chu],
        );
        await nhatKy(t, x, 'so_quy', `Thêm người nộp, nhận ${ma}`);
        return r!;
      }),
    );
  });
  app.put('/api/nguoi-nop-nhan/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const b = await body(c, zNop.extend({ hoat_dong: z.boolean().default(true) }));
    await motLan(x, async (t) => {
      const [r] = await t.q(
        'update nguoi_nop_nhan set ten=$3, sdt=$4, dia_chi=$5, ghi_chu=$6, hoat_dong=$7 where id=$1 and chi_nhanh_id=$2 returning ma',
        [zId.parse(c.req.param('id')), x.cn, b.ten, b.sdt, b.dia_chi, b.ghi_chu, b.hoat_dong],
      );
      if (!r) throw new Loi(404, 'Không thấy người này ở chi nhánh này');
      await nhatKy(t, x, 'so_quy', `Sửa người nộp, nhận ${r.ma}${b.hoat_dong ? '' : ', đã ngừng'}`);
    });
    return c.json({ ok: true });
  });
}

export function routeSoQuy(app: Hono<Bien>) {
  routeTaiKhoan(app);
  routeLoai(app);
  routeNguoi(app);
  app.get('/api/so-quy', async (c) => c.json(await danhSach(c)));
  app.get('/api/so-quy/:id', async (c) => c.json(await motPhieu(c.get('ctx'), zId.parse(c.req.param('id')))));
  app.post('/api/so-quy', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const b = await body(c, zPhieu);
    x.khoaLenh = { khoa: b.khoa_lap, duong: 'POST /api/so-quy', than: b };
    return c.json(await motLan(x, (t) => lapPhieu(t, x, b)));
  });
  app.post('/api/so-quy/chuyen', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const b = await body(c, zChuyenQuy);
    x.khoaLenh = { khoa: b.khoa_lap, duong: 'POST /api/so-quy/chuyen', than: b };
    return c.json(await motLan(x, (t) => chuyenQuy(t, x, b)));
  });
  app.post('/api/so-quy/:id/huy', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const id = zId.parse(c.req.param('id'));
    return c.json(await motLan(x, (t) => huyPhieuQuy(t, x, id)));
  });
}
