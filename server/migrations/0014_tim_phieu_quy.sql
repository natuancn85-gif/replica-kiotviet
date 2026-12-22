-- Ô tìm ở Sổ quỹ: tìm không dấu theo mã, người nộp nhận và nội dung. Cột tính sẵn, vì bỏ dấu lúc tìm thì sổ vài năm phải chờ vài giây.
-- Phải cho cùng kết quả với boDau ở shared/tinh.ts.
create function bo_dau(s text) returns text language sql immutable strict parallel safe as $$
  select btrim(regexp_replace(lower(translate(regexp_replace(normalize(s, nfd), '[\u0300-\u036f]', '', 'g'), 'đĐ', 'dd')), '\s+', ' ', 'g'))
$$;
alter table phieu_quy add column tim text generated always as (bo_dau(ma || ' ' || nguoi || ' ' || dien_giai)) stored;
-- Lúc trigger này chạy, cột tính sẵn của dòng mới chưa có giá trị, nên không so cột đó.
create or replace function phieu_quy_giu() returns trigger language plpgsql as $$
declare m phieu_quy;
begin
  if tg_op = 'UPDATE' then
    m := new;
    m.tim := old.tim;
    if new.da_huy and not old.da_huy then m.da_huy := old.da_huy; end if;
    if new.bang_luong_id is null then m.bang_luong_id := old.bang_luong_id; end if;
    if new.nguoi = 'Khách đã xóa' then m.nguoi := old.nguoi; end if; -- khách yêu cầu xóa dữ liệu cá nhân
    if m is not distinct from old then return new; end if;
  end if;
  raise exception 'Phiếu quỹ đã ghi không sửa, không xóa được' using errcode = 'P0S02';
end
$$;
