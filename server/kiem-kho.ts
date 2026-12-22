// Luật riêng của phiếu kiểm kho: số trên sổ lúc đếm phải có thật, và kho đổi trong lúc kiểm thì phải hỏi lại người đếm.
import { docThapPhan, ghiThapPhan } from '../shared/tinh.ts';
import type { Tx } from './db.ts';
import { Loi, vuong } from './loi.ts';
import type { BangTon } from './so-cai.ts';

export interface DongDem {
  donVi: string;
  hang: string;
  ten: string;
  /** Số trên sổ mà người đếm lấy làm mốc. */
  dem: number;
  /** Người đếm đã thấy tồn hiện nay là số này và xác nhận mình đếm trước khi kho đổi. */
  xacNhan?: number | null;
}

/**
 * Hai người cùng đếm một món rồi cùng gửi phiếu: phần lệch chỉ được ghi một lần.
 * Mốc phải là một mức tồn đã có từ lần kiểm gần nhất trở đi; không phải thì phiếu này đếm trước lần kiểm đó, hoặc mốc là số không có thật.
 */
async function chanMocLa(t: Tx, cn: string, d: DongDem) {
  const [k] = await t.q<{ stt: number; ma_chung_tu: string }>(
    `select k.stt, k.ma_chung_tu from the_kho k join chung_tu c on c.id = k.chung_tu_id
      where k.chi_nhanh_id = $1 and k.hang_hoa_id = $2 and k.loai = 'kiem_kho' and k.so_luong <> 0 and c.trang_thai <> 'huy' order by k.stt desc limit 1`,
    [cn, d.hang],
  );
  const [co] = await t.q('select 1 from the_kho where chi_nhanh_id = $1 and hang_hoa_id = $2 and stt >= $3 and ton_cuoi = $4 limit 1', [
    cn,
    d.hang,
    k?.stt ?? 0,
    d.dem,
  ]);
  if (co || (!k && !d.dem)) return;
  throw vuong(
    k
      ? `${d.ten} vừa được kiểm ở phiếu ${k.ma_chung_tu}. Hãy mở lại phiếu để lấy số tồn mới rồi đếm lại`
      : `${d.ten}: số tồn trên sổ của phiếu này không đúng. Hãy bỏ dòng đó, thêm lại rồi đếm lại`,
  );
}

/** Gọi sau khi đã khóa tồn. Kho có đổi so với mốc thì trả về danh sách để màn hình hỏi: đếm trước hay sau khi kho đổi. */
export async function soatKiemKho(t: Tx, cn: string, bang: BangTon, dong: DongDem[]) {
  for (const d of dong) await chanMocLa(t, cn, d);
  const bangNhau = (n: number | null | undefined, sl: bigint) => n !== null && n !== undefined && docThapPhan(n.toFixed(3), 3) === sl;
  const doi = dong.filter((d) => {
    const nay = bang.get(d.hang)!.sl;
    return !bangNhau(d.dem, nay) && !bangNhau(d.xacNhan, nay);
  });
  if (!doi.length) return;
  throw new Loi(409, `Kho vừa thay đổi trong lúc kiểm: ${doi.map((d) => d.ten).join(', ')}. Hãy xác nhận đã đếm trước hay sau khi thay đổi`, {
    kho_doi: doi.map((d) => ({ don_vi_id: d.donVi, ten: d.ten, truoc: d.dem, nay: Number(ghiThapPhan(bang.get(d.hang)!.sl, 3)) })),
  });
}
