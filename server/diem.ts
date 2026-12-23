/**
 * Số tiền của hóa đơn `c` được tính điểm: phần khách còn giữ sau khi trả hàng, bớt các dòng hàng không tích điểm (sau giảm giá phân bổ).
 * Thu thêm (tiền công, tiền giao) đi theo hàng có điểm: cả hóa đơn không có món nào tích điểm thì cũng không tính.
 */
export const TIEN_TINH_DIEM = `case
    when exists (select 1 from chung_tu_dong d where d.chung_tu_id = c.id and d.khong_diem) and not exists (select 1 from chung_tu_dong d where d.chung_tu_id = c.id and not d.khong_diem) then 0
    else c.tong - coalesce((select sum(r.tong + r.phu_phi + r.thu_khac_hoan) from chung_tu r where r.goc_id = c.id and r.loai = 'TH' and r.trang_thai <> 'huy'), 0)
      - coalesce((select sum(d.thanh_tien - d.giam_phan_bo - d.tien_da_tra) from chung_tu_dong d where d.chung_tu_id = c.id and d.khong_diem), 0)
  end`;
