-- Người tạo của mỗi mặt hàng, và dấu sao mỗi người tự đánh cho hàng, phiếu cần để ý. Chỉ thêm, không đổi số liệu nào.

alter table hang_hoa add column nguoi_tao_id uuid references nguoi_dung(id);
create index on hang_hoa (nguoi_tao_id);
-- Hàng cũ: dòng nhật ký "Thêm hàng" ghi trong cùng giao dịch nên có đúng giờ tạo của hàng.
update hang_hoa h set nguoi_tao_id = k.nguoi_dung_id
  from (select thoi_gian, min(nguoi_dung_id::text)::uuid as nguoi_dung_id from nhat_ky where viec = 'hang_hoa' and nguoi_dung_id is not null group by 1) k
 where k.thoi_gian = h.tao_luc;

create table danh_dau_sao (
  id uuid primary key default gen_random_uuid(),
  nguoi_dung_id uuid not null references nguoi_dung(id) on delete cascade,
  hang_hoa_id uuid references hang_hoa(id) on delete cascade,
  chung_tu_id uuid references chung_tu(id) on delete cascade,
  phieu_quy_id uuid references phieu_quy(id) on delete cascade,
  tao_luc timestamptz not null default now(),
  check (num_nonnulls(hang_hoa_id, chung_tu_id, phieu_quy_id) = 1),
  unique (nguoi_dung_id, hang_hoa_id),
  unique (nguoi_dung_id, chung_tu_id),
  unique (nguoi_dung_id, phieu_quy_id)
);
create index on danh_dau_sao (hang_hoa_id);
create index on danh_dau_sao (chung_tu_id);
create index on danh_dau_sao (phieu_quy_id);

-- Đơn đặt đã gộp vào đơn nào, để khách chuyển khoản ghi mã đơn cũ thì vẫn tìm ra đơn đang còn hiệu lực.
create table gop_don (
  don_cu_id uuid primary key references chung_tu(id),
  don_moi_id uuid not null references chung_tu(id),
  check (don_cu_id <> don_moi_id)
);
create index on gop_don (don_moi_id);
