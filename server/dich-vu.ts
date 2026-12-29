// Mua dịch vụ: điện, nước, thuê mặt bằng, sửa chữa. Chứng từ DV không có dòng hàng và không đụng kho.
// Chi phí tính một lần, từ chính phiếu DV vào ngày của phiếu. Tiền trả lúc lập và lần trả nợ về sau chỉ làm đổi quỹ và nợ.
import { z } from 'zod';
import type { ChiTietDichVu, PhieuDichVu } from '../shared/kieu.ts';
import type { Quyen } from '../shared/quyen.ts';
import { zTien } from './chung-tu.ts';
import type { Tx } from './db.ts';
import { Loi, sai } from './loi.ts';
import { co, motLan, type NguCanh, nhatKy, tien } from './ngu-canh.ts';
import { chen, daGhi, kiemDoiTac } from './phieu-chung.ts';
import { ghiNo, ghiQuy, layMa } from './so-cai.ts';
import { COT_NGUOI, cheNguoi, kiemLoai, kiemNguoi, kiemNguoiLam, NOI_NGUOI, zChu } from './thu-chi.ts';

const zId = z.uuid();
export const QUYEN_DV: Quyen[] = ['nhap.tao', 'quy.lap'];
export const canDichVu = (x: NguCanh) => {
  if (!QUYEN_DV.some((q) => co(x, q))) throw new Loi(403, 'Bạn không có quyền xem, lập phiếu mua dịch vụ');
};

export const zDichVu = z.object({
  khoa_lap: zId,
  loai_thu_chi_id: z.uuid('Chưa chọn loại chi'),
  doi_tuong: z.enum(['ncc', 'khac']).default('ncc'),
  nguoi_id: zId.nullish(),
  nguoi: zChu,
  tong: zTien.min(1, 'Số tiền cần thanh toán phải lớn hơn 0'),
  da_tra: zTien,
  phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat'),
  tai_khoan_id: zId.nullish(),
  so_ngoai: zChu,
  ghi_chu: z.string().trim().max(500).default(''),
  nguoi_lam_id: zId.nullish(),
  cho_quy_am: z.boolean().default(false),
});

async function ghiDichVu(t: Tx, x: NguCanh, b: z.infer<typeof zDichVu>) {
  const cu = await daGhi(t, x, b.khoa_lap);
  if (cu) return cu;
  const conNo = b.tong - b.da_tra;
  if (conNo < 0) throw sai('Số tiền thanh toán lớn hơn số cần thanh toán');
  const ncc = b.doi_tuong === 'ncc' ? await kiemDoiTac(t, x, b.nguoi_id, 'ncc', true) : null;
  if (conNo > 0 && !ncc) throw sai('Chưa trả đủ thì phải chọn nhà cung cấp để ghi nợ');
  if (b.doi_tuong === 'khac' && b.nguoi_id && !co(x, 'quy.lap')) throw new Loi(403, 'Bạn không có quyền dùng danh bạ người nộp, nhận. Hãy gõ tên');
  const nguoi = ncc ? { ten: ncc.ten, nguoiNop: null } : await kiemNguoi(t, x, b);
  const loai = await kiemLoai(t, b.loai_thu_chi_id, 'chi');
  const nguoiLam = await kiemNguoiLam(t, x, b.nguoi_lam_id);
  const ma = await layMa(t, 'DV');
  const id = await chen(t, 'chung_tu', {
    khoa_lap: b.khoa_lap,
    loai: 'DV',
    ma,
    trang_thai: 'hoan_thanh',
    chi_nhanh_id: x.cn,
    doi_tac_id: ncc?.id,
    nguoi_nop_id: nguoi.nguoiNop,
    nguoi_nhan: ncc ? '' : nguoi.ten,
    nguoi_tao_id: x.nd.id,
    nguoi_lam_id: nguoiLam,
    loai_thu_chi_id: loai.id,
    tien_hang: b.tong,
    tong: b.tong,
    da_tra: b.da_tra,
    so_ngoai: b.so_ngoai,
    ghi_chu: b.ghi_chu,
  });
  if (ncc) await ghiNo(t, { doiTac: ncc.id, loai: 'mua_dich_vu', soTien: conNo, chungTu: id, ma });
  if (b.da_tra)
    await ghiQuy(t, {
      chiNhanh: x.cn,
      chieu: 'chi',
      soTien: b.da_tra,
      loai: 'mua_dich_vu',
      phuongThuc: b.phuong_thuc,
      taiKhoan: b.tai_khoan_id,
      doiTac: ncc?.id,
      nguoi: nguoi.ten,
      nguoiNop: nguoi.nguoiNop,
      doiTuong: b.doi_tuong,
      loaiThuChi: loai.id,
      nguoiLam,
      chungTu: id,
      dienGiai: `Mua dịch vụ ${ma}: ${loai.ten}`,
      nguoiTao: x.nd.id,
      choQuyAm: b.cho_quy_am,
    });
  await nhatKy(t, x, 'mua_dich_vu', `Mua dịch vụ ${ma}, ${loai.ten}, ${tien(b.tong)}${conNo ? `, còn nợ ${tien(conNo)}` : ''}`, id);
  return { id, ma };
}
export function muaDichVu(x: NguCanh, b: z.infer<typeof zDichVu>) {
  canDichVu(x);
  return motLan(x, (t) => ghiDichVu(t, x, b));
}

// ---------------------------------------------------------------- xem

export const TU_DV = `from chung_tu c join loai_thu_chi l on l.id = c.loai_thu_chi_id join nguoi_dung n on n.id = c.nguoi_tao_id left join nguoi_dung m on m.id = c.nguoi_lam_id ${NOI_NGUOI('c', 'null::uuid')}`;
/** Số chưa trả tính lúc lập phiếu; các lần trả nợ sau không gắn với từng phiếu, giống phiếu nhập hàng. */
export const CON_NO = `case when c.trang_thai = 'huy' then 0 else c.tong - c.da_tra end`;
export const COT_DV = `c.id, c.ma, c.thoi_gian, c.trang_thai, c.loai_thu_chi_id, l.ten as loai_chi, l.hach_toan, case when c.doi_tac_id is null then 'khac' else 'ncc' end as doi_tuong, c.doi_tac_id, c.nguoi_nop_id,
  coalesce(d.ten, c.nguoi_nhan) as nguoi, ${COT_NGUOI}, c.tong, c.da_tra, ${CON_NO} as con_no, c.so_ngoai, c.ghi_chu, n.ten as nguoi_tao, coalesce(m.ten, n.ten) as nguoi_lam ${TU_DV}`;

export async function chiTietDichVu(x: NguCanh, id: string): Promise<ChiTietDichVu | null> {
  const [r] = await x.db.q<PhieuDichVu>(`select ${COT_DV} where c.id = $1`, [id]);
  if (!r) return null;
  const tra_sau = r.con_no
    ? await x.db.q<ChiTietDichVu['tra_sau'][number]>(
        `select p.id, p.ma, p.so_tien, p.thoi_gian from phieu_quy p where p.doi_tac_id = $1 and p.loai = 'tra_no' and not p.da_huy and p.dao_cua_id is null and p.thoi_gian >= $2 order by p.thoi_gian, p.ma limit 20`,
        [r.doi_tac_id, r.thoi_gian],
      )
    : [];
  return { ...cheNguoi(x, r, r.doi_tuong), tra_sau };
}

/**
 * Chi phí từ phiếu mua dịch vụ, mỗi dòng có `luc`, `tien`, `chi_nhanh_id`, `ten` loại chi. Hủy phiếu thì trừ lại vào ngày hủy, cùng luật với
 * phiếu quỹ bị hủy. Loại chi không tính vào kết quả kinh doanh thì không có dòng nào.
 */
export const CHI_PHI_DV = `(select x.chi_nhanh_id, x.luc, x.tien, l.id as loai_id, l.ten from (
    select chi_nhanh_id, thoi_gian as luc, tong as tien, loai_thu_chi_id from chung_tu where loai = 'DV'
    union all select chi_nhanh_id, huy_luc, -tong, loai_thu_chi_id from chung_tu where loai = 'DV' and trang_thai = 'huy') x
  join loai_thu_chi l on l.id = x.loai_thu_chi_id where l.hach_toan)`;
