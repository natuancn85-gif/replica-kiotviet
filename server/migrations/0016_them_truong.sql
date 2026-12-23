-- Bổ sung trường dữ liệu sau khi so từng màn hình với phần mềm gốc. Chỉ thêm cột và thêm bảng; dữ liệu và cách tính cũ giữ nguyên.

-- ---------------------------------------------------------------- hàng hóa
alter table nhom_hang add column cha_id uuid references nhom_hang(id) on delete restrict, add constraint nhom_khac_cha check (cha_id <> id);
create index on nhom_hang (cha_id) where cha_id is not null;
alter table hang_hoa
  add column trong_luong numeric(12,3) not null default 0 check (trong_luong >= 0), -- gam
  add column ban_truc_tiep boolean not null default true,                 -- tắt: không hiện ở quầy, vẫn dùng làm thành phần, nhập kho
  add column tich_diem boolean not null default true,
  add column mau_ghi_chu text not null default '',                        -- tự điền vào ghi chú dòng khi bán, đặt hàng
  add column anh_phu text[] not null default '{}',                        -- ảnh thứ hai đến thứ năm
  add column thuoc_tinh jsonb not null default '[]',                      -- [{ten, gia_tri}]
  add column chi_nhanh_ids uuid[],                                        -- trống: bán ở mọi chi nhánh
  add constraint anh_phu_bon check (cardinality(anh_phu) <= 4);
alter table don_vi_tinh add column ban_truc_tiep boolean not null default true;

-- ---------------------------------------------------------------- khách, nhà cung cấp
alter table doi_tac
  add column sdt2 text not null default '',
  add column ngay_sinh date,
  add column gioi_tinh text not null default '' check (gioi_tinh in ('','nam','nu')),
  add column facebook text not null default '',
  add column khu_vuc text not null default '',                            -- tỉnh, thành phố
  add column phuong_xa text not null default '',
  add column loai_khach text not null default 'ca_nhan' check (loai_khach in ('ca_nhan','cong_ty')),
  add column ten_cong_ty text not null default '',
  add column cccd text not null default '',
  add column anh text not null default '',
  add column phu_trach_id uuid references nguoi_dung(id) on delete set null,
  add column nguoi_tao_id uuid references nguoi_dung(id) on delete set null,
  add column nhom_phu text[] not null default '{}',                       -- nhóm thêm, chỉ để lọc; giảm giá vẫn theo nhóm chính
  add column xuat_hd jsonb not null default '{}',                         -- thông tin riêng để xuất hóa đơn
  add column dia_chi_khac jsonb not null default '[]',                    -- [{ten, sdt, dia_chi, khu_vuc, phuong_xa}] nơi nhận hàng khác
  add column cung_la_id uuid unique references doi_tac(id) on delete set null; -- ghi ở hồ sơ khách: người này cũng là nhà cung cấp nào
create index on doi_tac (phu_trach_id) where phu_trach_id is not null;
create index on doi_tac (nguoi_tao_id) where nguoi_tao_id is not null;
create table nhom_ncc (
  id uuid primary key default gen_random_uuid(),
  ten text not null unique,
  ghi_chu text not null default '',
  tao_luc timestamptz not null default now()
);
insert into nhom_ncc (ten) select distinct nhom from doi_tac where loai = 'ncc' and nhom <> '' on conflict do nothing;
-- Nhóm theo điều kiện: chỉ để lọc và xem nhanh, không đổi giá bán.
create table nhom_dieu_kien (
  id uuid primary key default gen_random_uuid(),
  ten text not null unique,
  dieu_kien jsonb not null default '{}',
  ghi_chu text not null default '',
  tao_luc timestamptz not null default now()
);
alter table so_no drop constraint so_no_loai_check;
alter table so_no add constraint so_no_loai_check check (loai in ('ban_hang','tra_hang','nhap_hang','tra_nhap','mua_dich_vu','thu_no','tra_no','dieu_chinh','chiet_khau','can_tru','thu_ho','phi_giao','huy'));

-- ---------------------------------------------------------------- loại thu chi, người nộp nhận, khoản thu thêm và chi phí nhập
create table loai_thu_chi (
  id uuid primary key default gen_random_uuid(),
  chieu text not null check (chieu in ('thu','chi')),
  ten text not null,
  hach_toan boolean not null default true,
  ghi_chu text not null default '',
  hoat_dong boolean not null default true,
  tao_luc timestamptz not null default now(),
  unique (chieu, ten)
);
insert into loai_thu_chi (chieu, ten, hach_toan) values
  ('chi', 'Tiền thuê mặt bằng', true), ('chi', 'Điện, nước, mạng', true), ('chi', 'Vận chuyển, bốc vác', true), ('chi', 'Mua đồ dùng, sửa chữa', true),
  ('chi', 'Chủ rút vốn', false), ('thu', 'Chủ góp vốn', false), ('thu', 'Bán phế liệu, bao bì', true), ('thu', 'Thu nhập khác', true);
create table nguoi_nop_nhan (
  id uuid primary key default gen_random_uuid(),
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  ma text not null unique,
  ten text not null,
  sdt text not null default '',
  dia_chi text not null default '',
  ghi_chu text not null default '',
  hoat_dong boolean not null default true,
  tao_luc timestamptz not null default now()
);
create index on nguoi_nop_nhan (chi_nhanh_id);
create table khoan_phu (
  id uuid primary key default gen_random_uuid(),
  loai text not null check (loai in ('thu_khac','chi_phi_ncc','chi_phi_khac')), -- thu thêm của khách; phí trả nhà cung cấp; phí trả người khác khi nhập
  ma text not null default '',
  ten text not null,
  kieu text not null default 'tien' check (kieu in ('tien','phan_tram')),
  muc numeric(15,2) not null default 0 check (muc >= 0),
  tu_dong boolean not null default false,                                 -- tự đưa vào phiếu mới
  hoat_dong boolean not null default true,
  tao_luc timestamptz not null default now(),
  unique (loai, ten),
  check (kieu <> 'phan_tram' or muc <= 100)
);
alter table tai_khoan_quy add column chi_nhanh_ids uuid[], add column ghi_chu text not null default ''; -- chi_nhanh_ids trống: mọi chi nhánh
alter table phieu_quy
  add column loai_thu_chi_id uuid references loai_thu_chi(id) on delete restrict,
  add column doi_tuong text not null default '' check (doi_tuong in ('','khach','ncc','giao_hang','nhan_vien','khac')),
  add column nguoi_nop_id uuid references nguoi_nop_nhan(id) on delete restrict,
  add column nguoi_lam_id uuid references nguoi_dung(id) on delete restrict,    -- nhân viên thu, chi; trống là người lập phiếu
  add column ghi_chu text not null default '',
  add column chuyen_tu_id uuid unique references phieu_quy(id) on delete restrict; -- phiếu thu của lần chuyển quỹ trỏ về phiếu chi
create index on phieu_quy (loai_thu_chi_id) where loai_thu_chi_id is not null;
create index on phieu_quy (nguoi_nop_id) where nguoi_nop_id is not null;
create index on phieu_quy (nguoi_lam_id) where nguoi_lam_id is not null;
alter table phieu_quy drop constraint phieu_quy_loai_check;
alter table phieu_quy add constraint phieu_quy_loai_check check (loai in ('ban_hang','tra_hang','nhap_hang','tra_nhap','chi_phi_nhap','mua_dich_vu','thu_no','tra_no','dat_coc','sua_chua','tam_ung','luong','chuyen_quy','ban_voucher','khac')) not valid;

-- ---------------------------------------------------------------- chứng từ
alter table chung_tu
  add column sua_luc timestamptz,                                         -- lần đổi gần nhất sau khi lập; trống là chưa đổi
  add column nguoi_lam_id uuid references nguoi_dung(id) on delete restrict,    -- người nhập, đặt, trả, xuất, nhận trả, kiểm; trống là người lập
  add column lap_tam_luc timestamptz,                                     -- lúc lưu tạm lần đầu
  add column lap_tam_boi_id uuid references nguoi_dung(id) on delete restrict,
  add column loai_xuat text not null default '' check (loai_xuat in ('','noi_bo')), -- phiếu XH: trống là xuất hủy
  add column nguoi_nhan text not null default '',
  add column khoan_phu jsonb not null default '[]',                       -- [{ten, so_tien, loai}] chi tiết của phu_phi, chi_phi_khac
  add column giao_dat jsonb,                                              -- nơi giao ghi sẵn trên đơn đặt
  add column loai_thu_chi_id uuid references loai_thu_chi(id) on delete restrict, -- phiếu mua dịch vụ
  add column nguoi_nop_id uuid references nguoi_nop_nhan(id) on delete restrict,
  add column thu_khac_hoan bigint not null default 0 check (thu_khac_hoan >= 0); -- phiếu TH: phần thu khác của hóa đơn trả lại khách
-- Phiếu trả hàng: phu_phi là phí trả hàng bớt phần thu khác hoàn lại, nên có thể âm.
alter table chung_tu drop constraint chung_tu_phu_phi_check;
alter table chung_tu add constraint chung_tu_phu_phi_check check (phu_phi >= -thu_khac_hoan and (loai = 'TH' or thu_khac_hoan = 0)) not valid;
alter table chung_tu validate constraint chung_tu_phu_phi_check;
alter table mau_in drop constraint mau_in_loai_check;
alter table mau_in add constraint mau_in_loai_check check (loai in ('HD','TH','PN','TN','KK','CH','XH','DH','BG','DN','SX'));
create index on chung_tu (nguoi_lam_id) where nguoi_lam_id is not null;
create index on chung_tu (lap_tam_boi_id) where lap_tam_boi_id is not null;
create index on chung_tu (loai_thu_chi_id) where loai_thu_chi_id is not null;
create index on chung_tu (nguoi_nop_id) where nguoi_nop_id is not null;
alter table chung_tu drop constraint chung_tu_loai_check;
alter table chung_tu add constraint chung_tu_loai_check check (loai in ('HD','TH','PN','TN','KK','CH','XH','DH','DN','SX','DV'));
-- Chạy sau chung_tu_giu (theo thứ tự tên), nên không ai tự gõ được ngày này vào phiếu đã ghi.
create function chung_tu_sua_luc() returns trigger language plpgsql as $$
begin
  new.sua_luc := now();
  return new;
end
$$;
create trigger chung_tu_sua_luc before update on chung_tu for each row execute function chung_tu_sua_luc();
alter table chung_tu_dong
  add column sl_nhan numeric(15,3) check (sl_nhan >= 0);                  -- phiếu chuyển: số thực nhận, trống là nhận đủ

-- ---------------------------------------------------------------- giao hàng
alter table giao_hang
  add column khu_vuc text not null default '',
  add column phuong_xa text not null default '',
  add column trong_luong numeric(12,3) not null default 0 check (trong_luong >= 0), -- gam
  add column dai numeric(8,1) not null default 0 check (dai >= 0),        -- cm
  add column rong numeric(8,1) not null default 0 check (rong >= 0),
  add column cao numeric(8,1) not null default 0 check (cao >= 0),
  add column khai_gia bigint not null default 0 check (khai_gia >= 0),
  add column dich_vu text not null default 'thuong' check (dich_vu in ('thuong','nhanh','trong_ngay')),
  add column nguoi_giao_id uuid references nhan_vien(id) on delete set null,
  add column giao_luc timestamptz;                                        -- lúc giao xong thật
create index on giao_hang (nguoi_giao_id) where nguoi_giao_id is not null;

-- ---------------------------------------------------------------- khuyến mại, voucher
alter table khuyen_mai
  add column ma text unique,
  add column ghi_chu text not null default '',
  add column nguoi_tao_id uuid references nguoi_dung(id) on delete set null,
  add column hinh_thuc text not null default 'giam' check (hinh_thuc in ('giam','tang_hang','giam_hang','tang_voucher')),
  add column bac jsonb not null default '[]',                             -- nhiều mức; trống là một mức như trước
  add column kem_tien_tu bigint not null default 0 check (kem_tien_tu >= 0), -- khuyến mại theo hàng mà hóa đơn cũng phải đủ tiền
  add column thang int[] not null default '{}',
  add column ngay int[] not null default '{}',
  add column thu int[] not null default '{}',                             -- 0 là chủ nhật
  add column gio_tu time,
  add column gio_den time,
  add column sinh_nhat text not null default '' check (sinh_nhat in ('','ngay','tuan','thang')),
  add column so_lan_khach int not null default 0 check (so_lan_khach >= 0), -- 0 là không giới hạn
  add column nhom_khach text[] not null default '{}',
  add column nguoi_ban_ids uuid[] not null default '{}';
create index on khuyen_mai (nguoi_tao_id) where nguoi_tao_id is not null;
create table dot_voucher (
  id uuid primary key default gen_random_uuid(),
  ma text not null unique,
  ten text not null,
  kieu text not null default 'tien' check (kieu in ('tien','phan_tram')),
  giam bigint not null check (giam > 0),
  giam_toi_da bigint not null default 0 check (giam_toi_da >= 0),
  don_tu bigint not null default 0 check (don_tu >= 0),
  tu_ngay date,
  den_ngay date,
  hieu_luc_ngay int not null default 0 check (hieu_luc_ngay >= 0),        -- khác 0: dùng được trong N ngày từ ngày phát hành
  nhom_ids uuid[] not null default '{}',                                  -- trong đơn phải có hàng thuộc nhóm hoặc hàng này
  hang_ids uuid[] not null default '{}',
  nhom_khach text[] not null default '{}',
  chi_nhanh_ids uuid[],
  gop boolean not null default false,                                     -- dùng chung với voucher khác trong một hóa đơn
  ghi_chu text not null default '',
  hoat_dong boolean not null default true,
  nguoi_tao_id uuid references nguoi_dung(id) on delete set null,
  tao_luc timestamptz not null default now(),
  check (kieu <> 'phan_tram' or giam <= 100)
);
create index on dot_voucher (nguoi_tao_id) where nguoi_tao_id is not null;
alter table voucher
  add column dot_id uuid references dot_voucher(id) on delete restrict,
  add column tu_ngay date,
  add column phat_hanh_luc timestamptz,
  add column khach_id uuid references doi_tac(id) on delete set null,
  add column gia_ban bigint not null default 0 check (gia_ban >= 0),
  add column phieu_id uuid references phieu_quy(id) on delete restrict;
create index on voucher (dot_id) where dot_id is not null;
create index on voucher (khach_id) where khach_id is not null;
create index on voucher (phieu_id) where phieu_id is not null;
create table chung_tu_voucher (
  chung_tu_id uuid not null references chung_tu(id) on delete restrict,
  voucher_id uuid not null references voucher(id) on delete restrict,
  giam bigint not null check (giam >= 0),
  primary key (chung_tu_id, voucher_id)
);
create index on chung_tu_voucher (voucher_id);
create table chung_tu_khuyen_mai (
  chung_tu_id uuid not null references chung_tu(id) on delete restrict,
  khuyen_mai_id uuid not null references khuyen_mai(id) on delete restrict,
  giam bigint not null default 0 check (giam >= 0),
  primary key (chung_tu_id, khuyen_mai_id)
);
create index on chung_tu_khuyen_mai (khuyen_mai_id);
alter table chung_tu_dong
  add column qua_km_id uuid references khuyen_mai(id) on delete restrict, -- dòng hàng tặng theo chương trình
  add column khong_diem boolean not null default false;                   -- hàng không tích điểm lúc bán
create index on chung_tu_dong (qua_km_id) where qua_km_id is not null;

-- ---------------------------------------------------------------- nhân viên
create table mau_luong (
  id uuid primary key default gen_random_uuid(),
  ten text not null unique,
  muc jsonb not null default '{}',
  ghi_chu text not null default '',
  tao_luc timestamptz not null default now()
);
alter table nhan_vien
  add column ma_cham_cong text not null default '',
  add column cccd text not null default '',
  add column ngay_sinh date,
  add column gioi_tinh text not null default '' check (gioi_tinh in ('','nam','nu')),
  add column dia_chi text not null default '',
  add column khu_vuc text not null default '',
  add column phuong_xa text not null default '',
  add column facebook text not null default '',
  add column anh text not null default '',
  add column so_tai_khoan text not null default '',
  add column ngan_hang text not null default '',
  add column chu_tai_khoan text not null default '',
  add column mau_luong_id uuid references mau_luong(id) on delete set null;
create index on nhan_vien (mau_luong_id) where mau_luong_id is not null;

-- ---------------------------------------------------------------- phần được đổi sau khi chứng từ đã ghi
-- Thêm ba chỗ không dính tới tiền, kho, nợ: ghi chú, người bán (có nhật ký), và xóa nơi giao khi khách yêu cầu xóa dữ liệu.
create or replace function chung_tu_giu() returns trigger language plpgsql as $$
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
  if old.trang_thai <> 'huy' then m.ghi_chu := old.ghi_chu; m.nguoi_ban_id := old.nguoi_ban_id; end if;
  if new.giao_dat is null then m.giao_dat := old.giao_dat; end if;
  if m is not distinct from old then return new; end if;
  raise exception 'Chứng từ % đã ghi không sửa được', old.ma using errcode = 'P0S02';
end
$$;
-- Phiếu chuyển đang trên đường: chi nhánh nhận ghi số thực nhận của từng dòng, một lần, lúc nhận.
create or replace function chung_tu_dong_giu() returns trigger language plpgsql as $$
declare m chung_tu_dong; tt text;
begin
  select trang_thai into tt from chung_tu where id = old.chung_tu_id;
  if tg_op = 'DELETE' then
    if tt is null or tt = 'tam' then return old; end if;
  else
    m := new;
    m.so_da_tra := old.so_da_tra; m.tien_da_tra := old.tien_da_tra;
    if tt = 'dang_chuyen' and old.sl_nhan is null then m.sl_nhan := old.sl_nhan; end if;
    if tt = 'tam' or m is not distinct from old then return new; end if;
  end if;
  raise exception 'Dòng của chứng từ đã ghi không sửa, không xóa được' using errcode = 'P0S02';
end
$$;
-- Kiểm trùng và tìm theo số điện thoại thứ hai
create index on doi_tac (loai, chi_nhanh_id, sdt2) where sdt2 <> '';
-- Voucher tặng kèm hóa đơn
alter table voucher add column tang_cho_id uuid references chung_tu(id) on delete restrict; -- hóa đơn làm khách được tặng voucher này
create index on voucher (tang_cho_id) where tang_cho_id is not null;
-- luồng soát lỗi thêm
-- Hàng tặng, và phiếu trả của hàng tặng: số lượng vẫn vào báo cáo kho, nhưng không tính hoa hồng theo món.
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
       d.thue, s.dau * d.tien_thue as tien_thue, s.huy_luc,
       coalesce(d.qua_km_id, (select g.qua_km_id from chung_tu_dong g where s.loai = 'TH' and g.id = d.dong_goc_id)) is not null as hang_tang
  from su_kien s join chung_tu_dong d on d.chung_tu_id = s.id
union all
select s.luc, s.chi_nhanh_id, s.loai, s.id, s.nguoi_ban_id, s.nguoi_tao_id, s.doi_tac_id,
       null, 0, (case s.loai when 'HD' then 1 else -1 end) * s.dau * s.phu_phi, 0, s.kenh, '', 0, s.huy_luc, false
  from su_kien s where s.phu_phi <> 0;
