// Đếm lần gõ sai mật khẩu và hỏi lại mật khẩu đang dùng trước việc quan trọng.
import { SAI_TOI_DA } from './an-ninh.ts';
import type { Tx } from './db.ts';
import { Loi } from './loi.ts';
import { dungMatKhau } from './mat-khau.ts';
import type { NguCanh } from './ngu-canh.ts';
import { xepHang } from './xep-hang.ts';

/** Máy này đã từng vào đúng mật khẩu của người này chưa. Máy quen đếm lần sai riêng, để người ở máy khác không khóa được chủ. */
export const mayQuen = async (t: Tx, nguoi: string, may: string | null | undefined) =>
  may
    ? (
        await t.q<{ mk_khoa_den: Date | null }>('select mk_khoa_den from thiet_bi_nguoi where thiet_bi_id = $1 and nguoi_dung_id = $2', [may, nguoi])
      )[0]
    : undefined;

/** Ghi một lần sai mật khẩu, đủ năm lần thì khóa 5 phút. Mọi máy lạ dùng chung một số đếm, nên đổi máy hay đổi mạng không được thử thêm. */
export async function demSai(t: Tx, nguoi: string, may: string | null | undefined) {
  const [s] = may
    ? await t.q<{ khoa: boolean }>(
        `update thiet_bi_nguoi set mk_sai = case when mk_sai + 1 >= $3 then 0 else mk_sai + 1 end,
                mk_khoa_den = case when mk_sai + 1 >= $3 then now() + interval '5 minutes' else mk_khoa_den end
          where thiet_bi_id = $1 and nguoi_dung_id = $2 returning mk_khoa_den > now() as khoa`,
        [may, nguoi, SAI_TOI_DA],
      )
    : await t.q<{ khoa: boolean }>(
        `update nguoi_dung set sai_lien_tiep = case when sai_lien_tiep + 1 >= $2 then 0 else sai_lien_tiep + 1 end,
                khoa_den = case when sai_lien_tiep + 1 >= $2 then now() + interval '5 minutes' else khoa_den end
          where id = $1 returning khoa_den > now() as khoa`,
        [nguoi, SAI_TOI_DA],
      );
  return !!s?.khoa;
}

/** Hỏi lại mật khẩu đang dùng. Chung hàng với màn đăng nhập nên cũng chỉ thử được năm lần. */
export const hoiMatKhau = (x: NguCanh, mk: string) =>
  xepHang(x.nd.tenDangNhap, async () => {
    const { nd, db, thietBi } = x;
    const [n] = await db.q<{ mat_khau: string; khoa_den: Date | null; ma2_bat: boolean }>(
      'select mat_khau, khoa_den, ma2_bat from nguoi_dung where id = $1',
      [nd.id],
    );
    const quen = await mayQuen(db, nd.id, thietBi);
    const khoaDen = quen ? quen.mk_khoa_den : n?.khoa_den;
    if (khoaDen && khoaDen > new Date()) throw new Loi(403, 'Nhập sai mật khẩu nhiều lần. Hãy thử lại sau 5 phút');
    if (!n || !(await dungMatKhau(mk, n.mat_khau))) {
      await demSai(db, nd.id, quen ? thietBi : undefined);
      throw new Loi(400, 'Mật khẩu đang dùng chưa đúng');
    }
    return n;
  });
