-- Vai trò theo chi nhánh, khóa sổ, combo, sản xuất, lô, serial, giao hàng, bảo hành, nhóm khách, coupon, hồ sơ nhân viên, lịch, lương.

-- ---------------------------------------------------------------- người dùng, chi nhánh
alter table nguoi_dung
  add column sdt text not null default '',
  add column email text not null default '',
  add column quyen_them text[] not null default '{}',
  add column quyen_bot text[] not null default '{}',
  add column gio_vao jsonb;                                            -- {"1":["07:00","18:00"]}: ngày không có là không được vào; trống là không giới hạn
alter table nguoi_dung_chi_nhanh add column vai_tro text references vai_tro(ma) on delete restrict; -- trống: theo vai trò chung
create unique index vai_tro_ten_idx on vai_tro (lower(ten));
alter table chi_nhanh add column khoa_so date;                         -- chứng từ đến hết ngày này không hủy, không sửa được
alter table tai_khoan_quy
  add column ngan_hang text not null default '',                       -- mã BIN 6 số của ngân hàng, để tạo mã QR chuyển khoản
  add column chu_tai_khoan text not null default '';
create function chan_khoa_so() returns trigger language plpgsql as $$ declare k date; begin select khoa_so into k from chi_nhanh where id = old.chi_nhanh_id; if k is not null and (old.thoi_gian at time zone 'Asia/Ho_Chi_Minh')::date <= k then raise exception '%', to_char(k, 'DD/MM/YYYY') using errcode = 'P0S01'; end if; return new; end $$;
create trigger khoa_so_chung_tu before update of trang_thai on chung_tu for each row when (new.trang_thai = 'huy' and old.trang_thai not in ('huy','tam') and old.loai not in ('DH','DN')) execute function chan_khoa_so();
create trigger khoa_so_phieu_quy before update of da_huy on phieu_quy for each row when (new.da_huy and not old.da_huy) execute function chan_khoa_so();

update vai_tro set quyen = quyen || '{cham_cong.sua,giao_hang.sua,bao_hanh.sua,kho.san_xuat}'::text[] where ma = 'quan_ly';
update vai_tro set quyen = quyen || '{giao_hang.sua,bao_hanh.sua}'::text[] where ma = 'thu_ngan';
update vai_tro set quyen = quyen || '{giao_hang.sua,kho.san_xuat}'::text[] where ma = 'kho';

-- ---------------------------------------------------------------- hàng hóa
alter table hang_hoa drop constraint hang_hoa_loai_check;
alter table hang_hoa add constraint hang_hoa_loai_check check (loai in ('hang','dich_vu','combo'));
alter table hang_hoa
  add column theo_doi text not null default 'khong' check (theo_doi in ('khong','lo','serial')),
  add column san_xuat boolean not null default false,                  -- hàng tự làm ra từ thành phần
  add column bao_hanh int not null default 0 check (bao_hanh between 0 and 240),  -- tháng
  add column bao_tri int not null default 0 check (bao_tri between 0 and 240),    -- tháng một lần
  add column anh text not null default '',                             -- ảnh nhỏ dạng data:image
  add column cung_loai uuid,                                           -- các hàng khác màu, cỡ của một mẫu dùng chung mã này
  add constraint theo_doi_chi_hang check (theo_doi = 'khong' or loai = 'hang'),
  add constraint san_xuat_chi_hang check (not san_xuat or loai = 'hang');
create index on hang_hoa (cung_loai) where cung_loai is not null;
create table thanh_phan (
  hang_hoa_id uuid not null references hang_hoa(id) on delete cascade,
  thanh_phan_id uuid not null references hang_hoa(id) on delete restrict,
  so_luong numeric(14,3) not null check (so_luong > 0),                -- đơn vị cơ bản của thành phần cho một đơn vị cơ bản thành phẩm
  primary key (hang_hoa_id, thanh_phan_id),
  check (hang_hoa_id <> thanh_phan_id)
);
create index on thanh_phan (thanh_phan_id);
-- Thành phần đã thật sự ra vào kho của một dòng combo hoặc sản xuất.
create table chung_tu_tp (
  dong_id uuid not null references chung_tu_dong(id) on delete cascade,
  hang_hoa_id uuid not null references hang_hoa(id) on delete restrict,
  so_luong numeric(14,3) not null,
  gia_tri numeric(20,4) not null,
  primary key (dong_id, hang_hoa_id)
);
create index on chung_tu_tp (hang_hoa_id);

-- Serial là một lô chỉ có một cái.
create table lo_hang (
  id uuid primary key default gen_random_uuid(),
  hang_hoa_id uuid not null references hang_hoa(id) on delete cascade,
  so_lo text not null check (so_lo <> ''),
  han_dung date,
  tao_luc timestamptz not null default now()
);
create unique index lo_hang_trung_idx on lo_hang (hang_hoa_id, lower(so_lo), coalesce(han_dung, 'infinity'::date));
create index on lo_hang (lower(so_lo));
create table ton_lo (
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  lo_id uuid not null references lo_hang(id) on delete cascade,
  so_luong numeric(14,3) not null default 0 check (so_luong >= 0),
  primary key (chi_nhanh_id, lo_id)
);
create index on ton_lo (lo_id);
-- Sổ lô: chỉ thêm. Σ so_luong = ton_lo.so_luong.
create table the_lo (
  stt bigserial primary key,
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  lo_id uuid not null references lo_hang(id) on delete cascade,
  chung_tu_id uuid references chung_tu(id) on delete restrict,
  dong_id uuid,
  so_luong numeric(14,3) not null,
  thoi_gian timestamptz not null default now()
);
create index on the_lo (lo_id, stt);
create index on the_lo (chung_tu_id);
create index on the_lo (dong_id);

-- ---------------------------------------------------------------- chứng từ
alter table chung_tu drop constraint chung_tu_loai_check;
alter table chung_tu add constraint chung_tu_loai_check check (loai in ('HD','TH','PN','TN','KK','CH','XH','DH','DN','SX'));
alter table mau_in drop constraint mau_in_loai_check;
alter table mau_in add constraint mau_in_loai_check check (loai in ('HD','TH','PN','TN','KK','CH','XH','DH','DN','SX'));
alter table the_kho drop constraint the_kho_loai_check;
alter table the_kho add constraint the_kho_loai_check check (loai in ('dau_ky','ban','tra_hang','nhap','tra_nhap','kiem_kho','chuyen_di','chuyen_den','xuat_huy','san_xuat','huy'));
alter table chung_tu
  add column kenh text not null default '',                            -- HD: kênh bán
  add column voucher_id uuid references voucher(id) on delete restrict,
  add column diem_dung bigint not null default 0 check (diem_dung >= 0),
  add column chi_phi_khac bigint not null default 0 check (chi_phi_khac >= 0), -- PN: trả cho bên thứ ba, vào giá vốn, không vào nợ nhà cung cấp
  add column doi_cung_id uuid references chung_tu(id) on delete set null;      -- HD lập cùng lúc với phiếu trả khi đổi hàng
create index on chung_tu (voucher_id) where voucher_id is not null;
alter table chung_tu_dong 
  add column bao_hanh int not null default 0,
  add column bao_tri int not null default 0,
  add column lo_tam jsonb;                                             -- phiếu tạm: lô đã gõ, chưa vào sổ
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
       s.dau * (d.thanh_tien - d.giam_phan_bo) as doanh_thu, s.dau * d.gia_tri_von as gia_von, s.kenh
  from su_kien s join chung_tu_dong d on d.chung_tu_id = s.id
union all
select s.luc, s.chi_nhanh_id, s.loai, s.id, s.nguoi_ban_id, s.nguoi_tao_id, s.doi_tac_id,
       null, 0, (case s.loai when 'HD' then 1 else -1 end) * s.dau * s.phu_phi, 0, s.kenh
  from su_kien s where s.phu_phi <> 0;

-- ---------------------------------------------------------------- đối tác
alter table doi_tac drop constraint doi_tac_loai_check;
alter table doi_tac add constraint doi_tac_loai_check check (loai in ('khach','ncc','giao_hang'));   -- giao_hang: số dương là mình phải trả họ
alter table doi_tac add column no_toi_da bigint not null default 0 check (no_toi_da >= 0);           -- 0: không giới hạn
alter table so_no drop constraint so_no_loai_check;
alter table so_no add constraint so_no_loai_check check (loai in ('ban_hang','tra_hang','nhap_hang','tra_nhap','thu_no','tra_no','dieu_chinh','chiet_khau','thu_ho','phi_giao','huy'));
create table nhom_khach (
  id uuid primary key default gen_random_uuid(),
  ten text not null unique,
  giam numeric(5,2) not null default 0 check (giam between 0 and 100),  -- % giảm trên hóa đơn
  bang_gia_id uuid references bang_gia(id) on delete set null,
  mua_tu bigint not null default 0 check (mua_tu >= 0),                 -- tổng mua từ mức này thì tự vào nhóm; 0 là xếp tay
  ghi_chu text not null default ''
);
insert into nhom_khach (ten) select distinct nhom from doi_tac where loai = 'khach' and nhom <> '';

alter table voucher
  add column kieu text not null default 'tien' check (kieu in ('tien','phan_tram')),
  add column giam_toi_da bigint not null default 0 check (giam_toi_da >= 0),
  add column so_lan int not null default 1 check (so_lan >= 0),         -- 0: không giới hạn số lần
  add constraint voucher_phan_tram check (kieu = 'tien' or giam <= 100);
alter table so_diem add column dung boolean not null default false;     -- điểm khách dùng để trả tiền

create table giao_hang (
  chung_tu_id uuid primary key references chung_tu(id) on delete cascade,
  doi_tac_id uuid references doi_tac(id) on delete restrict,            -- trống: cửa hàng tự giao
  nguoi_nhan text not null default '',
  sdt text not null default '',
  dia_chi text not null default '',
  ma_van_don text not null default '',
  phi bigint not null default 0 check (phi >= 0),                       -- trả cho bên giao
  thu_ho bigint not null default 0 check (thu_ho >= 0),
  hen_giao date,
  ghi_chu text not null default '',
  trang_thai text not null default 'cho_giao' check (trang_thai in ('cho_giao','dang_giao','da_giao','dang_hoan','da_hoan','huy')),
  sua_luc timestamptz not null default now(),
  check (doi_tac_id is not null or (phi = 0 and thu_ho = 0))
);
create index on giao_hang (doi_tac_id);
create index on giao_hang (trang_thai);

create table sua_chua (
  id uuid primary key default gen_random_uuid(),
  ma text not null unique,
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict,
  doi_tac_id uuid references doi_tac(id) on delete restrict,
  dong_id uuid references chung_tu_dong(id) on delete set null,         -- dòng hóa đơn đang còn bảo hành
  ten_hang text not null,
  serial text not null default '',
  tinh_trang text not null,
  ket_qua text not null default '',
  trong_bao_hanh boolean not null default false,
  ky_thuat_id uuid references nguoi_dung(id) on delete set null,
  hen_tra date,
  phi bigint not null default 0 check (phi >= 0),
  phieu_id uuid references phieu_quy(id) on delete restrict,
  trang_thai text not null default 'tiep_nhan' check (trang_thai in ('tiep_nhan','dang_sua','xong','da_tra','huy')),
  nguoi_tao_id uuid not null references nguoi_dung(id) on delete restrict,
  tao_luc timestamptz not null default now()
);
create index on sua_chua (chi_nhanh_id, tao_luc desc);

-- ---------------------------------------------------------------- nhân viên
create table bang_hoa_hong (
  id uuid primary key default gen_random_uuid(),
  ten text not null unique,
  muc_chung numeric(5,2) not null default 0 check (muc_chung between 0 and 100),
  hoat_dong boolean not null default true
);
create table bang_hoa_hong_dong (
  id uuid primary key default gen_random_uuid(),
  bang_id uuid not null references bang_hoa_hong(id) on delete cascade,
  nhom_id uuid references nhom_hang(id) on delete cascade,
  hang_hoa_id uuid references hang_hoa(id) on delete cascade,
  kieu text not null check (kieu in ('phan_tram','tien')),              -- tien: đồng một đơn vị cơ bản
  muc numeric(14,2) not null check (muc >= 0),
  check ((nhom_id is null) <> (hang_hoa_id is null)),
  check (kieu = 'tien' or muc <= 100),
  unique nulls not distinct (bang_id, nhom_id, hang_hoa_id)
);
create table nhan_vien (
  id uuid primary key default gen_random_uuid(),
  ma text not null unique,
  ten text not null,
  sdt text not null default '',
  email text not null default '',
  phong_ban text not null default '',
  chuc_danh text not null default '',
  ngay_vao date,
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete restrict, -- nơi trả lương tháng và phụ cấp
  nguoi_dung_id uuid unique references nguoi_dung(id) on delete set null, -- tài khoản đăng nhập, để tính hoa hồng
  hoat_dong boolean not null default true,
  ghi_chu text not null default '',
  loai_luong text not null default 'cong' check (loai_luong in ('cong','gio','ca','thang')),
  muc_luong bigint not null default 0 check (muc_luong >= 0),
  he_so_them int not null default 150 check (he_so_them between 0 and 500), -- % của lương giờ
  hoa_hong numeric(5,2) not null default 0 check (hoa_hong between 0 and 100),
  bang_hoa_hong_id uuid references bang_hoa_hong(id) on delete set null,
  phu_cap jsonb not null default '[]',                                  -- [{ten, kieu: thang|cong, so}]
  giam_tru jsonb not null default '[]',                                 -- [{ten, kieu: thang|lan_muon|phut_muon, so}]
  thuong_muc jsonb not null default '[]',                               -- [{tu, thuong}] theo doanh thu tháng
  tao_luc timestamptz not null default now()
);
-- Giữ nguyên mã id của người dùng cũ, nên chấm công, lương và phiếu ứng cũ vẫn đúng người.
insert into nhan_vien (id, ma, ten, nguoi_dung_id, chi_nhanh_id, hoat_dong, muc_luong, hoa_hong)
select n.id, 'NV' || lpad((row_number() over (order by n.tao_luc, n.id))::text, 6, '0'), n.ten, n.id,
       coalesce((select k.chi_nhanh_id from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id order by 1 limit 1), (select c.id from chi_nhanh c order by c.tao_luc limit 1)), n.hoat_dong, n.luong_cong, n.hoa_hong
  from nguoi_dung n where n.vai_tro <> 'chu' or exists (select 1 from cham_cong c where c.nguoi_dung_id = n.id) or exists (select 1 from bang_luong b where b.nguoi_dung_id = n.id) or exists (select 1 from phieu_quy p where p.nhan_vien_id = n.id);
insert into bo_dem (loai, so) select 'NV', count(*) from nhan_vien;
create table nhan_vien_chi_nhanh (
  nhan_vien_id uuid not null references nhan_vien(id) on delete cascade,
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete cascade,
  primary key (nhan_vien_id, chi_nhanh_id)
);
insert into nhan_vien_chi_nhanh select n.id, k.chi_nhanh_id from nhan_vien n join nguoi_dung_chi_nhanh k on k.nguoi_dung_id = n.id;
insert into nhan_vien_chi_nhanh select id, chi_nhanh_id from nhan_vien on conflict do nothing;
alter table nguoi_dung drop column luong_cong, drop column hoa_hong;

create table ca_truc (
  id uuid primary key default gen_random_uuid(),
  chi_nhanh_id uuid references chi_nhanh(id) on delete cascade,         -- trống: mọi chi nhánh
  ten text not null,
  bat_dau time not null,
  ket_thuc time not null,                                               -- nhỏ hơn giờ bắt đầu là ca qua đêm
  cong numeric(3,2) not null default 1 check (cong > 0 and cong <= 3),
  hoat_dong boolean not null default true,
  check (bat_dau <> ket_thuc)
);
create table lich_lam (
  chi_nhanh_id uuid not null references chi_nhanh(id) on delete cascade,
  nhan_vien_id uuid not null references nhan_vien(id) on delete cascade,
  ngay date not null,
  ca_id uuid not null references ca_truc(id) on delete restrict,
  primary key (nhan_vien_id, ngay, ca_id)
);
create index on lich_lam (chi_nhanh_id, ngay);

alter table cham_cong drop constraint cham_cong_pkey;
alter table cham_cong drop constraint cham_cong_nguoi_dung_id_fkey;
alter table cham_cong rename column nguoi_dung_id to nhan_vien_id;
alter table cham_cong
  add constraint cham_cong_nhan_vien_id_fkey foreign key (nhan_vien_id) references nhan_vien(id) on delete restrict,
  add column id uuid primary key default gen_random_uuid(),
  add column ca_id uuid references ca_truc(id) on delete restrict,      -- trống: chấm theo ngày
  add column loai text not null default 'lam' check (loai in ('lam','phep','nghi')),
  add column vao time,
  add column ra time,
  add column phut_lam int not null default 0,
  add column phut_muon int not null default 0,
  add column phut_som int not null default 0,
  add column phut_them int not null default 0,
  add column ghi_chu text not null default '';
create unique index cham_cong_mot_lan_idx on cham_cong (chi_nhanh_id, nhan_vien_id, ngay, ca_id) nulls not distinct;

alter table bang_luong drop constraint bang_luong_nguoi_dung_id_fkey;
alter table bang_luong rename column nguoi_dung_id to nhan_vien_id;
alter table bang_luong rename column luong_cong to muc_luong;
alter table bang_luong
  add constraint bang_luong_nhan_vien_id_fkey foreign key (nhan_vien_id) references nhan_vien(id) on delete restrict,
  add column loai_luong text not null default 'cong',
  add column gio numeric(7,2) not null default 0,
  add column luong_chinh bigint not null default 0,
  add column lam_them bigint not null default 0,
  add column phu_cap bigint not null default 0,
  add column thuong_muc bigint not null default 0,
  add column giam_tru bigint not null default 0,
  add column chi_tiet jsonb not null default '[]';
update bang_luong set luong_chinh = round(cong * muc_luong);
alter table phieu_quy drop constraint phieu_quy_nhan_vien_id_fkey;
alter table phieu_quy
  add constraint phieu_quy_nhan_vien_id_fkey foreign key (nhan_vien_id) references nhan_vien(id) on delete restrict,
  add column bang_luong_id uuid references bang_luong(id) on delete set null;
create index on phieu_quy (bang_luong_id) where bang_luong_id is not null;
update phieu_quy p set bang_luong_id = b.id from bang_luong b where b.phieu_id = p.id;
alter table bang_luong drop column phieu_id;
