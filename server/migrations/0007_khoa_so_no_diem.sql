-- Khóa sổ chặn cả sổ nợ và sổ điểm: điều chỉnh nợ, quyết toán thu hộ, sửa điểm không sinh chứng từ hay phiếu quỹ nên trước đây lọt qua.
create function chan_ghi_no_ngay_khoa() returns trigger language plpgsql as $$
declare k date;
begin
  select c.khoa_so into k from doi_tac d join chi_nhanh c on c.id = d.chi_nhanh_id where d.id = new.doi_tac_id;
  if k is not null and (new.thoi_gian at time zone 'Asia/Ho_Chi_Minh')::date <= k then raise exception '%', to_char(k, 'DD/MM/YYYY') using errcode = 'P0S01'; end if;
  return new;
end
$$;
create trigger khoa_so_ghi_so_no before insert on so_no for each row execute function chan_ghi_no_ngay_khoa();
create trigger khoa_so_ghi_so_diem before insert on so_diem for each row execute function chan_ghi_no_ngay_khoa();
-- Loại phiếu quỹ là danh sách đóng, để báo cáo và bài thử hủy không sót loại mới. Dòng cũ không bị xét lại, chỉ xét dòng ghi từ nay.
alter table phieu_quy add constraint phieu_quy_loai_check check (loai in ('ban_hang','tra_hang','nhap_hang','tra_nhap','chi_phi_nhap','thu_no','tra_no','dat_coc','sua_chua','tam_ung','luong','khac')) not valid;
-- Số tiền, số lượng không âm. Phiếu kiểm kho là ngoại lệ: giá trị lệch có thể âm. Chỉ xét dòng ghi từ nay.
alter table chung_tu add constraint chung_tu_khong_am check ((loai = 'KK' or (tien_hang >= 0 and tong >= 0)) and da_tra >= 0 and khach_dua >= 0 and tru_no >= 0 and diem_muc >= 0) not valid;
alter table chung_tu_dong add constraint chung_tu_dong_khong_am check (giam_phan_bo >= 0 and phi_phan_bo >= 0 and tien_da_tra >= 0 and quy_doi > 0) not valid;
alter table chung_tu_tp add constraint chung_tu_tp_khong_am check (so_luong >= 0 and gia_tri >= 0) not valid;
alter table hang_hoa add constraint hang_hoa_ton_khong_am check (ton_min >= 0 and ton_max >= 0) not valid;
alter table the_kho add constraint the_kho_gia_khong_am check (gia_gd >= 0 and gia_von >= 0) not valid;
alter table ton_kho add constraint ton_kho_gia_khong_am check (gia_von >= 0) not valid;
alter table ca_lam add constraint ca_lam_dem_khong_am check (tien_dem >= 0) not valid;
alter table bang_luong add constraint bang_luong_khong_am check (cong >= 0 and gio >= 0 and muc_luong >= 0 and luong_chinh >= 0 and lam_them >= 0 and phu_cap >= 0 and giam_tru >= 0 and thuong_muc >= 0 and thuong >= 0 and tam_ung >= 0 and thuc_nhan >= 0) not valid;
