-- Giá đã bị thay trong 40 ngày qua. Hóa đơn bán lúc mất mạng gửi lên muộn được so với giá có thật ở lúc bán.
create table gia_cu (
  stt bigint generated always as identity primary key,
  don_vi_id uuid not null references don_vi_tinh(id) on delete cascade,
  bang_gia_id uuid references bang_gia(id) on delete cascade,   -- trống là giá chung
  gia bigint not null check (gia >= 0),
  den timestamptz not null default now()                        -- giá này dùng đến lúc nào
);
create index on gia_cu (don_vi_id, den);
create index on gia_cu (bang_gia_id);
create index on gia_cu (den);
alter table hang_hoa add column ngung_luc timestamptz;
alter table don_vi_tinh add column ngung_luc timestamptz;

create function nho_gia_chung() returns trigger language plpgsql as $$
begin
  if new.gia_ban <> old.gia_ban then
    delete from gia_cu where den < now() - interval '40 days';
    insert into gia_cu (don_vi_id, gia) values (old.id, old.gia_ban);
  end if;
  return null;
end
$$;
create trigger nho_gia_chung after update on don_vi_tinh for each row execute function nho_gia_chung();
create function nho_gia_bang() returns trigger language plpgsql as $$
begin
  -- Hàng hoặc bảng giá đang bị xóa hẳn thì không còn gì để nhớ.
  if exists (select 1 from don_vi_tinh where id = old.don_vi_id) and exists (select 1 from bang_gia where id = old.bang_gia_id) then
    delete from gia_cu where den < now() - interval '40 days';
    insert into gia_cu (don_vi_id, bang_gia_id, gia) values (old.don_vi_id, old.bang_gia_id, old.gia);
  end if;
  return null;
end
$$;
create trigger nho_gia_bang after update or delete on bang_gia_dong for each row execute function nho_gia_bang();
create function nho_bang_ngung() returns trigger language plpgsql as $$
begin
  if old.hoat_dong and not new.hoat_dong then
    insert into gia_cu (don_vi_id, bang_gia_id, gia) select don_vi_id, bang_gia_id, gia from bang_gia_dong where bang_gia_id = new.id;
  end if;
  return null;
end
$$;
create trigger nho_bang_ngung after update on bang_gia for each row execute function nho_bang_ngung();
create function nho_luc_ngung() returns trigger language plpgsql as $$
begin
  if new.hoat_dong then new.ngung_luc := null;
  elsif old.hoat_dong then new.ngung_luc := now();
  end if;
  return new;
end
$$;
create trigger nho_luc_ngung before update on hang_hoa for each row execute function nho_luc_ngung();
create trigger nho_luc_ngung before update on don_vi_tinh for each row execute function nho_luc_ngung();

-- Mỗi người đã xem đủ số điện thoại của những khách nào trong ngày, để không ai chép hết danh sách khách.
create table khach_da_xem (
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete cascade,
  ngay date not null,
  doi_tac_id uuid not null references doi_tac(id) on delete cascade,
  primary key (nguoi_dung_id, ngay, doi_tac_id)
);
create index on khach_da_xem (doi_tac_id);
