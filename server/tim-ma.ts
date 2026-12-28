// Lịch sử thao tác, ghi chú, nội dung thu chi là câu chữ, trong câu chỉ ghi mã và tên người. Ở đây tra mã, tra tên ra thứ mở được, đúng phần người hỏi được xem.
import type { MaMo, NguoiLam } from '../shared/kieu-noi.ts';
import { type Quyen, XEM_NGUOI } from '../shared/quyen.ts';
import { duocXem } from './ho-so.ts';
import { Loi } from './loi.ts';
import { can, co, type NguCanh } from './ngu-canh.ts';
import { duocLoai } from './xem-phieu.ts';

const TU: { sql: string; quyen: Quyen[] }[] = [
  { sql: `select p.ma, 'quy' as loai, p.id from phieu_quy p where p.ma = any($1::text[]) and p.chi_nhanh_id = $2`, quyen: ['quy.xem'] },
  { sql: `select s.ma, 'sua' as loai, s.id from sua_chua s where s.ma = any($1::text[]) and s.chi_nhanh_id = $2`, quyen: ['bao_hanh.sua'] },
  { sql: `select h.ma, 'hang' as loai, h.id from hang_hoa h where h.ma = any($1::text[])`, quyen: ['hang.xem'] },
  { sql: `select k.ma, 'km' as loai, k.id from khuyen_mai k where k.ma = any($1::text[])`, quyen: ['khuyen_mai.sua'] },
  { sql: `select d.ma, 'dot' as loai, d.id from dot_voucher d where d.ma = any($1::text[])`, quyen: ['khuyen_mai.sua'] },
  { sql: `select v.ma, 'voucher' as loai, v.id from voucher v where v.ma = any($1::text[])`, quyen: ['khuyen_mai.sua'] },
  {
    sql: `select n.ma, 'nhan_vien' as loai, n.id from nhan_vien n where n.ma = any($1::text[]) and exists (select 1 from nhan_vien_chi_nhanh k where k.nhan_vien_id = n.id and k.chi_nhanh_id = $2)`,
    quyen: ['cham_cong.sua', 'luong.xem'],
  },
];
/** Phiếu của người khác vẫn trả về: bấm vào thì màn hình nói rõ là chỉ xem được phiếu của mình. */
export async function timMa(x: NguCanh, ma: string[]): Promise<MaMo[]> {
  const cau = [
    `select c.ma, case c.loai_xuat when 'noi_bo' then 'XN' else c.loai end as loai, c.id, true as phieu from chung_tu c where c.ma = any($1::text[]) and $2 in (c.chi_nhanh_id, c.chi_nhanh_den_id)`,
    `select d.ma, d.loai, d.id, false from doi_tac d where d.ma = any($1::text[]) and d.chi_nhanh_id = $2`,
    ...TU.filter((t) => t.quyen.some((q) => co(x, q))).map((t) => `select z.ma, z.loai, z.id, false from (${t.sql}) z`),
  ];
  const ds = await x.db.q<MaMo & { phieu: boolean }>(cau.join(' union all '), [ma, x.cn]);
  const DOI_TAC = ['khach', 'ncc', 'giao_hang'];
  return ds.filter((d) => (d.phieu ? duocLoai(x, d.loai) : !DOI_TAC.includes(d.loai) || duocXem(x, d.loai))).map(({ phieu: _, ...d }) => d);
}

/**
 * Người mang tên này: chủ, người của chi nhánh, hoặc người từng làm gì ở chi nhánh, kể cả đã nghỉ. Phiếu chỉ hiện tên nên hỏi theo tên;
 * hai người trùng tên thì trả cả hai để người xem tự chọn.
 */
export async function nguoiTen(x: NguCanh, ten: string): Promise<NguoiLam[]> {
  if (ten !== x.nd.ten && !XEM_NGUOI.some((q) => co(x, q))) throw new Loi(403, 'Bạn chỉ xem được phần của mình');
  const hoSo = co(x, 'cham_cong.sua') || co(x, 'luong.xem');
  const ds = await x.db.q<NguoiLam>(
    `select n.id, n.ten, v.ten as vai_tro, n.hoat_dong, ${co(x, 'thiet_lap.sua') ? 'n.ten_dang_nhap' : 'null'} as ten_dang_nhap,
        ${hoSo ? `(select h.ma from nhan_vien h where h.nguoi_dung_id = n.id and exists (select 1 from nhan_vien_chi_nhanh k where k.nhan_vien_id = h.id and k.chi_nhanh_id = $2))` : 'null'} as ma_nv
       from nguoi_dung n join vai_tro v on v.ma = n.vai_tro
      where n.ten = $1 and (n.vai_tro = 'chu' or exists (select 1 from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = $2)
         or exists (select 1 from nhat_ky k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = $2))
      order by n.hoat_dong desc, n.tao_luc, n.id`,
    [ten, x.cn],
  );
  return XEM_NGUOI.some((q) => co(x, q)) ? ds : ds.filter((n) => n.id === x.nd.id);
}
/** Số phiếu từng loại người này đã lập, đúng bằng số dòng danh sách phiếu cho ra khi lọc theo người đó. */
export async function soPhieuDaLap(x: NguCanh, id: string): Promise<{ loai: string; so: number }[]> {
  if (id !== x.nd.id) can(x, 'chung_tu.xem_het');
  if (!(await x.db.q('select 1 from nguoi_dung where id = $1', [id])).length) throw new Loi(404, 'Không thấy người dùng này');
  const minh = co(x, 'chung_tu.xem_het') ? '' : 'and ($2 in (c.nguoi_tao_id, c.nguoi_ban_id) or c.chi_nhanh_den_id = $1)';
  const ds = await x.db.q<{ loai: string; so: number }>(
    `select case c.loai_xuat when 'noi_bo' then 'XN' else c.loai end as loai, count(*)::int as so from chung_tu c
      where (c.chi_nhanh_id = $1 or (c.loai = 'CH' and c.chi_nhanh_den_id = $1 and c.trang_thai <> 'tam')) and coalesce(c.lap_tam_boi_id, c.nguoi_tao_id) = $2 ${minh} group by 1`,
    [x.cn, id],
  );
  return ds.filter((d) => duocLoai(x, d.loai));
}
