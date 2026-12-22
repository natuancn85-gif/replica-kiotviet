-- Cơ sở dữ liệu tự giữ sổ: chỉ thêm, không sửa; chứng từ không cân thì không ghi được. Thuế GTGT và số hóa đơn điện tử.

-- ---------------------------------------------------------------- khóa ngoại còn thiếu
update hang_hoa h set cung_loai = null where cung_loai is not null and not exists (select 1 from hang_hoa g where g.id = h.cung_loai);
alter table hang_hoa add constraint hang_hoa_cung_loai_fkey foreign key (cung_loai) references hang_hoa(id) on delete set null;
update the_lo l set dong_id = null where dong_id is not null and not exists (select 1 from chung_tu_dong d where d.id = l.dong_id);
alter table the_lo add constraint the_lo_dong_id_fkey foreign key (dong_id) references chung_tu_dong(id) on delete restrict;

-- ---------------------------------------------------------------- thuế
-- Giá bán đã gồm thuế. Mã thuế suất: '' chưa khai, KCT không chịu thuế, 0, 5, 8, 10.
alter table hang_hoa add column thue text not null default '' check (thue in ('','KCT','0','5','8','10'));
alter table chung_tu_dong
  add column thue text not null default '' check (thue in ('','KCT','0','5','8','10')),
  add column tien_thue bigint not null default 0 check (tien_thue >= 0);
alter table chung_tu add column tien_thue bigint not null default 0 check (tien_thue >= 0), add column huy_ly_do text not null default '';
create or replace view v_ban_hang as
with su_kien as (
  select c.*, c.thoi_gian as luc, case c.loai when 'HD' then 1 else -1 end as dau
    from chung_tu c where c.loai in ('HD','TH') and c.trang_thai in ('hoan_thanh','huy')
  union all
  select c.*, c.huy_luc as luc, case c.loai when 'HD' then -1 else 1 end as dau
    from chung_tu c where c.loai in ('HD','TH') and c.trang_thai = 'huy'
)
select s.luc, s.chi_nhanh_id, s.loai, s.id as chung_tu_id, s.nguoi_ban_id, s.nguoi_tao_id, s.doi_tac_id,
       d.hang_hoa_id, s.dau * d.so_luong * d.quy_doi as so_luong,
       s.dau * (d.thanh_tien - d.giam_phan_bo) as doanh_thu, s.dau * d.gia_tri_von as gia_von, s.kenh,
       d.thue, s.dau * d.tien_thue as tien_thue
  from su_kien s join chung_tu_dong d on d.chung_tu_id = s.id
union all
select s.luc, s.chi_nhanh_id, s.loai, s.id, s.nguoi_ban_id, s.nguoi_tao_id, s.doi_tac_id,
       null, 0, (case s.loai when 'HD' then 1 else -1 end) * s.dau * s.phu_phi, 0, s.kenh, '', 0
  from su_kien s where s.phu_phi <> 0;
create table hoa_don_dien_tu (
  chung_tu_id uuid primary key references chung_tu(id) on delete restrict,
  ky_hieu text not null check (ky_hieu <> ''),
  so text not null check (so <> ''),
  ngay date not null,
  nguoi_tao_id uuid not null references nguoi_dung(id) on delete restrict,
  tao_luc timestamptz not null default now(),
  unique (ky_hieu, so)
);
create index on hoa_don_dien_tu (nguoi_tao_id);
-- Lệnh ghi gửi hai lần thì chỉ làm một lần: lần sau nhận lại đúng kết quả lần đầu.
create table lenh_da_ghi (
  khoa uuid primary key,
  duong text not null,
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete cascade,
  ket_qua jsonb,
  luc timestamptz not null default now()
);
create index on lenh_da_ghi (luc);
create index on lenh_da_ghi (nguoi_dung_id);

-- ---------------------------------------------------------------- sổ chỉ thêm
create function so_chi_them() returns trigger language plpgsql as $$
begin
  raise exception 'Sổ % chỉ được thêm, không sửa, không xóa', tg_table_name using errcode = 'P0S02';
end
$$;
create trigger the_kho_chi_them before update or delete on the_kho for each row execute function so_chi_them();
create trigger the_kho_khong_xoa_het before truncate on the_kho for each statement execute function so_chi_them();
create trigger so_no_chi_them before update or delete on so_no for each row execute function so_chi_them();
create trigger so_no_khong_xoa_het before truncate on so_no for each statement execute function so_chi_them();
create trigger the_lo_chi_them before update or delete on the_lo for each row execute function so_chi_them();
create trigger the_lo_khong_xoa_het before truncate on the_lo for each statement execute function so_chi_them();
create trigger so_diem_chi_them before update or delete on so_diem for each row execute function so_chi_them();
create trigger so_diem_khong_xoa_het before truncate on so_diem for each statement execute function so_chi_them();

-- Phiếu quỹ: chỉ được đánh dấu đã hủy, và gỡ liên kết với bảng lương bỏ chốt.
create function phieu_quy_giu() returns trigger language plpgsql as $$
declare m phieu_quy;
begin
  if tg_op = 'UPDATE' then
    m := new;
    if new.da_huy and not old.da_huy then m.da_huy := old.da_huy; end if;
    if new.bang_luong_id is null then m.bang_luong_id := old.bang_luong_id; end if;
    if new.nguoi = 'Khách đã xóa' then m.nguoi := old.nguoi; end if; -- khách yêu cầu xóa dữ liệu cá nhân
    if m is not distinct from old then return new; end if;
  end if;
  raise exception 'Phiếu quỹ đã ghi không sửa, không xóa được' using errcode = 'P0S02';
end
$$;
create trigger phieu_quy_giu before update or delete on phieu_quy for each row execute function phieu_quy_giu();
create trigger phieu_quy_khong_xoa_het before truncate on phieu_quy for each statement execute function so_chi_them();

-- Chứng từ: phiếu tạm sửa, xóa tự do. Đã ghi sổ thì chỉ đổi trạng thái, người nhận, người hủy, cọc còn lại.
create function chung_tu_giu() returns trigger language plpgsql as $$
declare m chung_tu;
begin
  if tg_op = 'DELETE' then
    if old.trang_thai = 'tam' then return old; end if;
    raise exception 'Chứng từ % đã ghi không xóa được', old.ma using errcode = 'P0S02';
  end if;
  if old.trang_thai = 'huy' and new.trang_thai <> 'huy' then raise exception 'Chứng từ % đã hủy không mở lại được', old.ma using errcode = 'P0S02'; end if;
  if old.trang_thai <> 'tam' and new.trang_thai = 'tam' then raise exception 'Chứng từ % đã ghi không đưa về tạm được', old.ma using errcode = 'P0S02'; end if;
  if old.trang_thai = 'tam' or exists (select 1 from chung_tu c where c.id = old.id and c.xmin = pg_current_xact_id()::xid) then return new; end if;
  m := new;
  m.trang_thai := old.trang_thai; m.huy_luc := old.huy_luc; m.huy_boi_id := old.huy_boi_id; m.huy_ly_do := old.huy_ly_do; m.nhan_luc := old.nhan_luc; m.nhan_boi_id := old.nhan_boi_id; m.coc_con := old.coc_con; m.doi_cung_id := old.doi_cung_id; m.bang_gia_id := old.bang_gia_id;
  if m is not distinct from old then return new; end if;
  raise exception 'Chứng từ % đã ghi không sửa được', old.ma using errcode = 'P0S02';
end
$$;
create trigger chung_tu_giu before update or delete on chung_tu for each row execute function chung_tu_giu();
create trigger chung_tu_khong_xoa_het before truncate on chung_tu for each statement execute function so_chi_them();
create function chung_tu_dong_giu() returns trigger language plpgsql as $$
declare m chung_tu_dong; tt text;
begin
  select trang_thai into tt from chung_tu where id = old.chung_tu_id;
  if tg_op = 'DELETE' then
    if tt is null or tt = 'tam' then return old; end if;
  else
    m := new;
    m.so_da_tra := old.so_da_tra; m.tien_da_tra := old.tien_da_tra;
    if tt = 'tam' or m is not distinct from old then return new; end if;
  end if;
  raise exception 'Dòng của chứng từ đã ghi không sửa, không xóa được' using errcode = 'P0S02';
end
$$;
create trigger chung_tu_dong_giu before update or delete on chung_tu_dong for each row execute function chung_tu_dong_giu();
create trigger chung_tu_dong_khong_xoa_het before truncate on chung_tu_dong for each statement execute function so_chi_them();

-- Không ghi chứng từ, phiếu quỹ vào ngày đã khóa sổ.
create function chan_ghi_ngay_khoa() returns trigger language plpgsql as $$
declare k date;
begin
  select khoa_so into k from chi_nhanh where id = new.chi_nhanh_id;
  if k is not null and (new.thoi_gian at time zone 'Asia/Ho_Chi_Minh')::date <= k then raise exception '%', to_char(k, 'DD/MM/YYYY') using errcode = 'P0S01'; end if;
  return new;
end
$$;
create trigger khoa_so_ghi_chung_tu before insert on chung_tu for each row execute function chan_ghi_ngay_khoa();
create trigger khoa_so_ghi_phieu_quy before insert on phieu_quy for each row execute function chan_ghi_ngay_khoa();
create trigger khoa_so_ghi_the_kho before insert on the_kho for each row execute function chan_ghi_ngay_khoa();

-- ---------------------------------------------------------------- cân sổ lúc ghi xong
create function kiem_can_chung_tu() returns trigger language plpgsql as $$
declare c chung_tu; no_ bigint; quy bigint; dh bigint; dg bigint; dt bigint; no_can bigint; quy_can bigint; tong_can bigint;
begin
  select * into c from chung_tu where id = new.id;
  if c.id is null or c.trang_thai = 'tam' or c.loai not in ('HD','TH','PN','TN') then return null; end if;
  select coalesce(sum(so_tien), 0) into no_ from so_no where chung_tu_id = c.id;
  select coalesce(sum(case chieu when 'thu' then so_tien else -so_tien end), 0) into quy from phieu_quy where chung_tu_id = c.id;
  select coalesce(sum(thanh_tien), 0), coalesce(sum(giam_phan_bo), 0), coalesce(sum(tien_thue), 0) into dh, dg, dt from chung_tu_dong where chung_tu_id = c.id;
  tong_can := c.tien_hang - c.giam_gia + (case c.loai when 'TH' then -c.phu_phi else c.phu_phi end);
  if c.tong <> tong_can or dh <> c.tien_hang or dg <> c.giam_gia or dt <> c.tien_thue then raise exception 'Chứng từ % không khớp tổng các dòng', c.ma using errcode = 'P0S03'; end if;
  if c.trang_thai = 'huy' then no_can := 0; quy_can := 0;
  elsif c.loai = 'HD' then no_can := c.tong - c.da_tra; quy_can := c.da_tra - c.tru_coc;
  elsif c.loai = 'PN' then no_can := case when c.doi_tac_id is null then 0 else c.tong - c.da_tra end; quy_can := -(c.da_tra + c.chi_phi_khac);
  elsif c.loai = 'TH' then no_can := -c.tru_no; quy_can := -c.da_tra;
  else no_can := -c.tru_no; quy_can := c.da_tra;
  end if;
  if no_ <> no_can or quy <> quy_can or (c.loai in ('TH','TN') and c.da_tra + c.tru_no <> c.tong) then raise exception 'Chứng từ % không cân: nợ % cần %, quỹ % cần %', c.ma, no_, no_can, quy, quy_can using errcode = 'P0S03'; end if;
  return null;
end
$$;
create constraint trigger can_chung_tu after insert or update on chung_tu deferrable initially deferred for each row execute function kiem_can_chung_tu();
create function kiem_can_ton() returns trigger language plpgsql as $$
declare truoc numeric; cuoi numeric; ton numeric;
begin
  select ton_cuoi into truoc from the_kho where chi_nhanh_id = new.chi_nhanh_id and hang_hoa_id = new.hang_hoa_id and stt < new.stt order by stt desc limit 1;
  select ton_cuoi into cuoi from the_kho where chi_nhanh_id = new.chi_nhanh_id and hang_hoa_id = new.hang_hoa_id order by stt desc limit 1;
  select so_luong into ton from ton_kho where chi_nhanh_id = new.chi_nhanh_id and hang_hoa_id = new.hang_hoa_id;
  if coalesce(truoc, 0) + new.so_luong <> new.ton_cuoi or cuoi is distinct from ton then raise exception 'Thẻ kho không khớp tồn kho' using errcode = 'P0S03'; end if;
  return null;
end
$$;
create constraint trigger can_ton after insert on the_kho deferrable initially deferred for each row execute function kiem_can_ton();
create function kiem_can_no() returns trigger language plpgsql as $$
declare truoc bigint; cuoi bigint; n bigint;
begin
  select du_cuoi into truoc from so_no where doi_tac_id = new.doi_tac_id and stt < new.stt order by stt desc limit 1;
  select du_cuoi into cuoi from so_no where doi_tac_id = new.doi_tac_id order by stt desc limit 1;
  select no into n from doi_tac where id = new.doi_tac_id;
  if coalesce(truoc, 0) + new.so_tien <> new.du_cuoi or cuoi is distinct from n then raise exception 'Sổ nợ không khớp số dư' using errcode = 'P0S03'; end if;
  return null;
end
$$;
create constraint trigger can_no after insert on so_no deferrable initially deferred for each row execute function kiem_can_no();
-- Đọc lại dòng hiện tại, vì một giao dịch có thể sửa cùng một dòng nhiều lần.
create function kiem_so_tay() returns trigger language plpgsql as $$
declare a numeric; b numeric;
begin
  if tg_table_name = 'ton_kho' then
    select so_luong into a from ton_kho where chi_nhanh_id = new.chi_nhanh_id and hang_hoa_id = new.hang_hoa_id;
    if not found then return null; end if;
    select ton_cuoi into b from the_kho where chi_nhanh_id = new.chi_nhanh_id and hang_hoa_id = new.hang_hoa_id order by stt desc limit 1;
  else
    select no into a from doi_tac where id = new.id;
    if not found then return null; end if;
    select du_cuoi into b from so_no where doi_tac_id = new.id order by stt desc limit 1;
  end if;
  if a <> coalesce(b, 0) then raise exception 'Số dư trong % không khớp sổ', tg_table_name using errcode = 'P0S03'; end if;
  return null;
end
$$;
create constraint trigger ton_kho_dung_so after insert or update of so_luong on ton_kho deferrable initially deferred for each row execute function kiem_so_tay();
create constraint trigger doi_tac_dung_so after insert or update of no on doi_tac deferrable initially deferred for each row execute function kiem_so_tay();
