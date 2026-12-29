// Nơi DUY NHẤT ghi ba sổ: thẻ kho, sổ nợ, sổ quỹ. Mọi hàm chạy trong giao dịch của người gọi.
import { randomUUID } from 'node:crypto';
import { diemCua } from '../shared/khuyen-mai.ts';
import { buocKho, docThapPhan, ghiThapPhan, type Ton } from '../shared/tinh.ts';
import type { BangChungTu, BangQuy, Tx } from './db.ts';
import { TIEN_TINH_DIEM } from './diem.ts';
import { daoLo } from './lo.ts';
import { Loi, vuong } from './loi.ts';
import { tien } from './ngu-canh.ts';

export async function layMa(t: Tx, loai: string): Promise<string> {
  const [r] = await t.q<{ so: number }>(
    'insert into bo_dem (loai, so) values ($1, 1) on conflict (loai) do update set so = bo_dem.so + 1 returning so',
    [loai],
  );
  return loai + String(r!.so).padStart(6, '0');
}

export type BangTon = Map<string, Ton>;

/** Khóa dòng tồn theo thứ tự id hàng, để hai máy bán không khóa chéo nhau. */
export async function khoaTon(t: Tx, chiNhanh: string, hang: string[]): Promise<BangTon> {
  const ids = [...new Set(hang)].sort();
  if (!ids.length) return new Map();
  await t.q(`insert into ton_kho (chi_nhanh_id, hang_hoa_id) select $1, x from unnest($2::uuid[]) x order by x on conflict do nothing`, [
    chiNhanh,
    ids,
  ]);
  const r = await t.q<{ hang_hoa_id: string; so_luong: string; gia_tri: string; gia_von: string }>(
    'select * from ton_kho where chi_nhanh_id = $1 and hang_hoa_id = any($2::uuid[]) order by hang_hoa_id for update',
    [chiNhanh, ids],
  );
  return new Map(
    r.map((x) => [
      x.hang_hoa_id,
      {
        sl: docThapPhan(x.so_luong, 3),
        giaTri: docThapPhan(x.gia_tri, 4),
        giaVon: docThapPhan(x.gia_von, 4),
      },
    ]),
  );
}

export interface DongKho {
  chiNhanh: string;
  hang: string;
  ten: string;
  loai: string;
  chungTu?: string;
  ma?: string;
  sl: bigint;
  giaTri?: bigint;
  giaGd?: number;
  choAm: boolean;
}

/** Trả về giá trị vốn của lượng hàng vừa đi qua kho (không dấu, 1/10.000 đồng). */
export async function ghiKho(t: Tx, bang: BangTon, d: DongKho): Promise<bigint> {
  const ton = bang.get(d.hang)!;
  const b = buocKho(ton, d.sl, d.giaTri);
  if (d.sl < 0n && b.moi.sl < 0n && !d.choAm) {
    throw vuong(`Không đủ hàng: ${d.ten} chỉ còn ${gonSo(ghiThapPhan(ton.sl, 3))}`);
  }
  bang.set(d.hang, b.moi);
  await t.q('update ton_kho set so_luong = $3, gia_tri = $4, gia_von = $5 where chi_nhanh_id = $1 and hang_hoa_id = $2', [
    d.chiNhanh,
    d.hang,
    ghiThapPhan(b.moi.sl, 3),
    ghiThapPhan(b.moi.giaTri, 4),
    ghiThapPhan(b.moi.giaVon, 4),
  ]);
  await t.q(
    `insert into the_kho (chi_nhanh_id, hang_hoa_id, loai, chung_tu_id, ma_chung_tu, so_luong, gia_gd, gia_von, gia_tri, dieu_chinh, ton_cuoi)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      d.chiNhanh,
      d.hang,
      d.loai,
      d.chungTu ?? null,
      d.ma ?? '',
      ghiThapPhan(d.sl, 3),
      d.giaGd ?? 0,
      ghiThapPhan(b.giaVon, 4),
      ghiThapPhan(d.sl < 0n ? -b.giaTri : b.giaTri, 4),
      ghiThapPhan(b.dieuChinh, 4),
      ghiThapPhan(b.moi.sl, 3),
    ],
  );
  return b.giaTri;
}

export const gonSo = (s: string) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s).replace('.', ',');

export async function ghiNo(
  t: Tx,
  d: { doiTac: string; loai: string; soTien: number; chungTu?: string; phieu?: string; suaChua?: string; ma?: string; ghiChu?: string },
) {
  if (!d.soTien) return;
  const [r] = await t.q<{ no: number }>('update doi_tac set no = no + $2 where id = $1 returning no', [d.doiTac, d.soTien]);
  await t.q(
    'insert into so_no (doi_tac_id, loai, chung_tu_id, phieu_id, sua_chua_id, ma, so_tien, du_cuoi, ghi_chu) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [d.doiTac, d.loai, d.chungTu ?? null, d.phieu ?? null, d.suaChua ?? null, d.ma ?? '', d.soTien, r!.no, d.ghiChu ?? ''],
  );
}

export interface PhieuMoi {
  khoaLap?: string;
  chiNhanh: string;
  chieu: 'thu' | 'chi';
  soTien: number;
  loai: string;
  phuongThuc?: string;
  taiKhoan?: string | null;
  dienGiai?: string;
  doiTac?: string | null;
  nguoi?: string;
  chungTu?: string;
  daoCua?: string;
  hachToan?: boolean;
  nhanVien?: string | null;
  bangLuong?: string | null;
  nguoiTao: string;
  /** Tiền mặt nằm ở ca của ai, khi không phải người lập phiếu. */
  caCua?: string | null;
  /** Hỏi lại trước khi chi quá số đang có. Đặt true khi người chi đã bấm Vẫn chi. */
  choQuyAm?: boolean;
  /** Khoản vừa chi ngay trước trong cùng phiếu, để câu hỏi nói đúng số có trước khi lập phiếu. */
  chiCung?: number;
  /** Người chi không được xem sổ quỹ: chỉ báo không đủ, không nói còn bao nhiêu. */
  giauSo?: boolean;
  loaiThuChi?: string | null;
  doiTuong?: string;
  nguoiNop?: string | null;
  /** Nhân viên thu, chi. Trống là người lập phiếu; không ảnh hưởng tới ca. */
  nguoiLam?: string | null;
  ghiChu?: string;
  /** Phiếu thu của lần chuyển quỹ trỏ về phiếu chi. */
  chuyenTu?: string;
  /** Ca đã kết mà phiếu này ghi tiền thừa, thiếu. Phiếu hủy không mang mã ca, để ca đó ghi lại được. */
  caLech?: string;
  /** Tiền đã trao tay từ trước (bán lúc mất mạng, sửa hóa đơn cũ): ghi vào đúng tài khoản đó dù nay nó đã ngừng hoặc chi nhánh không còn dùng. */
  daNhan?: boolean;
}

/** Phương thức thanh toán nào đi vào loại tài khoản quỹ nào. */
export const LOAI_QUY: Record<string, string> = { tien_mat: 'tien_mat', chuyen_khoan: 'ngan_hang', the: 'ngan_hang', vi: 'vi' };

/** Nơi duy nhất chọn tài khoản cho một phiếu quỹ. Phiếu đảo luôn về đúng tài khoản của phiếu gốc. */
async function chonTaiKhoan(t: Tx, p: PhieuMoi, pt: string): Promise<string> {
  if (!p.taiKhoan) {
    // Cùng thứ tự với ô Tài khoản trên màn hình (tkMacDinh): tài khoản đã khai số để hiện mã QR đứng trước, rồi mới theo tên.
    const [r] = await t.q<{ id: string }>(
      "select id from tai_khoan_quy where loai = $1 and hoat_dong and (chi_nhanh_ids is null or $2 = any(chi_nhanh_ids)) order by ngan_hang <> '' and so_tai_khoan <> '' desc, ten limit 1",
      [LOAI_QUY[pt], p.chiNhanh],
    );
    if (!r) throw vuong('Chưa có tài khoản quỹ cho phương thức thanh toán này');
    return r.id;
  }
  const [r] = await t.q<{ loai: string; ten: string; hoat_dong: boolean; chi_nhanh_ids: string[] | null }>(
    'select loai, ten, hoat_dong, chi_nhanh_ids from tai_khoan_quy where id = $1',
    [p.taiKhoan],
  );
  if (r?.loai !== LOAI_QUY[pt]) throw vuong('Tài khoản quỹ không hợp với phương thức thanh toán');
  if (p.daoCua || p.daNhan) return p.taiKhoan;
  if (!r.hoat_dong) throw vuong(`Tài khoản ${r.ten} đã ngừng dùng. Hãy chọn tài khoản khác`);
  if (r.chi_nhanh_ids && !r.chi_nhanh_ids.includes(p.chiNhanh)) throw vuong(`Tài khoản ${r.ten} không dùng ở chi nhánh này. Hãy chọn tài khoản khác`);
  return p.taiKhoan;
}

export async function ghiQuy(t: Tx, p: PhieuMoi): Promise<{ id: string; ma: string }> {
  const pt = p.phuongThuc ?? 'tien_mat';
  const tk = await chonTaiKhoan(t, p, pt);
  const ma = await layMa(t, p.chieu === 'thu' ? 'PT' : 'PC');
  const [r] = await t.q<{ id: string }>(
    `insert into phieu_quy (khoa_lap, ma, chi_nhanh_id, tai_khoan_id, chieu, so_tien, loai, phuong_thuc, dien_giai, doi_tac_id, nguoi, chung_tu_id, dao_cua_id, hach_toan, nguoi_tao_id, nhan_vien_id, bang_luong_id, ca_cua_id,
       loai_thu_chi_id, doi_tuong, nguoi_nop_id, nguoi_lam_id, ghi_chu, chuyen_tu_id, ca_lech_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25) returning id`,
    [
      p.khoaLap ?? randomUUID(),
      ma,
      p.chiNhanh,
      tk,
      p.chieu,
      p.soTien,
      p.loai,
      pt,
      p.dienGiai ?? '',
      p.doiTac ?? null,
      p.nguoi ?? '',
      p.chungTu ?? null,
      p.daoCua ?? null,
      p.hachToan ?? false,
      p.nguoiTao,
      p.nhanVien ?? null,
      p.bangLuong ?? null,
      p.caCua ?? null,
      p.loaiThuChi ?? null,
      p.doiTuong ?? '',
      p.nguoiNop ?? null,
      p.nguoiLam ?? null,
      p.ghiChu ?? '',
      p.chuyenTu ?? null,
      p.caLech ?? null,
    ],
  );
  if (p.chieu === 'chi' && p.choQuyAm === false) await hoiQuyAm(t, p, tk);
  return { id: r!.id, ma };
}

/** Phiếu vừa ghi làm quỹ âm thì dừng lại hỏi. Không chặn cứng, vì có cửa hàng chưa ghi số tiền có sẵn lúc bắt đầu dùng. */
async function hoiQuyAm(t: Tx, p: PhieuMoi, tk: string) {
  const [q] = await t.q<{ ten: string; so: number }>(
    `select k.ten, coalesce(sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end), 0)::bigint as so
       from tai_khoan_quy k left join phieu_quy p on p.tai_khoan_id = k.id and p.chi_nhanh_id = $2 where k.id = $1 group by k.id`,
    [tk, p.chiNhanh],
  );
  if (q!.so >= 0) return;
  const chi = p.soTien + (p.chiCung ?? 0);
  if (p.giauSo) throw new Loi(409, `Quỹ ${q!.ten} theo sổ không đủ để chi ${tien(chi)}`, { quy_am: true });
  throw new Loi(409, `Quỹ ${q!.ten} theo sổ chỉ còn ${tien(q!.so + chi)}. Chi ${tien(chi)} thì quỹ sẽ âm ${tien(-q!.so)}`, {
    quy_am: -q!.so,
  });
}

/**
 * Tiền của phiếu còn nằm trong két của ca nào khác ca người hủy. Ca đó đã kết thì tiền đã bàn giao,
 * nên phiếu đảo tính vào ca người hủy. Khóa dòng ca để không ai kết ca đúng lúc đang hủy.
 */
async function caGiuTien(t: Tx, p: BangQuy, nguoiHuy: string): Promise<string | null> {
  const nguoi = p.ca_cua_id ?? p.nguoi_tao_id;
  if (p.phuong_thuc !== 'tien_mat' || nguoi === nguoiHuy) return null;
  const [ca] = await t.q('select 1 from ca_lam where chi_nhanh_id = $1 and nguoi_dung_id = $2 and ket_luc is null and mo_luc <= $3 for share', [
    p.chi_nhanh_id,
    nguoi,
    p.thoi_gian,
  ]);
  return ca ? nguoi : null;
}

/** Ghi phiếu ngược chiều tại thời điểm hủy; phiếu gốc giữ nguyên ngày và số tiền. */
export async function daoQuy(t: Tx, p: BangQuy, nguoiTao: string) {
  const [r] = await t.q('update phieu_quy set da_huy = true where id = $1 and not da_huy returning id', [p.id]);
  if (!r) throw vuong(`Phiếu ${p.ma} đã hủy rồi`);
  return ghiQuy(t, {
    chiNhanh: p.chi_nhanh_id,
    chieu: p.chieu === 'thu' ? 'chi' : 'thu',
    soTien: p.so_tien,
    loai: p.loai,
    phuongThuc: p.phuong_thuc,
    taiKhoan: p.tai_khoan_id,
    dienGiai: `Hủy ${p.ma}`,
    doiTac: p.doi_tac_id,
    nguoi: p.nguoi,
    chungTu: p.chung_tu_id ?? undefined,
    daoCua: p.id,
    hachToan: p.hach_toan,
    nhanVien: p.nhan_vien_id,
    loaiThuChi: p.loai_thu_chi_id,
    doiTuong: p.doi_tuong,
    nguoiNop: p.nguoi_nop_id,
    nguoiTao,
    caCua: await caGiuTien(t, p, nguoiTao),
  });
}

interface DongTheKho {
  chi_nhanh_id: string;
  hang_hoa_id: string;
  ten: string;
  so_luong: string;
  gia_gd: number;
  gia_tri: string;
}
/** R08: ghi đảo mọi dòng kho, quỹ, nợ mà một chứng từ đã sinh ra. */
export async function daoChungTu(t: Tx, ct: Pick<BangChungTu, 'id' | 'ma'>, nguoiTao: string, choAm: boolean) {
  const kho = await t.q<DongTheKho>(
    `select k.*, h.ten from the_kho k join hang_hoa h on h.id = k.hang_hoa_id where k.chung_tu_id = $1 order by k.stt`,
    [ct.id],
  );
  for (const cn of [...new Set(kho.map((k) => k.chi_nhanh_id))].sort()) {
    const cua = kho.filter((k) => k.chi_nhanh_id === cn);
    const bang = await khoaTon(
      t,
      cn,
      cua.map((k) => k.hang_hoa_id),
    );
    for (const k of cua) {
      const gt = docThapPhan(k.gia_tri, 4);
      await ghiKho(t, bang, {
        chiNhanh: cn,
        hang: k.hang_hoa_id,
        ten: k.ten,
        loai: 'huy',
        chungTu: ct.id,
        ma: ct.ma,
        sl: -docThapPhan(k.so_luong, 3),
        giaTri: gt < 0n ? -gt : gt,
        giaGd: k.gia_gd,
        choAm,
      });
    }
  }
  await daoLo(t, ct);
  const [no] = await t.q<{ doi_tac_id: string; tong: number }>(
    'select doi_tac_id, sum(so_tien)::bigint as tong from so_no where chung_tu_id = $1 group by doi_tac_id',
    [ct.id],
  );
  if (no) await ghiNo(t, { doiTac: no.doi_tac_id, loai: 'huy', soTien: -no.tong, chungTu: ct.id, ma: ct.ma });
  for (const p of await t.q<BangQuy>('select * from phieu_quy where chung_tu_id = $1 and dao_cua_id is null and not da_huy order by ma', [ct.id])) {
    await daoQuy(t, p, nguoiTao);
  }
}

export async function ghiDiem(t: Tx, d: { khach: string; diem: number; chungTu?: string; ghiChu: string; dung?: boolean }) {
  if (!d.diem) return;
  const [r] = await t.q<{ diem: number }>('update doi_tac set diem = diem + $2 where id = $1 returning diem', [d.khach, d.diem]);
  await t.q('insert into so_diem (doi_tac_id, chung_tu_id, diem, du_cuoi, ghi_chu, dung) values ($1,$2,$3,$4,$5,$6)', [
    d.khach,
    d.chungTu ?? null,
    d.diem,
    r!.diem,
    d.ghiChu,
    d.dung ?? false,
  ]);
}

/** Hủy hóa đơn đã tích điểm mà khách tiêu điểm rồi thì điểm xuống dưới 0. */
export const thieuDiem = (con: number) => (con < 0 ? `Khách đang âm ${-con} điểm nên chưa dùng điểm được` : `Khách chỉ có ${con} điểm`);
/** Điểm của một hóa đơn = phần nguyên (tiền tính điểm / mức). Gọi lại sau mỗi lần bán, trả, hủy; chỉ ghi phần chênh. */
export async function tinhLaiDiem(t: Tx, hd: string, ghiChu: string) {
  const [h] = await t.q<{ doi_tac_id: string | null; diem_muc: number; trang_thai: string; con: number; da_co: number }>(
    `select c.doi_tac_id, c.diem_muc, c.trang_thai, (${TIEN_TINH_DIEM})::bigint as con,
      coalesce((select sum(d.diem) from so_diem d where d.chung_tu_id = c.id and not d.dung), 0)::bigint as da_co from chung_tu c where c.id = $1`,
    [hd],
  );
  if (!h?.doi_tac_id || !h.diem_muc) return;
  await ghiDiem(t, { khach: h.doi_tac_id, diem: (h.trang_thai === 'huy' ? 0 : diemCua(h.con, h.diem_muc)) - h.da_co, chungTu: hd, ghiChu });
}

/** Tiền đã ứng mà chưa bảng lương nào trừ, của từng người. */
export async function conUngNhieu(t: Tx, nv: string[], cn: string, truocThang?: string): Promise<Map<string, number>> {
  const r = await t.q<{ id: string; n: number }>(
    `select i.id, coalesce((select sum(p.so_tien) from phieu_quy p where not p.da_huy and p.dao_cua_id is null and p.nhan_vien_id = i.id and p.chi_nhanh_id = $2 and p.loai = 'tam_ung' and ($3::date is null or p.thoi_gian < ($3::date + interval '1 month') at time zone 'Asia/Ho_Chi_Minh')), 0)::bigint
        - coalesce((select sum(b.tam_ung) from bang_luong b where b.nhan_vien_id = i.id and b.chi_nhanh_id = $2), 0)::bigint as n from unnest($1::uuid[]) as i(id)`,
    [nv, cn, truocThang ?? null],
  );
  return new Map(r.map((x) => [x.id, x.n]));
}
export const conUng = async (t: Tx, nv: string, cn: string, truocThang?: string) => (await conUngNhieu(t, [nv], cn, truocThang)).get(nv) ?? 0;
