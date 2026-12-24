-- Dòng hàng và thành phần của dòng chỉ vào sổ cùng lúc với chứng từ. Chứng từ đã ghi xong thì không thêm được nữa, giống như đã không sửa, không xóa được.
create function chung_tu_da_ghi(id_ uuid) returns boolean language sql stable as $$
  select exists (select 1 from chung_tu c where c.id = id_ and c.trang_thai <> 'tam' and c.xmin <> pg_current_xact_id()::xid)
$$;
create function chung_tu_dong_them() returns trigger language plpgsql as $$
begin
  if chung_tu_da_ghi(new.chung_tu_id) then raise exception 'Chứng từ đã ghi không thêm được gì vào bảng %', tg_table_name using errcode = 'P0S02'; end if;
  return new;
end
$$;
create trigger chung_tu_dong_them before insert on chung_tu_dong for each row execute function chung_tu_dong_them();

create function chung_tu_tp_giu() returns trigger language plpgsql as $$
declare ct uuid;
begin
  if tg_op = 'INSERT' then
    select chung_tu_id into ct from chung_tu_dong where id = new.dong_id;
    if not chung_tu_da_ghi(ct) then return new; end if;
  elsif tg_op = 'DELETE' then
    -- Xóa phiếu tạm thì dòng của nó đã mất trước, không còn gì để giữ.
    if not exists (select 1 from chung_tu_dong d join chung_tu c on c.id = d.chung_tu_id where d.id = old.dong_id and c.trang_thai <> 'tam') then return old; end if;
  end if;
  raise exception 'Thành phần của chứng từ đã ghi không thêm, không sửa, không xóa được' using errcode = 'P0S02';
end
$$;
create trigger chung_tu_tp_giu before insert or update or delete on chung_tu_tp for each row execute function chung_tu_tp_giu();
create trigger chung_tu_tp_khong_xoa_het before truncate on chung_tu_tp for each statement execute function so_chi_them();

-- Hóa đơn đã áp chương trình nào, dùng voucher nào, đơn nào gộp vào đơn nào: ghi một lần lúc lập phiếu rồi giữ nguyên.
create trigger chung_tu_khuyen_mai_them before insert on chung_tu_khuyen_mai for each row execute function chung_tu_dong_them();
create trigger chung_tu_khuyen_mai_chi_them before update or delete on chung_tu_khuyen_mai for each row execute function so_chi_them();
create trigger chung_tu_khuyen_mai_khong_xoa_het before truncate on chung_tu_khuyen_mai for each statement execute function so_chi_them();
create trigger chung_tu_voucher_them before insert on chung_tu_voucher for each row execute function chung_tu_dong_them();
create trigger chung_tu_voucher_chi_them before update or delete on chung_tu_voucher for each row execute function so_chi_them();
create trigger chung_tu_voucher_khong_xoa_het before truncate on chung_tu_voucher for each statement execute function so_chi_them();
create trigger gop_don_chi_them before update or delete on gop_don for each row execute function so_chi_them();
create trigger gop_don_khong_xoa_het before truncate on gop_don for each statement execute function so_chi_them();
