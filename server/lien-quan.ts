// Đứng ở một phiếu, một phiếu thu chi, một khách mà thấy mọi thứ liên quan tới nó. Chỉ đọc, không giữ con số riêng nào.
import type { DangCo, NoiCuaPhieu, NoiCuaQuy, VoucherCuaKhach } from '../shared/kieu-noi.ts';
import { caCuaPhieu } from './ca.ts';
import { HAN_CHO } from './dot-voucher.ts';
import { HO_DON } from './hang.ts';
import { HD_VOUCHER, VOUCHER_CON, VOUCHER_HET_LUOT, voucherTangHet } from './khuyen-mai-ban.ts';
import { co, type NguCanh } from './ngu-canh.ts';
import { DA_VE, PHIEU_CK } from './tien-ve.ts';
import { duocLoai } from './xem-phieu.ts';

/** Vài ô của một dòng, gói thành một đối tượng để gửi ra màn hình. */
const goi = (b: string, ...cot: string[]) => `json_build_object(${['id', 'ma', ...cot].map((c) => `'${c}', ${b}.${c}`).join(', ')})`;
const mang = (tu: string, b: string, sap: string, ...cot: string[]) => `coalesce((select json_agg(${goi(b, ...cot)} order by ${sap}) ${tu}), '[]')`;

/** Các phiếu nối với phiếu `id`, ngoài phiếu gốc, phiếu trả, phiếu đổi và tiền đã có sẵn trong chi tiết. */
export async function noiPhieu(x: NguCanh, id: string): Promise<NoiCuaPhieu> {
  const [r] = await x.db.q<NoiCuaPhieu>(
    `select ${
      co(x, 'bao_hanh.sua')
        ? mang(
            'from sua_chua s where s.id = c.sua_chua_id or s.dong_id in (select y.id from chung_tu_dong y where y.chung_tu_id = c.id)',
            's',
            's.tao_luc, s.ma',
            'trang_thai',
            'ten_hang',
          )
        : `'[]'::json`
    } as sua_chua,
      (select ${goi('t')} from chung_tu t where t.id = c.thay_cho_id) as thay_cho,
      (select ${goi('t')} from chung_tu t where t.thay_cho_id = c.id order by t.tao_luc desc limit 1) as thay_boi,
      ${mang('from gop_don g join chung_tu t on t.id = g.don_cu_id where g.don_moi_id = c.id', 't', 't.thoi_gian, t.ma')} as gop_tu,
      (select ${goi('t')} from gop_don g join chung_tu t on t.id = g.don_moi_id where g.don_cu_id = c.id) as gop_vao,
      (select ${goi('t')} from chung_tu t where t.id = c.cho_don_id) as cho_don,
      ${mang(`from chung_tu t where t.trang_thai <> 'huy' and t.cho_don_id in ${HO_DON('c.id')}`, 't', 't.thoi_gian, t.ma', 'trang_thai')} as dat_ncc,
      (select coalesce(sum(p.diem), 0)::int from so_diem p where p.chung_tu_id = c.id and not p.dung) as diem_cong,
      ${co(x, 'khach.sua') ? `(select json_build_object('trang_thai', z.trang_thai, 'luc', coalesce(z.gui_luc, z.luc), 'ghi_chu', z.ghi_chu) from tin_zalo z where c.loai = 'HD' and z.so_goc = split_part(c.ma, '.', 1))` : 'null'} as tin_zalo,
      ${mang('from chung_tu_khuyen_mai m join khuyen_mai k on k.id = m.khuyen_mai_id where m.chung_tu_id = c.id', 'k', 'k.ten, k.id', 'ten')} as khuyen_mai_ds
     from chung_tu c where c.id = $1`,
    [id],
  );
  return r!;
}

/** Phiếu thu chi `id` sinh ra từ việc gì: sửa chữa, trả lương, bán voucher, kết ca, hay để hủy một phiếu khác. */
export async function noiQuy(x: NguCanh, id: string): Promise<NoiCuaQuy> {
  const [r] = await x.db.q<NoiCuaQuy>(
    `select (select ${goi('s')} from sua_chua s where s.phieu_id = p.id) as sua_chua,
      (select json_build_object('ky', to_char(b.thang, 'MM/YYYY')) from bang_luong b where b.id = p.bang_luong_id) as bang_luong,
      coalesce((select json_agg(json_build_object('ma', v.ma) order by v.ma) from voucher v where v.phieu_id = p.id), '[]') as voucher,
      (select json_build_object('id', a.id, 'nguoi_dung_id', u.id, 'nguoi', u.ten, 'ket_luc', a.ket_luc, 'lech', a.tien_dem - a.tien_phai_co) from ca_lam a join nguoi_dung u on u.id = a.nguoi_dung_id where a.id = p.ca_lech_id) as ca,
      (select case when h.bat_tu is not null and ${PHIEU_CK} then ${DA_VE} end from cau_hinh_tien_ve h) as da_ve,
      coalesce((select json_agg(json_build_object('id', v.id, 'luc', coalesce(v.luc_ngan_hang, v.thoi_gian), 'so_tien', v.so_tien) order by k.tao_luc) from khop_tien k join tien_ve v on v.id = k.tien_ve_id where k.phieu_id = p.id and k.go_luc is null), '[]') as tien_ve,
      (select ${goi('g')} from phieu_quy g where g.id = p.dao_cua_id) as huy_cua, (select ${goi('g')} from phieu_quy g where g.dao_cua_id = p.id) as huy_boi
     from phieu_quy p where p.id = $1`,
    [id],
  );
  return { ...r!, trong_ca: await caCuaPhieu(x, id), voucher: r!.voucher.map((v) => ({ ma: cheMa(x, v.ma) })) };
}

/** Mã voucher dùng được như tiền, nên người không được làm khuyến mại chỉ thấy đủ để đối chiếu với tờ phiếu khách cầm. */
const cheMa = (x: NguCanh, ma: string) => (co(x, 'khuyen_mai.sua') ? ma : `***${ma.slice(-3)}`);

/** Voucher của một khách: được tặng, đã mua, tặng kèm hóa đơn của khách, hoặc khách đã đưa ra dùng. */
export async function voucherCuaKhach(x: NguCanh, khach: string): Promise<VoucherCuaKhach[]> {
  const ds = await x.db.q<VoucherCuaKhach>(
    `select v.id, v.ma, v.dot, v.kieu, v.giam, v.giam_toi_da, v.don_tu, nullif(v.den_ngay::text, '${HAN_CHO}') as den_ngay, v.gia_ban,
        case when ${VOUCHER_HET_LUOT} then 'da_dung' when not v.hoat_dong then 'ngung' when ${VOUCHER_CON} then 'con' else 'het_han' end as tinh_trang,
        ${mang(`from ${HD_VOUCHER} m join chung_tu h on h.id = m.chung_tu_id where m.voucher_id = v.id and h.doi_tac_id = $1 and h.trang_thai <> 'huy'`, 'h', 'h.thoi_gian desc')} as dung_o,
        (select ${goi('g')} from chung_tu g where g.id = v.tang_cho_id and g.chi_nhanh_id = $2) as tang_kem,
        (select ${goi('p')} from phieu_quy p where p.id = v.phieu_id and p.chi_nhanh_id = $2) as phieu_ban
       from voucher v where v.id in (select w.id from voucher w where w.khach_id = $1 union select w.id from chung_tu g join voucher w on w.tang_cho_id = g.id where g.doi_tac_id = $1
          union select m.voucher_id from chung_tu h join ${HD_VOUCHER} m on m.chung_tu_id = h.id where h.doi_tac_id = $1 and h.trang_thai <> 'huy')
      order by v.phat_hanh_luc desc nulls last, v.tao_luc desc, v.ma limit 500`,
    [khach, x.cn],
  );
  // Khách trả bớt hàng thì mã tặng kèm có thể hết hiệu lực: hỏi đúng luật mà quầy dùng khi khách đưa mã.
  const het = new Set<string>();
  for (const hd of new Set(ds.flatMap((v) => (v.tinh_trang === 'con' && v.tang_kem ? [v.tang_kem.id] : []))))
    for (const v of await voucherTangHet(x.db, hd)) het.add(v);
  return ds.map((v) => ({ ...v, ma: cheMa(x, v.ma), tinh_trang: v.tinh_trang === 'con' && het.has(v.id) ? 'tra_hang' : v.tinh_trang }));
}

/** Việc còn dở với một khách, nhà cung cấp, bên giao. Mỗi con số chỉ gửi cho người xem được danh sách của nó. */
export async function dangCo(x: NguCanh, d: { id: string; loai: string }): Promise<DangCo> {
  const kq: DangCo = {};
  const dem = async (tu: string) => (await x.db.q<{ n: number }>(`select count(*)::int as n ${tu}`, [d.id]))[0]!.n;
  const don = d.loai === 'khach' ? 'DH' : 'DN';
  if (d.loai !== 'giao_hang' && duocLoai(x, don)) {
    const [r] = await x.db.q<{ don_cho: number; coc_con: number }>(
      `select count(*)::int as don_cho, coalesce(sum(c.coc_con), 0)::bigint as coc_con from chung_tu c
        where c.doi_tac_id = $1 and c.loai = '${don}' and c.trang_thai in ('cho','mot_phan') and ($2::uuid is null or $2 in (c.nguoi_tao_id, c.nguoi_ban_id))`,
      [d.id, co(x, 'chung_tu.xem_het') ? null : x.nd.id],
    );
    Object.assign(kq, d.loai === 'khach' ? r : { don_cho: r!.don_cho });
  }
  const DANG_GIAO = `g.trang_thai in ('cho_giao','dang_giao','dang_hoan')`;
  if (d.loai !== 'ncc' && co(x, 'giao_hang.sua'))
    kq.dang_giao = await dem(
      d.loai === 'khach'
        ? `from giao_hang g join chung_tu c on c.id = g.chung_tu_id where c.doi_tac_id = $1 and ${DANG_GIAO}`
        : `from giao_hang g where g.doi_tac_id = $1 and ${DANG_GIAO}`,
    );
  if (d.loai !== 'khach') return kq;
  if (co(x, 'bao_hanh.sua')) kq.dang_sua = await dem(`from sua_chua s where s.doi_tac_id = $1 and s.trang_thai in ('tiep_nhan','dang_sua','xong')`);
  kq.voucher_con = (await voucherCuaKhach(x, d.id)).filter((v) => v.tinh_trang === 'con').length;
  return kq;
}
