export class Loi extends Error {
  constructor(
    public trangThai: 400 | 401 | 403 | 404 | 409 | 429,
    cau: string,
    /** Số liệu kèm theo để màn hình hỏi lại người dùng. */
    public kem: Record<string, unknown> = {},
  ) {
    super(cau);
  }
}
export const sai = (cau: string) => new Loi(400, cau);
export const vuong = (cau: string) => new Loi(409, cau);
