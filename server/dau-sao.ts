// Dấu sao mỗi người tự đánh cho hàng, phiếu cần để ý. Của ai người đó thấy, không đổi gì trên hàng hay phiếu.
import { z } from 'zod';
import type { BangChungTu, Tx } from './db.ts';
import { Loi } from './loi.ts';
import { can, motLan, type NguCanh } from './ngu-canh.ts';
import { canXemPhieu } from './xem-phieu.ts';

const COT = { hang: 'hang_hoa_id', phieu: 'chung_tu_id', quy: 'phieu_quy_id' } as const;
type LoaiSao = keyof typeof COT;
export const zDauSao = z.object({ loai: z.enum(['hang', 'phieu', 'quy']), id: z.uuid(), co: z.boolean() });

/** Điều kiện lọc chỉ lấy dòng có sao của người đang xem; `cot` là cột mã của dòng, ? là mã người xem. */
export const LOC_SAO = (loai: LoaiSao, cot: string) => `${cot} in (select s.${COT[loai]} from danh_dau_sao s where s.nguoi_dung_id = ?)`;

/** Ghi thêm ô `sao` vào các dòng sắp gửi ra màn hình. */
export async function themSao<T extends { id?: unknown }>(t: Tx, x: NguCanh, loai: LoaiSao, ds: T[]): Promise<(T & { sao: boolean })[]> {
  const co = ds.length
    ? await t.q<{ id: string }>(`select ${COT[loai]} as id from danh_dau_sao where nguoi_dung_id = $1 and ${COT[loai]} = any($2::uuid[])`, [
        x.nd.id,
        ds.map((d) => d.id),
      ])
    : [];
  const s = new Set<unknown>(co.map((d) => d.id));
  return ds.map((d) => ({ ...d, sao: s.has(d.id) }));
}

async function kiemXem(t: Tx, x: NguCanh, loai: LoaiSao, id: string) {
  if (loai === 'phieu') {
    const [ct] = await t.q<BangChungTu>('select loai, chi_nhanh_id, chi_nhanh_den_id, nguoi_tao_id, nguoi_ban_id from chung_tu where id = $1', [id]);
    canXemPhieu(x, ct);
    return;
  }
  can(x, loai === 'hang' ? 'hang.xem' : 'quy.xem');
  const [r] =
    loai === 'hang'
      ? await t.q('select 1 from hang_hoa where id = $1', [id])
      : await t.q('select 1 from phieu_quy where id = $1 and chi_nhanh_id = $2', [id, x.cn]);
  if (!r) throw new Loi(404, loai === 'hang' ? 'Không thấy hàng này' : 'Không thấy phiếu ở chi nhánh này');
}

export const datSao = (x: NguCanh, b: z.infer<typeof zDauSao>) =>
  motLan(x, async (t) => {
    await kiemXem(t, x, b.loai, b.id);
    if (b.co)
      await t.q(`insert into danh_dau_sao (nguoi_dung_id, ${COT[b.loai]}) values ($1, $2) on conflict (nguoi_dung_id, ${COT[b.loai]}) do nothing`, [
        x.nd.id,
        b.id,
      ]);
    else await t.q(`delete from danh_dau_sao where nguoi_dung_id = $1 and ${COT[b.loai]} = $2`, [x.nd.id, b.id]);
    return { sao: b.co };
  });
