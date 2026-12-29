-- Danh sách bảo hành phải đọc hết bảng cho từng dòng hiện ra, nên sổ càng dày càng chậm. Chỉ thêm chỉ mục, không đổi số liệu nào.

-- Từ dòng của phiếu gốc tìm các dòng đã trả lại của nó: danh sách bảo hành, phiếu có hàng theo lô, trả hàng theo lô.
create index on chung_tu_dong (dong_goc_id) where dong_goc_id is not null;

-- Danh sách bảo hành chỉ lấy những dòng có hạn bảo hành hoặc bảo trì, là số ít trong mọi dòng đã bán.
create index on chung_tu_dong (chung_tu_id) where bao_hanh > 0 or bao_tri > 0;
