-- Tiền chuyển khoản về ngân hàng và việc khớp với phiếu thu. Ba bảng này chỉ để đối chiếu: không cộng quỹ, không trừ nợ.

create table tien_ve (
  id uuid primary key default gen_random_uuid(),
  nguon text not null check (nguon in ('sms','tay')),
  ma_ngoai text not null unique,                          -- dấu băm của tin nhắn: gửi lại thì không ghi hai lần
  tai_khoan_id uuid references tai_khoan_quy(id) on delete restrict,  -- trống: tài khoản chưa khai trong Thiết lập
  duoi_tai_khoan text not null default '',                -- các số cuối của tài khoản nhận
  so_tien bigint not null check (so_tien > 0),
  noi_dung text not null default '',                      -- nội dung chuyển khoản, đã bỏ số dư
  luc_ngan_hang timestamptz,
  thoi_gian timestamptz not null default now(),
  nguoi_tao_id uuid references nguoi_dung(id) on delete restrict,     -- người dán tin bằng tay
  bo_qua_ly_do text not null default '',
  bo_qua_boi_id uuid references nguoi_dung(id) on delete restrict,
  bo_qua_luc timestamptz,
  check ((bo_qua_luc is null) = (bo_qua_ly_do = ''))
);
create index on tien_ve (thoi_gian);
create index on tien_ve (coalesce(luc_ngan_hang, thoi_gian) desc);
create index on tien_ve (tai_khoan_id);
create index on tien_ve (nguoi_tao_id);
create index on tien_ve (bo_qua_boi_id);

-- Một khoản tiền có thể trả cho nhiều phiếu thu, một phiếu thu có thể được trả làm nhiều lần.
create table khop_tien (
  id uuid primary key default gen_random_uuid(),
  tien_ve_id uuid not null references tien_ve(id) on delete restrict,
  phieu_id uuid not null references phieu_quy(id) on delete restrict,
  so_tien bigint not null check (so_tien > 0),
  nguoi_tao_id uuid references nguoi_dung(id) on delete restrict,     -- trống: máy tự khớp
  tao_luc timestamptz not null default now(),
  go_luc timestamptz,
  go_boi_id uuid references nguoi_dung(id) on delete restrict,
  go_ly_do text not null default ''
);
create index on khop_tien (tien_ve_id);
create index on khop_tien (phieu_id);
create index on khop_tien (nguoi_tao_id);
create index on khop_tien (go_boi_id);

-- Người giữ sổ quỹ đã xem cảnh báo và ghi lý do. Ghi lại được khi bấm nhầm.
create table canh_bao_da_xem (
  phieu_id uuid primary key references phieu_quy(id) on delete restrict,
  ly_do text not null check (ly_do <> ''),
  nguoi_tao_id uuid not null references nguoi_dung(id) on delete restrict,
  luc timestamptz not null default now()
);
create index on canh_bao_da_xem (nguoi_tao_id);

create table cau_hinh_tien_ve (
  mot boolean primary key default true check (mot),
  kenh text not null default 'tat' check (kenh in ('tat','tay','sms')),
  khoa text not null default '',                          -- khóa bí mật của đường nhận tin, mã hóa AES-256-GCM
  nguoi_gui text[] not null default '{}',                 -- tên ngân hàng gửi SMS được nhận
  khong_theo_doi uuid[] not null default '{}',            -- tài khoản không có tin báo về, nên không cảnh báo
  cho_phut int not null default 15 check (cho_phut between 1 and 1440),
  bat_tu timestamptz,                                     -- chỉ cảnh báo phiếu thu lập từ lúc này
  goi_cuoi timestamptz,                                   -- lần cuối chương trình đọc tin trên máy chủ gọi vào
  loi_doc text not null default '' check (loi_doc in ('','thieu_quyen','loi')),
  check (kenh <> 'sms' or (khoa <> '' and cardinality(nguoi_gui) > 0))
);
insert into cau_hinh_tien_ve default values;

create index on phieu_quy (chi_nhanh_id, thoi_gian) where chieu = 'thu' and phuong_thuc = 'chuyen_khoan' and dao_cua_id is null;

-- Tiền về: không xóa, không sửa số tiền. Chỉ được đánh dấu bỏ qua, gắn tài khoản khai sau, và xóa nội dung khi khách yêu cầu.
create function tien_ve_giu() returns trigger language plpgsql as $$
declare m tien_ve;
begin
  if tg_op = 'UPDATE' then
    m := new;
    m.bo_qua_ly_do := old.bo_qua_ly_do; m.bo_qua_boi_id := old.bo_qua_boi_id; m.bo_qua_luc := old.bo_qua_luc;
    if old.tai_khoan_id is null then m.tai_khoan_id := null; end if;
    if new.noi_dung = 'Khách đã xóa' then m.noi_dung := old.noi_dung; end if; -- khách yêu cầu xóa dữ liệu cá nhân
    if m is not distinct from old then return new; end if;
  end if;
  raise exception 'Tiền về đã ghi không sửa, không xóa được' using errcode = 'P0S02';
end
$$;
create trigger tien_ve_giu before update or delete on tien_ve for each row execute function tien_ve_giu();
create trigger tien_ve_khong_xoa_het before truncate on tien_ve for each statement execute function so_chi_them();

-- Khớp: gỡ được một lần, ghi ai gỡ và vì sao; ngoài ra không sửa.
create function khop_tien_giu() returns trigger language plpgsql as $$
declare m khop_tien;
begin
  if tg_op = 'UPDATE' and old.go_luc is null and new.go_luc is not null then
    m := new;
    m.go_luc := old.go_luc; m.go_boi_id := old.go_boi_id; m.go_ly_do := old.go_ly_do;
    if m is not distinct from old then return new; end if;
  end if;
  raise exception 'Dòng khớp tiền đã ghi không sửa, không xóa được' using errcode = 'P0S02';
end
$$;
create trigger khop_tien_giu before update or delete on khop_tien for each row execute function khop_tien_giu();
create trigger khop_tien_khong_xoa_het before truncate on khop_tien for each statement execute function so_chi_them();

-- Không khớp quá số tiền đã về, không khớp quá số tiền của phiếu thu, và chỉ khớp với phiếu thu chuyển khoản còn hiệu lực.
create function kiem_khop_tien() returns trigger language plpgsql as $$
declare v tien_ve; p phieu_quy; a bigint; b bigint;
begin
  select * into v from tien_ve where id = new.tien_ve_id for update;
  select * into p from phieu_quy where id = new.phieu_id;
  if p.chieu <> 'thu' or p.phuong_thuc <> 'chuyen_khoan' or p.da_huy or p.dao_cua_id is not null then
    raise exception 'Phiếu % không nhận khớp tiền chuyển khoản', p.ma using errcode = 'P0S03';
  end if;
  select coalesce(sum(k.so_tien), 0) into a from khop_tien k join phieu_quy q on q.id = k.phieu_id where k.tien_ve_id = v.id and k.go_luc is null and not q.da_huy;
  select coalesce(sum(k.so_tien), 0) into b from khop_tien k where k.phieu_id = p.id and k.go_luc is null;
  if a + new.so_tien > v.so_tien or b + new.so_tien > p.so_tien then
    raise exception 'Khớp quá số tiền của phiếu %', p.ma using errcode = 'P0S03';
  end if;
  return new;
end
$$;
create trigger kiem_khop_tien before insert on khop_tien for each row execute function kiem_khop_tien();
