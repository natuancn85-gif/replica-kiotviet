-- Thiết bị, phiên xoay vòng, PIN, xác thực hai bước, đặt lại mật khẩu, sự kiện an ninh, nhật ký chống sửa lén.

alter table nguoi_dung
  add column pin text,                                   -- băm argon2id
  add column ma2_khoa text,                              -- khóa TOTP, mã hóa AES-256-GCM
  add column ma2_bat boolean not null default false,
  add column ma2_buoc bigint not null default 0,         -- bước thời gian cuối đã dùng, để không dùng lại
  add column ma2_sai int not null default 0,
  add column ma_du_phong text[] not null default '{}';   -- băm sha256, mỗi mã dùng một lần

create table thiet_bi (
  id uuid primary key default gen_random_uuid(),
  bam text not null unique,                              -- băm của mã thiết bị trong cookie
  ten text not null default '',
  tao_luc timestamptz not null default now(),
  dung_luc timestamptz not null default now()
);
create table thiet_bi_nguoi (
  thiet_bi_id uuid not null references thiet_bi(id) on delete cascade,
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete cascade,
  pin_sai int not null default 0 check (pin_sai >= 0),   -- đủ 5 lần thì phải dùng mật khẩu đầy đủ
  tao_luc timestamptz not null default now(),
  primary key (thiet_bi_id, nguoi_dung_id)
);
create index on thiet_bi_nguoi (nguoi_dung_id);

-- Phiên cũ dùng một mã sống lâu. Phiên mới: mã vào sống ngắn, mã làm mới dùng một lần. Mọi người đăng nhập lại một lần.
drop table phien;
create table phien (
  id uuid primary key default gen_random_uuid(),
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete cascade,
  thiet_bi_id uuid references thiet_bi(id) on delete cascade,
  bam_vao text not null unique,
  vao_het timestamptz not null,
  bam_moi text not null unique,
  het_han timestamptz not null,
  duy_tri boolean not null default false,
  ip text not null default '',
  tao_luc timestamptz not null default now(),
  dung_luc timestamptz not null default now()
);
create index on phien (nguoi_dung_id);
create index on phien (thiet_bi_id);
create index on phien (het_han);
-- Mã làm mới đã đổi. Có người dùng lại mã ở đây nghĩa là mã bị chép trộm.
create table phien_ma_cu (
  bam text primary key,
  phien_id uuid not null references phien(id) on delete cascade,
  luc timestamptz not null default now()
);
create index on phien_ma_cu (phien_id);

create table chan_thu (
  khoa text primary key,
  so int not null default 0,
  den timestamptz not null
);
create table dat_lai_mk (
  id uuid primary key default gen_random_uuid(),
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete cascade,
  bam text not null,
  sai int not null default 0,
  het_han timestamptz not null,
  dung_luc timestamptz,
  nguoi_tao_id uuid references nguoi_dung(id) on delete set null
);
create index on dat_lai_mk (nguoi_dung_id);
create index on dat_lai_mk (nguoi_tao_id);
create table su_kien (
  stt bigserial primary key,
  loai text not null,
  nang boolean not null default false,
  nguoi_dung_id uuid references nguoi_dung(id) on delete set null,
  mo_ta text not null,
  ip text not null default '',
  thoi_gian timestamptz not null default now(),
  da_xem boolean not null default false
);
create index on su_kien (thoi_gian desc);
create index on su_kien (nguoi_dung_id);

insert into vai_tro (ma, ten, quyen) values ('ke_toan', 'Kế toán', '{hang.xem,gia_von.xem,ncc.sua,khach.no,quy.xem,quy.lap,bao_cao.xem,chung_tu.xem_het,luong.xem,du_lieu.xuat,thue.sua}') on conflict do nothing;
update vai_tro set quyen = quyen || '{du_lieu.xuat,thue.sua}'::text[] where ma = 'quan_ly' and not 'du_lieu.xuat' = any(quyen);

-- ---------------------------------------------------------------- nhật ký nối băm
update nhat_ky k set chung_tu_id = null where chung_tu_id is not null and not exists (select 1 from chung_tu c where c.id = k.chung_tu_id);
alter table nhat_ky drop constraint nhat_ky_nguoi_dung_id_fkey;
alter table nhat_ky drop constraint nhat_ky_chi_nhanh_id_fkey;
alter table nhat_ky
  add constraint nhat_ky_nguoi_dung_id_fkey foreign key (nguoi_dung_id) references nguoi_dung(id) on delete restrict,
  add constraint nhat_ky_chi_nhanh_id_fkey foreign key (chi_nhanh_id) references chi_nhanh(id) on delete restrict,
  add constraint nhat_ky_chung_tu_id_fkey foreign key (chung_tu_id) references chung_tu(id) on delete restrict,
  add column noi bigint unique,                          -- thứ tự trong chuỗi, gán lúc giao dịch ghi xong
  add column bam text;
create index on nhat_ky (nguoi_dung_id);
create index on nhat_ky (chi_nhanh_id);
create index on nhat_ky (chung_tu_id);
create table nhat_ky_dau (
  mot boolean primary key default true check (mot),
  noi bigint not null default 0,
  bam text not null default ''
);
insert into nhat_ky_dau default values;
create function bam_nhat_ky(truoc text, k nhat_ky, so bigint) returns text language sql immutable as $$
  select encode(sha256(convert_to(concat_ws('|', truoc, so, k.stt, coalesce(k.nguoi_dung_id::text, '-'), coalesce(k.chi_nhanh_id::text, '-'), k.viec, k.mo_ta, coalesce(k.chung_tu_id::text, '-'), extract(epoch from k.thoi_gian)::text), 'UTF8')), 'hex')
$$;
create function noi_nhat_ky() returns trigger language plpgsql as $$
declare d nhat_ky_dau; k nhat_ky; b text;
begin
  select * into k from nhat_ky where stt = new.stt;
  if k.noi is not null then return null; end if;
  select * into d from nhat_ky_dau for update;
  b := bam_nhat_ky(d.bam, k, d.noi + 1);
  update nhat_ky set noi = d.noi + 1, bam = b where stt = k.stt;
  update nhat_ky_dau set noi = d.noi + 1, bam = b;
  return null;
end
$$;
create function nhat_ky_dong_cu() returns void language plpgsql as $$
declare k nhat_ky; d nhat_ky_dau; b text;
begin
  for k in select * from nhat_ky where noi is null order by stt loop
    select * into d from nhat_ky_dau;
    b := bam_nhat_ky(d.bam, k, d.noi + 1);
    update nhat_ky set noi = d.noi + 1, bam = b where stt = k.stt;
    update nhat_ky_dau set noi = d.noi + 1, bam = b;
  end loop;
end
$$;
select nhat_ky_dong_cu();
drop function nhat_ky_dong_cu();
-- Chỉ được thêm. Lần sửa duy nhất được phép là gắn băm cho dòng vừa ghi.
create function nhat_ky_chi_them() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if old.noi is null and new.noi is not null and (new.stt, new.nguoi_dung_id, new.chi_nhanh_id, new.viec, new.mo_ta, new.chung_tu_id, new.thoi_gian) is not distinct from (old.stt, old.nguoi_dung_id, old.chi_nhanh_id, old.viec, old.mo_ta, old.chung_tu_id, old.thoi_gian) then return new; end if;
  end if;
  raise exception 'Nhật ký chỉ được thêm, không sửa, không xóa' using errcode = 'P0S02';
end
$$;
create trigger nhat_ky_chi_them before update or delete on nhat_ky for each row execute function nhat_ky_chi_them();
create trigger nhat_ky_khong_xoa_het before truncate on nhat_ky for each statement execute function nhat_ky_chi_them();
create constraint trigger nhat_ky_noi after insert on nhat_ky deferrable initially deferred for each row execute function noi_nhat_ky();
