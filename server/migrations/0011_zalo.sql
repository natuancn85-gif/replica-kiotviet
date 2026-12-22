-- Nhắn Zalo cảm ơn khách sau khi mua, và đường dẫn riêng để khách tự xem điểm.
create table zalo_ket_noi (
  mot boolean primary key default true check (mot),   -- cả chuỗi dùng chung một dòng
  bat boolean not null default false,
  bat_tu timestamptz,                                 -- hóa đơn trước lúc này không bao giờ được nhắn
  ma_ung_dung text not null default '',
  khoa_ung_dung text not null default '',             -- ba ô này mã hóa bằng KHOA_MA_HOA
  ma_lam_moi text not null default '',
  ma_vao text not null default '',
  ma_vao_het timestamptz,
  mau_tin text not null default '',
  mau_ten text not null default '',
  mau_tham_so jsonb not null default '[]',
  gia_tin bigint not null default 0 check (gia_tin >= 0),
  moi_ngay int not null default 100 check (moi_ngay between 1 and 5000),
  loi text not null default '',                       -- lỗi làm mọi tin đều không gửi được
  nghi_den timestamptz
);
insert into zalo_ket_noi default values;

create table zalo_khach (
  doi_tac_id uuid primary key references doi_tac(id) on delete cascade,
  dong_y boolean,                                     -- trống là chưa hỏi khách
  dong_y_luc timestamptz,
  dong_y_ghi_boi uuid references nguoi_dung(id) on delete set null,
  ma_xem text unique                                  -- phần ngẫu nhiên trên đường dẫn xem điểm
);
create index on zalo_khach (dong_y_ghi_boi);

create table tin_zalo (
  id uuid primary key default gen_random_uuid(),
  so_goc text not null unique,                        -- số hóa đơn không kể lần sửa: mỗi lần mua chỉ một tin
  chung_tu_id uuid not null references chung_tu(id) on delete cascade,
  doi_tac_id uuid not null references doi_tac(id) on delete cascade,
  trang_thai text not null default 'cho' check (trang_thai in ('cho','dang_gui','da_gui','khong_ro','bo','loi')),
  lan int not null default 0 check (lan >= 0),
  luc timestamptz not null default now(),
  thu_lai_luc timestamptz not null default now(),
  gui_luc timestamptz,
  ma_tin text not null default '',
  ghi_chu text not null default ''
);
create index on tin_zalo (chung_tu_id);
create index on tin_zalo (doi_tac_id);
create index on tin_zalo (luc desc);
create index on tin_zalo (gui_luc);
create index on tin_zalo (trang_thai, thu_lai_luc) where trang_thai in ('cho','dang_gui');
