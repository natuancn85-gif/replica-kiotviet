-- Đối soát và báo cáo bán hàng nhanh hơn khi sổ dài. Không đụng số liệu, không đổi cách tính.

-- Đối soát tìm sổ nợ theo phiếu thu nợ, trả nợ. Thiếu chỉ mục này thì mỗi phiếu phải đọc lại cả bảng.
create index on so_no (phieu_id) where phieu_id is not null;

-- Như view ở 0016, chỉ thêm "not materialized": su_kien được dùng hai lần nên trước đây máy chép hết hóa đơn của mọi
-- chi nhánh, mọi ngày ra bảng tạm rồi mới lọc. Nay lọc chi nhánh và ngày ngay từ lúc đọc sổ.
create or replace view v_ban_hang as
with su_kien as not materialized (
  select c.*, c.thoi_gian as luc, case c.loai when 'HD' then 1 else -1 end as dau
    from chung_tu c where c.loai in ('HD','TH') and c.trang_thai in ('hoan_thanh','huy')
  union all
  select c.*, c.huy_luc as luc, case c.loai when 'HD' then -1 else 1 end as dau
    from chung_tu c where c.loai in ('HD','TH') and c.trang_thai = 'huy'
)
select s.luc, s.chi_nhanh_id, s.loai, s.id as chung_tu_id, s.nguoi_ban_id, s.nguoi_tao_id, s.doi_tac_id,
       d.hang_hoa_id, s.dau * d.so_luong * d.quy_doi as so_luong,
       s.dau * (d.thanh_tien - d.giam_phan_bo) as doanh_thu, s.dau * d.gia_tri_von as gia_von, s.kenh,
       d.thue, s.dau * d.tien_thue as tien_thue, s.huy_luc,
       coalesce(d.qua_km_id, (select g.qua_km_id from chung_tu_dong g where s.loai = 'TH' and g.id = d.dong_goc_id)) is not null as hang_tang
  from su_kien s join chung_tu_dong d on d.chung_tu_id = s.id
union all
select s.luc, s.chi_nhanh_id, s.loai, s.id, s.nguoi_ban_id, s.nguoi_tao_id, s.doi_tac_id,
       null, 0, (case s.loai when 'HD' then 1 else -1 end) * s.dau * s.phu_phi, 0, s.kenh, '', 0, s.huy_luc, false
  from su_kien s where s.phu_phi <> 0;
