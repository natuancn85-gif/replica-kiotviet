-- Mỗi tài khoản chỉ vào được trên tối đa 2 máy đã duyệt. Máy lạ phải gõ mã mà chủ cửa hàng nhận được.
alter table thiet_bi_nguoi
  add column o_may smallint check (o_may in (1, 2)),     -- chỗ của máy đã duyệt, trống là chưa được vào
  add column duyet_luc timestamptz,
  add column xin_luc timestamptz,                        -- lần cuối gõ đúng mật khẩu trên máy chưa duyệt
  add column ip text not null default '',
  add column ma_xin text,                                -- mã 6 số, mã hóa AES-256-GCM, chỉ chủ cửa hàng xem được
  add column ma_xin_het timestamptz,
  add column ma_xin_sai int not null default 0 check (ma_xin_sai >= 0),
  add column ma_xin_gui timestamptz,
  add constraint thiet_bi_nguoi_moi_cho_mot_may unique (nguoi_dung_id, o_may);

-- Máy đang dùng từ trước được giữ: hai máy dùng gần nhất của mỗi người.
update thiet_bi_nguoi k set o_may = x.thu, duyet_luc = now()
  from (select m.thiet_bi_id, m.nguoi_dung_id, row_number() over (partition by m.nguoi_dung_id order by b.dung_luc desc, m.thiet_bi_id) as thu
          from thiet_bi_nguoi m join thiet_bi b on b.id = m.thiet_bi_id) x
 where x.thu <= 2 and x.thiet_bi_id = k.thiet_bi_id and x.nguoi_dung_id = k.nguoi_dung_id;

-- Dấu nhận ra máy đổi mới mỗi lần vào. Giữ lại dấu ngay trước đó: có người đưa dấu cũ ra dùng nghĩa là nó đã bị chép, hoặc lần vào trước bị đứt mạng.
alter table thiet_bi add column bam_cu text unique;

-- Bot Zalo gửi mã cho chủ cửa hàng. Cả cửa hàng dùng một bot.
create table zalo_bot (
  mot boolean primary key default true check (mot),
  khoa_bot text not null,                                -- mã hóa AES-256-GCM
  ten text not null default '',
  ma_noi text not null,                                  -- chữ chủ cửa hàng nhắn cho bot để app biết gửi về đâu
  noi_chat text,                                         -- trống là chưa nối xong
  noi_luc timestamptz,
  gui_luc timestamptz,
  gui_loi text not null default ''
);
