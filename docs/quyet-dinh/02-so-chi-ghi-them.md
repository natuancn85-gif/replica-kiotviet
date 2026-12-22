# QĐ 02. Sổ chỉ ghi thêm, cơ sở dữ liệu tự giữ

- **Ngày:** 22/12/2026. **Trạng thái:** đang dùng.
- **Bối cảnh:** sửa hay xóa một dòng sổ là mất dấu, không ai biết tiền đã đi đâu. Mã chương trình luôn có thể có lỗi.
- **Quyết định:** thẻ kho, sổ nợ, sổ điểm, sổ quỹ, chứng từ và nhật ký chỉ ghi thêm. Hủy là ghi dòng ngược lại. PostgreSQL tự chặn sửa, xóa bằng trigger, và lúc kết thúc giao dịch tự kiểm chứng từ có cân không. Nơi duy nhất ghi sổ là `server/so-cai.ts`.
- **Đã cân nhắc:** chỉ chặn ở mã chương trình (một lỗi là hỏng sổ); dùng phần mềm kế toán riêng (hai nơi giữ số, dễ lệch).
- **Hệ quả:** sửa sai phải lập chứng từ mới. Sửa cấu trúc sổ phải viết migration mới, không sửa migration đã phát hành.
