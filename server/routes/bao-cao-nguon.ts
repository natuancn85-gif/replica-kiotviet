// Nguồn của các con số trong báo cáo: bấm vào một số thì hỏi ở đây ra đúng những phiếu, những dòng nợ đã cộng thành số đó.
// Hóa đơn, phiếu trả, đơn đặt ở /phieu-ban, phiếu thu chi ở /thu-chi (bao-cao.ts); còn lại ở tệp này.
import type { Hono } from 'hono';
import { z } from 'zod';
import type { DongNoKy, PhieuNguon } from '../../shared/kieu.ts';
import { canGiaNhap, dauNgay, hetNgay, locDoiTac, locPhieuCoHang, locTheoDoiTac, locTheoHang, phanKy, phanRieng, trongKy } from '../bao-cao.ts';
import { type Bien, can, co } from '../ngu-canh.ts';
import { docKy, docLoc, locKy, sapXep, tenNguoi, trang, zId } from './chung.ts';

const [TU, DEN] = [dauNgay(2), hetNgay(3)];
const ky = (cot: string) => `${cot} >= ${TU} and ${cot} < ${DEN}`;

/** Phiếu tính tiền: cộng tiền của phiếu, phiếu kỳ trước bị hủy trong kỳ này thì trừ. Phiếu tạm bị bỏ chưa hề vào kho nên không tính. */
const THEO_TIEN: Record<string, string> = {
  PN: `c.loai = 'PN' and (c.trang_thai <> 'huy' or exists (select 1 from the_kho k where k.chung_tu_id = c.id))`,
  TN: `c.loai = 'TN' and (c.trang_thai <> 'huy' or exists (select 1 from the_kho k where k.chung_tu_id = c.id))`,
  DV: `c.loai = 'DV' and exists (select 1 from loai_thu_chi t where t.id = c.loai_thu_chi_id and t.hach_toan)`,
};
/** Phiếu tính giá vốn: cộng đúng các dòng thẻ kho của kỳ. `chenh` là phần sổ kho ghi thêm khi nhập bù cho hàng đã bán lúc kho âm. */
const THEO_KHO: Record<string, [dk: string, gt: string]> = {
  XH: [`c.loai = 'XH' and c.loai_xuat = ''`, 'k.gia_tri'],
  XN: [`c.loai = 'XH' and c.loai_xuat = 'noi_bo'`, 'k.gia_tri'],
  KK: [`c.loai = 'KK'`, 'k.gia_tri'],
  chenh: ['k.dieu_chinh <> 0', 'k.dieu_chinh'],
};

const zLocNo = z
  .object({
    loai: z.enum(['chiet_khau', 'phi_giao', 'sua_chua']),
    doi_tuong: z.enum(['khach', 'ncc', 'giao_hang']),
    phia: z.enum(['tang', 'giam']),
  })
  .partial();

export function routeBaoCaoNguon(app: Hono<Bien>) {
  app.get('/api/bao-cao/phieu-ky', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const loai = z.enum(['PN', 'TN', 'DV', 'XH', 'XN', 'KK', 'chenh']).parse(c.req.query('loai'));
    if (loai === 'PN' || loai === 'TN') canGiaNhap(x);
    if (loai === 'chenh') can(x, 'gia_von.xem', 'Bạn không có quyền xem giá vốn');
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const l = locKy(x.cn, tu, den);
    const dau = phanKy(TU, DEN);
    const kho = THEO_KHO[loai];
    if (kho) {
      l.them(`k.chi_nhanh_id = $1 and ${ky('k.thoi_gian')} and ${kho[0]}`);
      locTheoHang(l, 'k.hang_hoa_id', b, tim.hang);
    } else {
      // Phiếu vừa lập vừa hủy trong kỳ không góp gì vào số vừa bấm nên không kể ra.
      l.them(`c.chi_nhanh_id = $1 and c.trang_thai in ('hoan_thanh','huy') and ${trongKy(TU, DEN)} and ${dau} <> 0 and ${THEO_TIEN[loai]!}`);
      locPhieuCoHang(l, 'c.id', b, tim.hang);
    }
    if (b.nguoi_tao) l.them('c.nguoi_tao_id = ?', b.nguoi_tao);
    // Phiếu mua dịch vụ ghi vào đúng một loại chi phí.
    if (c.req.query('loai_phi')) l.them('c.loai_thu_chi_id = ?', zId.parse(c.req.query('loai_phi')));
    locTheoDoiTac(l, 'c.doi_tac_id', b, tim.doiTac);
    // Phiếu nhập, trả nhập ghi tiền của cả phiếu. Đang xem riêng một món thì kèm số lượng và tiền của món đó.
    const phan = kho ? null : phanRieng(b, tim.hang);
    const nen = kho
      ? `with s as (select c.id, ${dau} as dau, -sum(k.so_luong) as so_luong, -sum(${kho[1]}) as so_tien, null::bigint as tien_rieng from the_kho k join chung_tu c on c.id = k.chung_tu_id ${l.sql}
          group by c.id having sum(k.so_luong) <> 0 or sum(${kho[1]}) <> 0)`
      : `with s as (select c.id, ${dau} as dau, ${dau} * m.sl as so_luong, ${dau} * c.tong as so_tien, ${dau} * m.tien as tien_rieng
          from chung_tu c cross join lateral ${phan ? l.danhSo(phan.sql, ...phan.ts) : '(select null::numeric as sl, null::bigint as tien)'} m ${l.sql})`;
    const [tong] = await x.db.q<{ tong_so: number; so_phieu: number; so_luong: string | null; so_tien: number; tien_rieng: number | null }>(
      `${nen} select count(*)::int as tong_so, coalesce(sum(greatest(s.dau, 0)),0)::int as so_phieu, sum(s.so_luong)::text as so_luong, round(coalesce(sum(s.so_tien),0))::bigint as so_tien,
          sum(s.tien_rieng)::bigint as tien_rieng from s`,
      l.ts,
    );
    const dong = await x.db.q<PhieuNguon>(
      `${nen} select c.id, c.ma, case when c.loai = 'XH' and c.loai_xuat = 'noi_bo' then 'XN' else c.loai end as loai, c.thoi_gian, c.trang_thai, s.dau, d.loai as doi_tac_loai, d.ma as doi_tac_ma,
          coalesce(d.ten, nullif(c.nguoi_nhan, '')) as doi_tac, c.nguoi_nop_id, ${tenNguoi('c.nguoi_tao_id')} as nguoi_tao, c.ghi_chu, s.so_luong::text as so_luong, round(s.so_tien)::bigint as so_tien, s.tien_rieng
        from s join chung_tu c on c.id = s.id left join doi_tac d on d.id = c.doi_tac_id
        ${sapXep(c, { ma: 'c.ma', thoi_gian: 'c.thoi_gian', so_luong: 's.so_luong', so_tien: 's.so_tien', tien_rieng: 's.tien_rieng' }, 'c.thoi_gian desc, c.ma desc')} ${trang(c)}`,
      l.ts,
    );
    const { tong_so, ...con } = tong!;
    // Giá trị hàng ra khỏi kho là giá vốn, nên người không được xem giá vốn thì không nhận ô này.
    const giau = !!kho && !co(x, 'gia_von.xem');
    const bo = <T extends { so_tien?: number }>(r: T) => (giau ? { ...r, so_tien: undefined } : r);
    return c.json({ dong: dong.map(bo), tong_so, tong: bo(con) });
  });

  // Dòng sổ nợ của kỳ: theo một loại (chiết khấu lúc trả nợ, phí giao hàng, tiền sửa máy ghi nợ), hoặc phần tăng, phần giảm ở báo cáo Công nợ.
  app.get('/api/bao-cao/no-ky', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { tu, den } = docKy(c);
    const r = zLocNo.parse(Object.fromEntries(Object.entries(c.req.query()).filter(([, v]) => v !== '')));
    // Không chọn loại thì sổ nợ nhà cung cấp có tiền của từng phiếu nhập, nên cần quyền như lúc xem phiếu nhập.
    if (!r.loai && (r.doi_tuong ?? 'ncc') === 'ncc') canGiaNhap(x);
    const { b, tim } = docLoc(c);
    const l = locKy(x.cn, tu, den).them(`d.chi_nhanh_id = $1 and ${ky('s.thoi_gian')}`);
    if (r.loai) l.them('s.loai = ?', r.loai);
    if (r.doi_tuong) l.them('d.loai = ?', r.doi_tuong);
    if (r.phia) l.them(r.phia === 'tang' ? 's.so_tien > 0' : 's.so_tien < 0');
    locDoiTac(l, b, tim.doiTac);
    const TU_NO = 'from so_no s join doi_tac d on d.id = s.doi_tac_id';
    const [tong] = await x.db.q<{ tong_so: number; so_tien: number }>(
      `select count(*)::int as tong_so, coalesce(sum(s.so_tien),0)::bigint as so_tien ${TU_NO} ${l.sql}`,
      l.ts,
    );
    const dong = await x.db.q<DongNoKy>(
      `select s.stt as id, s.thoi_gian, s.loai, d.loai as doi_tuong, d.ma as doi_tac_ma, d.ten as doi_tac, s.ma, coalesce(s.chung_tu_id, (select h.id from chung_tu h where h.ma = s.ma)) as mo_phieu_id,
          s.phieu_id, s.sua_chua_id, p.da_huy, s.so_tien, s.du_cuoi, s.ghi_chu
        ${TU_NO} left join phieu_quy p on p.id = s.phieu_id ${l.sql} ${sapXep(c, { thoi_gian: 's.thoi_gian', so_tien: 's.so_tien' }, 's.stt desc')} ${trang(c)}`,
      l.ts,
    );
    return c.json({ dong, tong_so: tong!.tong_so, tong: { so_tien: tong!.so_tien } });
  });
}
