// Sửa phần không dính tới tiền, kho, nợ của hóa đơn đã bán: ghi chú và người bán. Từng hóa đơn hoặc nhiều hóa đơn một lần.
import { z } from 'zod';
import type { Tx } from './db.ts';
import { Loi, vuong } from './loi.ts';
import { can, motLan, type NguCanh, nhatKy } from './ngu-canh.ts';
import { canPhieuMinh, type KetQuaLap, khoaChungTu, zChu, zId } from './phieu-chung.ts';
import { nguoiBan } from './quay.ts';

export const zSuaHoaDon = z.object({ ghi_chu: zChu, nguoi_ban_id: zId });
export const zDoiNguoiBan = z.object({
  hoa_don: z.array(zId).min(1, 'Chưa chọn hóa đơn nào').max(200, 'Mỗi lần đổi tối đa 200 hóa đơn'),
  nguoi_ban_id: zId,
});

/**
 * Hoa hồng tính theo người bán, nên tháng nào đã chốt lương thì doanh số tháng đó phải đứng yên.
 * Phiếu trả hàng của hóa đơn trừ doanh số ở ngày trả, nên tháng của các phiếu đó cũng phải chưa chốt.
 */
async function kiemDoiNguoiBan(t: Tx, c: NguCanh, hoaDon: string, nguoi: (string | null)[]) {
  const ai = nguoi.filter(Boolean);
  // Chốt lương cũng khóa hồ sơ nhân viên, nên không ai chốt được giữa lúc đang đổi.
  await t.q('select 1 from nhan_vien where nguoi_dung_id = any($1::uuid[]) order by id for update', [ai]);
  const cung = `(c.id = $1 or (c.goc_id = $1 and c.loai = 'TH' and c.trang_thai <> 'huy'))`;
  const [k] = await t.q<{ khoa: string }>(
    `select to_char(n.khoa_so, 'DD/MM/YYYY') as khoa from chi_nhanh n join chung_tu c on c.chi_nhanh_id = n.id
      where ${cung} and (c.thoi_gian at time zone 'Asia/Ho_Chi_Minh')::date <= n.khoa_so limit 1`,
    [hoaDon],
  );
  if (k) throw vuong(`Sổ đã khóa đến hết ngày ${k.khoa}, không đổi người bán được nữa`);
  const [l] = await t.q<{ ten: string; thang: string }>(
    `select n.ten, to_char(b.thang, 'MM/YYYY') as thang from bang_luong b join nhan_vien n on n.id = b.nhan_vien_id
      where b.chi_nhanh_id = $2 and n.nguoi_dung_id = any($3::uuid[])
        and b.thang in (select date_trunc('month', c.thoi_gian at time zone 'Asia/Ho_Chi_Minh')::date from chung_tu c where ${cung}) limit 1`,
    [hoaDon, c.cn, ai],
  );
  if (l) throw vuong(`Lương tháng ${l.thang} của ${l.ten} đã chốt nên không đổi người bán được. Hãy bỏ chốt lương trước`);
}

/** Không gửi ghi chú thì giữ ghi chú đang có. Mọi chỗ kiểm đều đứng trước chỗ ghi, nên hóa đơn vướng thì chưa đổi gì. */
async function suaMot(t: Tx, c: NguCanh, id: string, b: { ghi_chu?: string; nguoi_ban_id: string }): Promise<KetQuaLap> {
  const ct = await khoaChungTu(t, c, id, 'HD');
  canPhieuMinh(c, ct);
  if (ct.trang_thai === 'huy') throw vuong(`${ct.ma} đã hủy, không sửa được`);
  const ban = await nguoiBan(t, c, b.nguoi_ban_id, { cu: ct.nguoi_ban_id });
  const doi: string[] = [];
  if (ban !== ct.nguoi_ban_id) {
    await kiemDoiNguoiBan(t, c, id, [ct.nguoi_ban_id, ban]);
    const ten = new Map(
      (await t.q<{ id: string; ten: string }>('select id, ten from nguoi_dung where id = any($1::uuid[])', [[ct.nguoi_ban_id, ban]])).map((n) => [
        n.id,
        n.ten,
      ]),
    );
    doi.push(`người bán từ ${ten.get(ct.nguoi_ban_id ?? '') ?? 'chưa ghi'} sang ${ten.get(ban)}`);
    // Phiếu trả hàng của hóa đơn trừ doanh số của cùng người bán.
    await t.q(`update chung_tu set nguoi_ban_id = $2 where goc_id = $1 and loai = 'TH' and trang_thai <> 'huy'`, [id, ban]);
  }
  const ghiChu = b.ghi_chu ?? ct.ghi_chu;
  if (ghiChu !== ct.ghi_chu) doi.push(`ghi chú từ "${ct.ghi_chu}" sang "${ghiChu}"`);
  if (doi.length) {
    await t.q('update chung_tu set ghi_chu = $2, nguoi_ban_id = $3 where id = $1', [id, ghiChu, ban]);
    await nhatKy(t, c, 'sua_hoa_don', `Sửa ${ct.ma}: ${doi.join('; ')}`, id);
  }
  return { id, ma: ct.ma };
}

export function suaHoaDon(c: NguCanh, id: string, b: z.infer<typeof zSuaHoaDon>): Promise<KetQuaLap> {
  can(c, 'chung_tu.huy', 'Bạn không có quyền sửa hóa đơn đã bán');
  return motLan(c, (t) => suaMot(t, c, id, b));
}

/** Đổi người bán của nhiều hóa đơn. Hóa đơn nào vướng thì để nguyên và nói rõ vì sao. */
export function doiNguoiBan(c: NguCanh, b: z.infer<typeof zDoiNguoiBan>) {
  can(c, 'chung_tu.huy', 'Bạn không có quyền sửa hóa đơn đã bán');
  return motLan(c, async (t) => {
    const bo_qua: { ten: string; ly_do: string }[] = [];
    const xong: string[] = [];
    const ids = [...new Set(b.hoa_don)].sort();
    const ma = new Map(
      (await t.q<{ id: string; ma: string }>('select id, ma from chung_tu where id = any($1::uuid[]) and chi_nhanh_id = $2', [ids, c.cn])).map(
        (h) => [h.id, h.ma],
      ),
    );
    for (const id of ids)
      try {
        xong.push((await suaMot(t, c, id, { nguoi_ban_id: b.nguoi_ban_id })).ma);
      } catch (e) {
        if (!(e instanceof Loi)) throw e;
        bo_qua.push({ ten: ma.get(id) ?? 'Phiếu không có ở chi nhánh này', ly_do: e.message });
      }
    if (!xong.length && bo_qua.every((h) => h.ly_do === bo_qua[0]!.ly_do)) throw vuong(bo_qua[0]!.ly_do);
    return { so_phieu: xong.length, bo_qua };
  });
}
