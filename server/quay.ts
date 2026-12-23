// Luật ở quầy: hóa đơn ghi cho ai, đã mở ca chưa, khách đủ mức mua thì vào nhóm nào.
import type { z } from 'zod';
import type { zGiao } from './chung-tu.ts';
import type { BangChungTu, Tx } from './db.ts';
import { Loi, sai } from './loi.ts';
import type { NguCanh } from './ngu-canh.ts';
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
export async function nguoiLam(t: Tx, c: NguCanh, id: string | null | undefined, cu?: string | null) {
  if (!id || id === c.nd.id || id === cu) return id || null;
  const n = await timNguoi(t, c, id, 'người làm phiếu');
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

/** Ghi đơn giao đi kèm hóa đơn vừa bán. */
export async function luuGiao(t: Tx, hoaDon: string, g: z.infer<typeof zGiao>, thuHo: number) {
  await t.q(
    `insert into giao_hang (chung_tu_id, doi_tac_id, nguoi_nhan, sdt, dia_chi, ma_van_don, phi, thu_ho, hen_giao, ghi_chu) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [hoaDon, g.doi_tac_id ?? null, g.nguoi_nhan, g.sdt, g.dia_chi, g.ma_van_don, g.phi, g.thu_ho ? thuHo : 0, g.hen_giao ?? null, g.ghi_chu],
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
