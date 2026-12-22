-- Đặt hàng (DH), đặt hàng nhập (DN), bán khi mất mạng, khuyến mại, voucher, điểm, lương, mẫu in.
alter table chung_tu drop constraint chung_tu_loai_check;
alter table chung_tu add constraint chung_tu_loai_check check (loai in ('HD','TH','PN','TN','KK','CH','XH','DH','DN'));
alter table chung_tu drop constraint chung_tu_trang_thai_check;
alter table chung_tu add constraint chung_tu_trang_thai_check check (trang_thai in ('tam','cho','mot_phan','hoan_thanh','dang_chuyen','da_nhan','huy'));
alter table chung_tu
  add column coc_con bigint not null default 0 check (coc_con >= 0),   -- DH: tiền cọc chưa dùng
  add column tru_coc bigint not null default 0 check (tru_coc >= 0),   -- HD: phần trả bằng cọc, đã nằm trong da_tra
  add column hen_ngay date,
  add column mat_mang_luc timestamptz,                                 -- HD bán lúc mất mạng: giờ bán trên máy quầy
  add column khuyen_mai text not null default '',
  add column diem_muc bigint not null default 0,                       -- số đồng cho một điểm tại lúc bán
  add constraint don_dat_co_khach check (loai <> 'DH' or doi_tac_id is not null);

create table khuyen_mai (
  id uuid primary key default gen_random_uuid(),
  ten text not null,
  pham_vi text not null check (pham_vi in ('hoa_don','nhom','hang')),
  nhom_id uuid references nhom_hang(id) on delete cascade,
  hang_hoa_id uuid references hang_hoa(id) on delete cascade,
  tien_tu bigint not null default 0 check (tien_tu >= 0),              -- hóa đơn từ
  sl_tu numeric(14,3) not null default 0 check (sl_tu >= 0),           -- mua từ, theo đơn vị cơ bản
  kieu text not null check (kieu in ('phan_tram','tien')),
  muc numeric(14,2) not null check (muc > 0),                          -- %, hoặc đồng (mỗi đơn vị cơ bản nếu theo hàng)
  tu_ngay date not null,
  den_ngay date not null,
  chi_nhanh_id uuid references chi_nhanh(id) on delete cascade,        -- trống: mọi chi nhánh
  hoat_dong boolean not null default true,
  tao_luc timestamptz not null default now(),
  check (den_ngay >= tu_ngay),
  check (kieu <> 'phan_tram' or muc <= 100),
  check ((pham_vi = 'nhom') = (nhom_id is not null)),
  check ((pham_vi = 'hang') = (hang_hoa_id is not null))
);
create index on khuyen_mai (tu_ngay, den_ngay) where hoat_dong;

create table voucher (
  id uuid primary key default gen_random_uuid(),
  ma text not null unique,
  dot text not null default '',
  giam bigint not null check (giam > 0),
  don_tu bigint not null default 0 check (don_tu >= 0),
  den_ngay date not null,
  chung_tu_id uuid references chung_tu(id) on delete restrict,         -- hóa đơn đã dùng
  hoat_dong boolean not null default true,
  tao_luc timestamptz not null default now()
);
create index on voucher (chung_tu_id);

alter table doi_tac add column diem bigint not null default 0;
create table so_diem (
  stt bigserial primary key,
  doi_tac_id uuid not null references doi_tac(id) on delete restrict,
  chung_tu_id uuid references chung_tu(id) on delete restrict,
  diem bigint not null,
  du_cuoi bigint not null,
  ghi_chu text not null default '',
  thoi_gian timestamptz not null default now()
);
create index on so_diem (doi_tac_id, stt);
create index on so_diem (chung_tu_id);

alter table nguoi_dung
  add column luong_cong bigint not null default 0 check (luong_cong >= 0),          -- đồng một công
  add column hoa_hong numeric(5,2) not null default 0 check (hoa_hong between 0 and 100);
create table cham_cong (
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete restrict,
  ngay date not null,
  cong numeric(3,2) not null check (cong >= 0 and cong <= 3),
  primary key (chi_nhanh_id, nguoi_dung_id, ngay)
);
alter table phieu_quy add column nhan_vien_id uuid references nguoi_dung(id) on delete restrict;
create index on phieu_quy (nhan_vien_id) where nhan_vien_id is not null;
-- Một người, một chi nhánh, một tháng: một dòng lương.
create table bang_luong (
  id uuid primary key default gen_random_uuid(),
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete restrict,
  thang date not null,
  cong numeric(6,2) not null,
  luong_cong bigint not null,
  doanh_thu bigint not null,
  hoa_hong bigint not null,
  thuong bigint not null default 0,
  phat bigint not null default 0 check (phat >= 0),
  tam_ung bigint not null default 0,
  thuc_nhan bigint not null,
  chot_luc timestamptz not null default now(),
  phieu_id uuid references phieu_quy(id) on delete restrict,          -- phiếu chi trả lương
  unique (chi_nhanh_id, nguoi_dung_id, thang)
);

create table mau_in (
  id uuid primary key default gen_random_uuid(),
  loai text not null check (loai in ('HD','TH','PN','TN','KK','CH','XH','DH','DN')),
  ten text not null,
  mac_dinh boolean not null default false,
  cau_hinh jsonb not null,
  unique (loai, ten)
);
create unique index on mau_in (loai) where mac_dinh;
