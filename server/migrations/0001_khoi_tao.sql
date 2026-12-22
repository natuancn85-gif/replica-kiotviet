-- Lược đồ khởi tạo. Tiền: bigint (đồng). Số lượng: numeric(14,3) theo đơn vị cơ bản. Giá trị kho: numeric(20,4).
-- Thời gian: timestamptz (UTC), hiển thị theo giờ Việt Nam.

create table chi_nhanh (
  id uuid primary key default gen_random_uuid(),
  ten text not null unique,
  dia_chi text not null default '',
  sdt text not null default '',
  hoat_dong boolean not null default true,
  tao_luc timestamptz not null default now()
);

create table vai_tro (
  ma text primary key,
  ten text not null,
  quyen text[] not null default '{}'
);

create table nguoi_dung (
  id uuid primary key default gen_random_uuid(),
  ten_dang_nhap text not null unique,
  ten text not null,
  mat_khau text not null,
  vai_tro text not null references vai_tro(ma) on delete restrict,
  hoat_dong boolean not null default true,
  sai_lien_tiep int not null default 0,
  khoa_den timestamptz,
  tao_luc timestamptz not null default now()
);

create table nguoi_dung_chi_nhanh (
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete cascade,
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete cascade,
  primary key (nguoi_dung_id, chi_nhanh_id)
);

create table phien (
  bam text primary key,
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete cascade,
  het_han timestamptz not null,
  tao_luc timestamptz not null default now()
);
create index on phien (nguoi_dung_id);

create table thiet_lap (
  khoa text primary key,
  gia_tri jsonb not null
);

create table bo_dem (
  loai text primary key,
  so bigint not null default 0
);

create table nhom_hang (
  id uuid primary key default gen_random_uuid(),
  ten text not null unique
);

create table hang_hoa (
  id uuid primary key default gen_random_uuid(),
  ma text not null unique,
  ten text not null,
  ten_tim text not null,
  loai text not null default 'hang' check (loai in ('hang','dich_vu')),
  nhom_id uuid references nhom_hang(id) on delete restrict,
  thuong_hieu text not null default '',
  vi_tri text not null default '',
  mo_ta text not null default '',
  ton_min numeric(14,3) not null default 0,
  ton_max numeric(14,3) not null default 0,
  hoat_dong boolean not null default true,
  tao_luc timestamptz not null default now(),
  sua_luc timestamptz not null default now()
);
create index on hang_hoa (nhom_id);
create index on hang_hoa (tao_luc desc);

-- Mỗi hàng có đúng một đơn vị gốc (quy_doi = 1) và các đơn vị phụ.
create table don_vi_tinh (
  id uuid primary key default gen_random_uuid(),
  hang_hoa_id uuid not null references hang_hoa(id) on delete cascade,
  ten text not null,
  quy_doi numeric(14,3) not null default 1 check (quy_doi > 0),
  gia_ban bigint not null default 0 check (gia_ban >= 0),
  ma_vach text unique,
  la_goc boolean not null default false,
  hoat_dong boolean not null default true,
  check (not la_goc or quy_doi = 1)
);
create unique index on don_vi_tinh (hang_hoa_id) where la_goc;
create unique index on don_vi_tinh (hang_hoa_id, lower(ten)) where hoat_dong;

create table bang_gia (
  id uuid primary key default gen_random_uuid(),
  ten text not null unique,
  hoat_dong boolean not null default true
);
create table bang_gia_dong (
  bang_gia_id uuid not null references bang_gia(id) on delete cascade,
  don_vi_id uuid not null references don_vi_tinh(id) on delete cascade,
  gia bigint not null check (gia >= 0),
  primary key (bang_gia_id, don_vi_id)
);
create index on bang_gia_dong (don_vi_id);

create table doi_tac (
  id uuid primary key default gen_random_uuid(),
  loai text not null check (loai in ('khach','ncc')),
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  ma text not null unique,
  ten text not null,
  ten_tim text not null,
  sdt text not null default '',
  dia_chi text not null default '',
  email text not null default '',
  ma_so_thue text not null default '',
  nhom text not null default '',
  ghi_chu text not null default '',
  no bigint not null default 0,          -- khách: khách nợ mình; ncc: mình nợ họ
  hoat_dong boolean not null default true,
  tao_luc timestamptz not null default now()
);
create unique index on doi_tac (loai, chi_nhanh_id, sdt) where sdt <> '';
create index on doi_tac (loai, chi_nhanh_id, tao_luc desc);

-- Mọi chứng từ dùng chung một khung: HD hóa đơn, TH trả hàng, PN nhập, TN trả nhập, KK kiểm kho, CH chuyển, XH xuất hủy, DH đặt hàng.
create table chung_tu (
  id uuid primary key default gen_random_uuid(),
  khoa_lap uuid not null unique,         -- chống ghi hai lần khi bấm hai lần hoặc gửi lại
  loai text not null check (loai in ('HD','TH','PN','TN','KK','CH','XH','DH')),
  ma text not null unique,
  trang_thai text not null check (trang_thai in ('tam','hoan_thanh','dang_chuyen','da_nhan','huy')),
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  chi_nhanh_den_id uuid references chi_nhanh(id) on delete restrict,
  doi_tac_id uuid references doi_tac(id) on delete restrict,
  goc_id uuid references chung_tu(id) on delete restrict,       -- TH -> HD, TN -> PN, HD -> DH
  thay_cho_id uuid references chung_tu(id) on delete restrict,  -- bản sửa của chứng từ nào
  bang_gia_id uuid references bang_gia(id) on delete set null,
  nguoi_tao_id uuid not null references nguoi_dung(id) on delete restrict,
  nguoi_ban_id uuid references nguoi_dung(id) on delete restrict,
  thoi_gian timestamptz not null default now(),
  tien_hang bigint not null default 0,
  giam_gia bigint not null default 0 check (giam_gia >= 0),
  phu_phi bigint not null default 0 check (phu_phi >= 0),       -- HD thu khác, PN chi phí nhập, TH phí trả
  tong bigint not null default 0,
  da_tra bigint not null default 0,
  khach_dua bigint not null default 0,
  tru_no bigint not null default 0,      -- TH, TN: phần trừ vào nợ
  so_ngoai text not null default '',     -- số hóa đơn đầu vào
  ly_do text not null default '',
  ghi_chu text not null default '',
  huy_luc timestamptz,
  huy_boi_id uuid references nguoi_dung(id) on delete restrict,
  nhan_luc timestamptz,
  nhan_boi_id uuid references nguoi_dung(id) on delete restrict,
  tao_luc timestamptz not null default now(),
  check (loai <> 'CH' or chi_nhanh_den_id is not null),
  check (chi_nhanh_den_id is null or chi_nhanh_den_id <> chi_nhanh_id),
  -- khách lẻ không bao giờ nợ
  check (loai <> 'HD' or doi_tac_id is not null or da_tra = tong)
);
create index on chung_tu (loai, chi_nhanh_id, thoi_gian desc);
create index on chung_tu (doi_tac_id, thoi_gian desc);
create index on chung_tu (goc_id);
create index on chung_tu (chi_nhanh_den_id) where chi_nhanh_den_id is not null;
create index on chung_tu (huy_luc) where huy_luc is not null;

create table chung_tu_dong (
  id uuid primary key default gen_random_uuid(),
  chung_tu_id uuid not null references chung_tu(id) on delete cascade,
  thu_tu int not null,
  hang_hoa_id uuid not null references hang_hoa(id) on delete restrict,
  don_vi_id uuid not null references don_vi_tinh(id) on delete restrict,
  ten_don_vi text not null,
  quy_doi numeric(14,3) not null,
  so_luong numeric(14,3) not null check (so_luong >= 0),
  don_gia bigint not null default 0 check (don_gia >= 0),
  giam_gia bigint not null default 0 check (giam_gia >= 0),
  thanh_tien bigint not null default 0 check (thanh_tien >= 0),
  giam_phan_bo bigint not null default 0,
  phi_phan_bo bigint not null default 0,
  gia_tri_von numeric(20,4) not null default 0,   -- tổng giá vốn của dòng
  ton_luc_dem numeric(14,3),
  dong_goc_id uuid references chung_tu_dong(id) on delete restrict,
  so_da_tra numeric(14,3) not null default 0,
  tien_da_tra bigint not null default 0,
  ghi_chu text not null default '',
  check (so_da_tra >= 0 and so_da_tra <= so_luong)
);
create index on chung_tu_dong (chung_tu_id);
create index on chung_tu_dong (hang_hoa_id);

create table ton_kho (
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  hang_hoa_id uuid not null references hang_hoa(id) on delete restrict,
  so_luong numeric(14,3) not null default 0,
  gia_tri numeric(20,4) not null default 0,
  gia_von numeric(18,4) not null default 0,
  primary key (chi_nhanh_id, hang_hoa_id)
);
create index on ton_kho (hang_hoa_id);

-- Sổ kho: chỉ thêm, không sửa. Σ so_luong = ton_kho.so_luong; Σ (gia_tri + dieu_chinh) = ton_kho.gia_tri.
create table the_kho (
  stt bigserial primary key,
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  hang_hoa_id uuid not null references hang_hoa(id) on delete restrict,
  loai text not null check (loai in ('dau_ky','ban','tra_hang','nhap','tra_nhap','kiem_kho','chuyen_di','chuyen_den','xuat_huy','huy')),
  chung_tu_id uuid references chung_tu(id) on delete restrict,
  ma_chung_tu text not null default '',
  so_luong numeric(14,3) not null,
  gia_gd bigint not null default 0,
  gia_von numeric(18,4) not null,
  gia_tri numeric(20,4) not null,
  dieu_chinh numeric(20,4) not null default 0,
  ton_cuoi numeric(14,3) not null,
  thoi_gian timestamptz not null default now()
);
create index on the_kho (chi_nhanh_id, hang_hoa_id, stt);
create index on the_kho (chung_tu_id);
create index on the_kho (thoi_gian);

create table tai_khoan_quy (
  id uuid primary key default gen_random_uuid(),
  loai text not null check (loai in ('tien_mat','ngan_hang','vi')),
  ten text not null unique,
  so_tai_khoan text not null default '',
  hoat_dong boolean not null default true
);

create table phieu_quy (
  id uuid primary key default gen_random_uuid(),
  khoa_lap uuid not null unique,
  ma text not null unique,
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  tai_khoan_id uuid not null references tai_khoan_quy(id) on delete restrict,
  chieu text not null check (chieu in ('thu','chi')),
  so_tien bigint not null check (so_tien > 0),
  loai text not null,                    -- ban_hang, tra_hang, nhap_hang, tra_nhap, thu_no, tra_no, dat_coc, khac
  phuong_thuc text not null default 'tien_mat' check (phuong_thuc in ('tien_mat','chuyen_khoan','the','vi')),
  dien_giai text not null default '',
  doi_tac_id uuid references doi_tac(id) on delete restrict,
  nguoi text not null default '',
  chung_tu_id uuid references chung_tu(id) on delete restrict,
  dao_cua_id uuid unique references phieu_quy(id) on delete restrict,
  hach_toan boolean not null default false,
  da_huy boolean not null default false,
  nguoi_tao_id uuid not null references nguoi_dung(id) on delete restrict,
  thoi_gian timestamptz not null default now()
);
create index on phieu_quy (chi_nhanh_id, thoi_gian desc);
create index on phieu_quy (chung_tu_id);
create index on phieu_quy (doi_tac_id);

-- Sổ nợ: chỉ thêm. du_cuoi dòng mới nhất = doi_tac.no.
create table so_no (
  stt bigserial primary key,
  doi_tac_id uuid not null references doi_tac(id) on delete restrict,
  loai text not null check (loai in ('ban_hang','tra_hang','nhap_hang','tra_nhap','thu_no','tra_no','dieu_chinh','chiet_khau','huy')),
  chung_tu_id uuid references chung_tu(id) on delete restrict,
  phieu_id uuid references phieu_quy(id) on delete restrict,
  ma text not null default '',
  so_tien bigint not null,
  du_cuoi bigint not null,
  ghi_chu text not null default '',
  thoi_gian timestamptz not null default now()
);
create index on so_no (doi_tac_id, stt);
create index on so_no (chung_tu_id);

create table ca_lam (
  id uuid primary key default gen_random_uuid(),
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete restrict,
  mo_luc timestamptz not null default now(),
  tien_dau_ca bigint not null check (tien_dau_ca >= 0),
  ket_luc timestamptz,
  tien_phai_co bigint,
  tien_dem bigint,
  ly_do text not null default ''
);
create unique index on ca_lam (chi_nhanh_id, nguoi_dung_id) where ket_luc is null;

create table nhat_ky (
  stt bigserial primary key,
  nguoi_dung_id uuid references nguoi_dung(id) on delete set null,
  chi_nhanh_id uuid references chi_nhanh(id) on delete set null,
  viec text not null,
  mo_ta text not null,
  chung_tu_id uuid,
  thoi_gian timestamptz not null default now()
);
create index on nhat_ky (thoi_gian desc);

-- Bán hàng theo từng sự kiện: bán (+), hủy bán (− tại ngày hủy), trả (−), hủy trả (+ tại ngày hủy).
-- Dòng hang_hoa_id trống là thu khác / phí trả hàng.
create view v_ban_hang as
with su_kien as (
  select c.*, c.thoi_gian as luc, case c.loai when 'HD' then 1 else -1 end as dau
    from chung_tu c where c.loai in ('HD','TH') and c.trang_thai in ('hoan_thanh','huy')
  union all
  select c.*, c.huy_luc as luc, case c.loai when 'HD' then -1 else 1 end as dau
    from chung_tu c where c.loai in ('HD','TH') and c.trang_thai = 'huy'
)
select s.luc, s.chi_nhanh_id, s.loai, s.id as chung_tu_id, s.nguoi_ban_id, s.nguoi_tao_id, s.doi_tac_id,
       d.hang_hoa_id, s.dau * d.so_luong * d.quy_doi as so_luong,
       s.dau * (d.thanh_tien - d.giam_phan_bo) as doanh_thu, s.dau * d.gia_tri_von as gia_von
  from su_kien s join chung_tu_dong d on d.chung_tu_id = s.id
union all
select s.luc, s.chi_nhanh_id, s.loai, s.id, s.nguoi_ban_id, s.nguoi_tao_id, s.doi_tac_id,
       null, 0, (case s.loai when 'HD' then 1 else -1 end) * s.dau * s.phu_phi, 0
  from su_kien s where s.phu_phi <> 0;
