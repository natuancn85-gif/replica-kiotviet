-- Người thu nợ không còn tự giảm nợ, tự cộng điểm được. Quyền riêng này giao cho quản lý và kế toán; chủ có mọi quyền.
update vai_tro set quyen = quyen || '{no.dieu_chinh}'::text[] where ma in ('quan_ly', 'ke_toan') and not 'no.dieu_chinh' = any(quyen);
