// Ô của hồ sơ khách mà cửa hàng có thể bắt buộc nhập. Máy chủ và form cùng dùng để báo đúng một câu.
export const TEN_O_KHACH: Record<string, string> = {
  sdt: 'Số điện thoại',
  dia_chi: 'Địa chỉ',
  khu_vuc: 'Tỉnh, thành phố',
  ngay_sinh: 'Ngày sinh',
  gioi_tinh: 'Giới tính',
  email: 'Email',
  nhom: 'Nhóm',
};
/** Những ô bắt buộc còn trống. */
export const oConThieu = (batBuoc: readonly string[], k: object) => batBuoc.filter((o) => !String((k as Record<string, unknown>)[o] ?? '').trim());
export const cauThieu = (o: string[]) => `Chưa nhập ${o.map((x) => TEN_O_KHACH[x] ?? x).join(', ')}. Cửa hàng bắt buộc nhập các ô này cho khách`;
