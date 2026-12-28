// Luật ở quầy: hóa đơn ghi cho ai, đã mở ca chưa, khách đủ mức mua thì vào nhóm nào.
import { z } from 'zod';
import { noHanMuc } from '../shared/tinh.ts';
import type { BangChungTu, BangDoiTac, Tx } from './db.ts';
import { Loi, sai, vuong } from './loi.ts';
import { co, type NguCanh, tien } from './ngu-canh.ts';
import { le3, zChu, zId, zTien } from './phieu-chung.ts';
import { ghiDiem, tinhLaiDiem } from './so-cai.ts';

/** Tìm một người dùng và xem người đó còn làm ở chi nhánh này không. Không thấy thì báo theo tên ô đang chọn. */
async function timNguoi(t: Tx, c: NguCanh, id: string, o: string) {
  const [n] = await t.q<{ ten: string; dang_lam: boolean }>(
    `select n.ten, n.hoat_dong and (n.vai_tro = 'chu' or exists (select 1 from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = $2)) as dang_lam
       from nguoi_dung n where n.id = $1`,
    [id, c.cn],
  );
  if (!n) throw sai(`Không thấy ${o} này. Hãy chọn lại ${o}`);
  return n;
}

/**
 * Doanh số ghi cho ai: phải là người đang làm ở chi nhánh này. Sửa hóa đơn thì giữ được người bán cũ dù đã nghỉ;
 * hóa đơn mất mạng gửi lên muộn cũng vậy, vì lúc bán người đó còn làm.
 */
export async function nguoiBan(t: Tx, c: NguCanh, id: string | null | undefined, o: { cu?: string | null; matMang?: boolean } = {}) {
  if (!id || id === c.nd.id || id === o.cu) return id || c.nd.id;
  const n = await timNguoi(t, c, id, 'người bán');
  if (!n.dang_lam && !o.matMang) throw sai(`${n.ten} không còn làm ở chi nhánh này. Hãy chọn người bán khác`);
  return id;
}

/** Người nhập, đặt, trả, xuất, kiểm: chỉ để ghi nhận, không tính doanh số. Trống là người lập. Phiếu tạm giữ được người đã chọn dù nay đã nghỉ. */
export async function nguoiLam(t: Tx, c: NguCanh, id: string | null | undefined, cu?: string | null, o = 'người làm phiếu') {
  if (!id || id === c.nd.id || id === cu) return id || null;
  const n = await timNguoi(t, c, id, o);
  if (!n.dang_lam) throw sai(`${n.ten} không còn làm ở chi nhánh này. Hãy chọn người khác`);
  return id;
}

/** Cửa hàng dùng ca thì phải mở ca rồi mới bán, để cuối ca tiền trong két so được với sổ. Khóa dòng ca để không kết ca được giữa lúc đang bán. */
export async function canMoCa(t: Tx, c: NguCanh) {
  if (!(await t.q('select 1 from ca_lam where chi_nhanh_id = $1 and nguoi_dung_id = $2 and ket_luc is null for share', [c.cn, c.nd.id])).length)
    throw new Loi(409, 'Bạn chưa mở ca. Hãy đếm tiền trong két, bấm Mở ca rồi bán', { can_mo_ca: true });
}

/** Sửa hóa đơn: tiền cũ vừa trừ ở ca nào thì tiền mới thu cũng vào ca đó, để ca chỉ lệch đúng phần chênh. */
export async function caCuaPhieuDao(t: Tx, hoaDon: string) {
  const [p] = await t.q<{ ca: string }>(
    'select ca_cua_id as ca from phieu_quy where chung_tu_id = $1 and ca_cua_id is not null and dao_cua_id is not null order by ma limit 1',
    [hoaDon],
  );
  return p?.ca ?? null;
}

/**
 * Bán khác giá của cửa hàng thì cần quyền sửa giá. Với người không có quyền, giá lệch thường là vì chủ vừa đổi giá trong lúc giỏ hàng đang mở,
 * nên nói rõ hàng nào, giá nay là bao nhiêu, và báo để màn bán hàng hỏi lại giá.
 */
export function soatGia(c: NguCanh, lech: { ten: string; gia: number }[]) {
  if (!lech.length || co(c, 'ban.giam_gia')) return;
  const [d] = lech;
  throw new Loi(
    403,
    `Giá trên hóa đơn khác giá của cửa hàng: ${d!.ten} nay là ${tien(d!.gia)}${lech.length > 1 ? ` và ${lech.length - 1} hàng khác` : ''}. Hãy lấy lại giá mới, hoặc nhờ người có quyền sửa giá bán giúp`,
    { gia_doi: true },
  );
}

/** Sửa hóa đơn: tiền giữ ở tài khoản cũ thì vẫn ghi được vào đó, dù nay tài khoản đã ngừng hoặc chi nhánh không còn dùng. */
export const tkDaThu = async (t: Tx, hoaDon?: string) =>
  new Set(
    hoaDon
      ? (await t.q<{ tk: string }>('select distinct tai_khoan_id as tk from phieu_quy where chung_tu_id = $1 and dao_cua_id is null', [hoaDon])).map(
          (r) => r.tk,
        )
      : [],
  );

/** Bên giao của các hóa đơn, để khóa cùng lượt với khách. */
export const benGiao = async (t: Tx, hoaDon?: string) =>
  hoaDon ? (await t.q<{ id: string | null }>('select doi_tac_id as id from giao_hang where chung_tu_id = $1', [hoaDon]))[0]?.id : null;

const mot = (x: number) => Math.abs(x * 10 - Math.round(x * 10)) < 1e-6;
const zDai = z.number().min(0).max(10_000, 'Kích thước tối đa 10.000 cm').refine(mot, 'Kích thước tối đa 1 số lẻ');
/** Phần tả gói hàng và người giao. Để tách riêng vì lúc sửa, ô nào không gửi lên thì giữ số cũ. */
export const zGoiHang = z.object({
  khu_vuc: z.string().trim().max(100),
  phuong_xa: z.string().trim().max(100),
  /** gam */
  trong_luong: z.number().min(0).max(999_999_999).refine(le3, 'Trọng lượng tối đa 3 số lẻ'),
  dai: zDai,
  rong: zDai,
  cao: zDai,
  khai_gia: zTien,
  dich_vu: z.enum(['thuong', 'nhanh', 'trong_ngay']),
  nguoi_giao_id: zId.nullable(),
});
const o = zGoiHang.shape;
/** Giao hàng: thu_ho là nhờ bên giao thu phần tiền còn thiếu. Không ô nào của gói hàng làm đổi phí, thu hộ hay nợ. */
export const zGiao = z.object({
  doi_tac_id: zId.nullish(),
  nguoi_nhan: z.string().trim().min(1, 'Chưa nhập người nhận').max(200),
  sdt: z.string().trim().max(20).default(''),
  dia_chi: z.string().trim().min(1, 'Chưa nhập địa chỉ giao').max(500),
  phi: zTien.default(0),
  thu_ho: z.boolean().default(false),
  hen_giao: z.iso.date().nullish(),
  ma_van_don: z.string().trim().max(60).default(''),
  ghi_chu: zChu,
  khu_vuc: o.khu_vuc.default(''),
  phuong_xa: o.phuong_xa.default(''),
  trong_luong: o.trong_luong.default(0),
  dai: o.dai.default(0),
  rong: o.rong.default(0),
  cao: o.cao.default(0),
  khai_gia: o.khai_gia.default(0),
  dich_vu: o.dich_vu.default('thuong'),
  nguoi_giao_id: o.nguoi_giao_id.default(null),
});

/** Nhân viên đang làm và có làm ở chi nhánh $1. `n` là dòng nhan_vien. */
export const NV_O_DAY = `n.hoat_dong and (n.chi_nhanh_id = $1 or exists (select 1 from nhan_vien_chi_nhanh k where k.nhan_vien_id = n.id and k.chi_nhanh_id = $1))`;
/** Người giao phải là nhân viên đang làm ở chi nhánh. Đơn giao cũ đã ghi người đó thì giữ được, dù nay đã nghỉ. */
export async function soatNguoiGiao(t: Tx, cn: string, id: string | null, donCu?: string | null) {
  if (!id) return;
  const [n] = await t.q<{ duoc: boolean }>(
    `select ${NV_O_DAY} or exists (select 1 from giao_hang v where v.chung_tu_id = $3 and v.nguoi_giao_id = n.id) as duoc from nhan_vien n where n.id = $2 for share of n`,
    [cn, id, donCu ?? null],
  );
  if (!n?.duoc) throw sai('Người giao không còn làm ở chi nhánh này. Hãy chọn người khác');
}

/** Ghi đơn giao đi kèm hóa đơn vừa bán. */
export async function luuGiao(t: Tx, hoaDon: string, g: z.infer<typeof zGiao>, thuHo: number) {
  await t.q(
    `insert into giao_hang (chung_tu_id, doi_tac_id, nguoi_nhan, sdt, dia_chi, ma_van_don, phi, thu_ho, hen_giao, ghi_chu, khu_vuc, phuong_xa, trong_luong, dai, rong, cao, khai_gia, dich_vu, nguoi_giao_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
    [
      ...[hoaDon, g.doi_tac_id ?? null, g.nguoi_nhan, g.sdt, g.dia_chi, g.ma_van_don, g.phi, g.thu_ho ? thuHo : 0, g.hen_giao ?? null, g.ghi_chu],
      ...[g.khu_vuc, g.phuong_xa, g.trong_luong, g.dai, g.rong, g.cao, g.khai_gia, g.dich_vu, g.nguoi_giao_id],
    ],
  );
}

/** Số hóa đơn `c` còn thiếu, sau khi trừ tiền đã trả và hàng khách trả lại. */
export const CON_THIEU = `greatest(0, c.tong - c.da_tra - coalesce((select sum(h.tong - h.da_tra) from chung_tu h where h.goc_id = c.id and h.loai = 'TH' and h.trang_thai <> 'huy'), 0))`;
/**
 * Tiền bên giao đang phải thu của hóa đơn `c` với đơn giao `g`: chưa giao xong và chưa bị hoàn. Khách trả bớt hàng thì chỉ
 * còn phần hóa đơn còn thiếu, dù ô Tiền thu hộ chưa ai sửa lại.
 */
const THU_HO_DON = `case when c.trang_thai <> 'huy' and g.trang_thai in ('cho_giao','dang_giao') then least(g.thu_ho, ${CON_THIEU}) else 0 end`;
/** Phần của mọi đơn như vậy của một khách, không tính vào hạn mức nợ. `d` là dòng doi_tac; khách không đặt hạn mức thì khỏi cộng. */
export const CHO_THU_HO = `case when d.no_toi_da > 0 then coalesce((select sum(${THU_HO_DON}) from giao_hang g join chung_tu c on c.id = g.chung_tu_id where c.doi_tac_id = d.id and c.trang_thai <> 'huy' and g.trang_thai in ('cho_giao','dang_giao')), 0)::bigint else 0 end`;
export const choThuHo = async (t: Tx, khach: string) =>
  (await t.q<{ n: number }>(`select ${CHO_THU_HO} as n from doi_tac d where d.id = $1`, [khach]))[0]?.n ?? 0;
/** Từng đơn đang nhờ thu của khách $1, để biết phần nào đã nằm trong số nợ ở một thời điểm. */
export const DON_THU_HO = `select c.id, ${THU_HO_DON} as cho from giao_hang g join chung_tu c on c.id = g.chung_tu_id where c.doi_tac_id = $1 and c.trang_thai <> 'huy' and g.trang_thai in ('cho_giao','dang_giao')`;

/** Ghi thêm nợ cho khách có hạn mức. `them`: phần khách tự nợ, không kể phần nhờ thu hộ. */
export async function soatHanMuc(t: Tx, k: Pick<BangDoiTac, 'id' | 'ten' | 'no' | 'no_toi_da'>, them: number) {
  if (!k.no_toi_da || them <= 0 || k.no + them <= k.no_toi_da) return;
  const cho = await choThuHo(t, k.id);
  const no = noHanMuc(k.no, cho);
  if (no + them <= k.no_toi_da) return;
  throw vuong(
    `Khách ${k.ten} đang nợ ${tien(no)}${cho ? ` (không kể ${tien(k.no - no)} đang nhờ thu hộ)` : ''}, thêm ${tien(them)} là vượt hạn mức ${tien(k.no_toi_da)}`,
  );
}

/** Nhóm khách có mức "tổng mua từ" thì tự xếp; khách đang ở nhóm xếp tay thì giữ nguyên. */
export async function xepNhom(t: Tx, khach: string) {
  await t.q(
    `update doi_tac d set nhom = coalesce((select n.ten from nhom_khach n where n.mua_tu > 0 and n.mua_tu <= s.mua order by n.mua_tu desc limit 1), '')
      from (select coalesce(sum(case loai when 'HD' then tong else -tong end), 0) as mua from chung_tu where doi_tac_id = $1 and loai in ('HD','TH') and trang_thai = 'hoan_thanh') s
     where d.id = $1 and (d.nhom = '' or exists (select 1 from nhom_khach n where n.ten = d.nhom and n.mua_tu > 0)) and exists (select 1 from nhom_khach where mua_tu > 0)`,
    [khach],
  );
}

/** Hủy hóa đơn hoặc phiếu trả hàng: trả lại điểm đã dùng, tính lại điểm được cộng và nhóm khách. */
export async function huyCuaKhach(t: Tx, ct: BangChungTu) {
  if (ct.loai !== 'HD' && ct.loai !== 'TH') return;
  if (ct.loai === 'HD' && ct.diem_dung)
    await ghiDiem(t, { khach: ct.doi_tac_id!, diem: ct.diem_dung, chungTu: ct.id, ghiChu: `Trả lại điểm vì hủy ${ct.ma}`, dung: true });
  const hoaDon = ct.loai === 'HD' ? ct.id : ct.goc_id;
  if (hoaDon) await tinhLaiDiem(t, hoaDon, `Hủy ${ct.ma}`);
  if (ct.doi_tac_id) await xepNhom(t, ct.doi_tac_id);
}
