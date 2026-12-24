// Gộp nhiều đơn đặt hàng của một khách thành một đơn mới. Tổng tiền, tiền cọc sau khi gộp bằng đúng các đơn cũ cộng lại.
import { z } from 'zod';
import { tinhHoaDon } from '../shared/tinh.ts';
import type { BangChungTu, BangDong, BangQuy, Tx } from './db.ts';
import { sai, vuong } from './loi.ts';
import { can, motLan, type NguCanh, nhatKy, tien } from './ngu-canh.ts';
import { canPhieuMinh, chen, daGhi, type KetQuaLap, khoaChungTu, zId } from './phieu-chung.ts';
import { daoQuy, ghiQuy, layMa } from './so-cai.ts';
import { KHOA_KHOP } from './tien-ve.ts';

export const zGopDon = z.object({
  khoa_lap: zId,
  don: z.array(zId).min(2, 'Chọn ít nhất hai đơn để gộp').max(50, 'Mỗi lần gộp tối đa 50 đơn'),
});

/** Mọi đơn ghi giống nhau thì giữ, khác nhau thì để trống cho người giao hàng chọn lại. */
const chung = <T>(ds: T[]): T | null => (ds.every((d) => d === ds[0]) ? ds[0]! : null);

/** Nơi giao của đơn mới. Các đơn ghi nơi giao khác nhau thì không gộp, kẻo hàng của đơn này đi nhầm tới nơi của đơn kia. */
function noiGiao(don: BangChungTu[]): string | null {
  const ds = don.flatMap((d) => (d.giao_dat ? [JSON.stringify(d.giao_dat)] : []));
  if (new Set(ds).size > 1) throw vuong('Các đơn ghi nơi giao, bên giao khác nhau nên không gộp được. Giao riêng từng đơn');
  return ds[0] ?? null;
}

async function khoaDon(t: Tx, c: NguCanh, ids: string[]): Promise<BangChungTu[]> {
  const ds: BangChungTu[] = [];
  for (const id of [...new Set(ids)].sort()) {
    const d = await khoaChungTu(t, c, id, 'DH');
    canPhieuMinh(c, d);
    if (d.trang_thai !== 'cho') throw vuong(`Đơn ${d.ma} không còn chờ giao trọn đơn nên không gộp được`);
    ds.push(d);
  }
  if (ds.length < 2) throw sai('Chọn ít nhất hai đơn để gộp');
  if (chung(ds.map((d) => d.doi_tac_id)) === null) throw vuong('Các đơn phải của cùng một khách mới gộp được');
  return ds.sort((a, b) => a.thoi_gian.getTime() - b.thoi_gian.getTime() || (a.ma < b.ma ? -1 : 1));
}

/** Chuyển từng phiếu cọc của đơn cũ sang đơn mới: cùng tài khoản, cùng ca giữ tiền, nên quỹ không đổi. */
async function chuyenCoc(t: Tx, c: NguCanh, cu: BangChungTu, moi: KetQuaLap) {
  const coc = await t.q<BangQuy>('select * from phieu_quy where chung_tu_id = $1 and dao_cua_id is null and not da_huy order by ma', [cu.id]);
  if (coc.some((p) => p.loai !== 'dat_coc' || p.chieu !== 'thu') || coc.reduce((a, p) => a + p.so_tien, 0) !== cu.coc_con)
    throw vuong(`Tiền cọc của đơn ${cu.ma} đã dùng một phần nên không gộp được`);
  for (const p of coc) {
    const dao = await daoQuy(t, p, c.nd.id);
    const [k] = await t.q<{ ca_cua_id: string | null }>('select ca_cua_id from phieu_quy where id = $1', [dao.id]);
    const m = await ghiQuy(t, {
      chiNhanh: c.cn,
      chieu: 'thu',
      soTien: p.so_tien,
      loai: 'dat_coc',
      phuongThuc: p.phuong_thuc,
      taiKhoan: p.tai_khoan_id,
      doiTac: p.doi_tac_id,
      nguoi: p.nguoi,
      chungTu: moi.id,
      dienGiai: `Cọc đơn ${moi.ma}, chuyển từ ${cu.ma}`,
      nguoiTao: c.nd.id,
      caCua: k!.ca_cua_id,
      daNhan: true,
    });
    // Tiền chuyển khoản đã khớp với phiếu cọc cũ thì đi theo phiếu cọc mới, không báo là tiền chưa về.
    await t.q(
      'insert into khop_tien (tien_ve_id, phieu_id, so_tien, nguoi_tao_id) select tien_ve_id, $2, so_tien, nguoi_tao_id from khop_tien where phieu_id = $1 and go_luc is null',
      [p.id, m.id],
    );
  }
}

export function gopDon(c: NguCanh, b: z.infer<typeof zGopDon>): Promise<KetQuaLap> {
  can(c, 'ban.tao');
  return motLan(c, async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const don = await khoaDon(t, c, b.don);
    await t.q('select 1 from doi_tac where id = $1 for update', [don[0]!.doi_tac_id]);
    await t.q(KHOA_KHOP);
    // Hẹn sớm nhất, để không đơn nào bị giao trễ.
    const [hen] = await t.q<{ ngay: string | null }>('select min(hen_ngay)::text as ngay from chung_tu where id = any($1::uuid[])', [
      don.map((d) => d.id),
    ]);
    const dong = (
      await t.q<BangDong>(
        'select * from chung_tu_dong where chung_tu_id = any($1::uuid[]) order by array_position($1::uuid[], chung_tu_id), thu_tu',
        [don.map((d) => d.id)],
      )
    ).map((d) => ({ ...d, soLuong: Number(d.so_luong), donGia: d.don_gia, giamGia: d.giam_gia }));
    if (dong.length > 1000) throw vuong('Các đơn cộng lại quá 1.000 dòng hàng nên không gộp được');
    const cong = (k: 'giam_gia' | 'tong' | 'coc_con') => don.reduce((a, d) => a + d[k], 0);
    const kq = tinhHoaDon(dong, cong('giam_gia'));
    if (kq.tong !== cong('tong')) throw vuong('Tổng tiền sau khi gộp không khớp các đơn cũ nên không gộp');
    const coc = cong('coc_con');
    const ma = await layMa(t, 'DH');
    const dau = don[0]!;
    const maCu = don.map((d) => d.ma).join(', ');
    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap,
      loai: 'DH',
      ma,
      trang_thai: 'cho',
      chi_nhanh_id: c.cn,
      doi_tac_id: dau.doi_tac_id,
      bang_gia_id: chung(don.map((d) => d.bang_gia_id)),
      kenh: chung(don.map((d) => d.kenh)) ?? '',
      giao_dat: noiGiao(don),
      nguoi_tao_id: c.nd.id,
      nguoi_lam_id: dau.nguoi_lam_id,
      nguoi_ban_id: dau.nguoi_ban_id,
      tien_hang: kq.tienHang,
      giam_gia: cong('giam_gia'),
      tong: kq.tong,
      da_tra: coc,
      coc_con: coc,
      hen_ngay: hen!.ngay,
      ghi_chu: [`Gộp từ ${maCu}`, ...new Set(don.map((d) => d.ghi_chu).filter(Boolean))].join('. ').slice(0, 500),
    });
    for (const [i, d] of dong.entries())
      await chen(t, 'chung_tu_dong', {
        chung_tu_id: id,
        thu_tu: i,
        hang_hoa_id: d.hang_hoa_id,
        don_vi_id: d.don_vi_id,
        ten_don_vi: d.ten_don_vi,
        quy_doi: d.quy_doi,
        so_luong: d.so_luong,
        don_gia: d.don_gia,
        giam_gia: d.giam_gia,
        thanh_tien: kq.dong[i]!.thanhTien,
        giam_phan_bo: kq.dong[i]!.giamPhanBo,
        thue: d.thue,
        ghi_chu: d.ghi_chu,
      });
    for (const d of don) {
      await chuyenCoc(t, c, d, { id, ma });
      await t.q(`update chung_tu set trang_thai = 'huy', huy_luc = now(), huy_boi_id = $2, huy_ly_do = $3, coc_con = 0 where id = $1`, [
        d.id,
        c.nd.id,
        `Đã gộp vào đơn ${ma}`,
      ]);
      await t.q('insert into gop_don (don_cu_id, don_moi_id) values ($1, $2)', [d.id, id]);
      await nhatKy(t, c, 'dat_hang', `Gộp đơn ${d.ma} vào ${ma}`, d.id);
    }
    await nhatKy(t, c, 'dat_hang', `Lập đơn ${ma} gộp từ ${maCu}, ${tien(kq.tong)}${coc ? `, cọc ${tien(coc)}` : ''}`, id);
    return { id, ma };
  });
}
