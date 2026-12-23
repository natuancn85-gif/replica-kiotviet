// Sửa phần không dính tới tiền, kho, nợ của hóa đơn đã bán: ghi chú và người bán.
import { z } from 'zod';
import type { Tx } from './db.ts';
import { vuong } from './loi.ts';
import { can, motLan, type NguCanh, nhatKy } from './ngu-canh.ts';
import { canPhieuMinh, type KetQuaLap, khoaChungTu, zChu, zId } from './phieu-chung.ts';
import { nguoiBan } from './quay.ts';

export const zSuaHoaDon = z.object({ ghi_chu: zChu, nguoi_ban_id: zId });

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

export function suaHoaDon(c: NguCanh, id: string, b: z.infer<typeof zSuaHoaDon>): Promise<KetQuaLap> {
  can(c, 'chung_tu.huy', 'Bạn không có quyền sửa hóa đơn đã bán');
  return motLan(c, async (t) => {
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
    if (b.ghi_chu !== ct.ghi_chu) doi.push(`ghi chú từ "${ct.ghi_chu}" sang "${b.ghi_chu}"`);
    if (doi.length) {
      await t.q('update chung_tu set ghi_chu = $2, nguoi_ban_id = $3 where id = $1', [id, b.ghi_chu, ban]);
      await nhatKy(t, c, 'sua_hoa_don', `Sửa ${ct.ma}: ${doi.join('; ')}`, id);
    }
    return { id, ma: ct.ma };
  });
}
