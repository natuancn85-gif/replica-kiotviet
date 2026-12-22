// Nhật ký kỹ thuật dạng JSON, mỗi dòng một việc. Che mọi ô có thể chứa bí mật trước khi ghi.
const CHE = /mat_khau|matkhau|password|passwd|token|cookie|authorization|secret|bi_mat|khoa_ma|^pin$|^ma2$|^cu$|^moi$|cccd/i;
export function che(v: unknown, sau = 0): unknown {
  if (sau > 5) return '…';
  if (typeof v === 'string')
    return v.replace(/(postgres(?:ql)?:\/\/[^:]+:)[^@]+@/g, '$1***@').replace(/\b\d{12}\b/g, (s) => `${s.slice(0, 3)}…${s.slice(-2)}`);
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => che(x, sau + 1));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, CHE.test(k) ? '***' : che(x, sau + 1)]));
  return v;
}
export type Muc = 'tin' | 'canh_bao' | 'loi';
let dau: (dong: string, muc: Muc) => void = (d, m) => (m === 'loi' ? process.stderr : process.stdout).write(`${d}\n`);
/** Bài kiểm đổi nơi ghi để quét nội dung. */
export const datNoiGhi = (f: typeof dau) => {
  dau = f;
};
export function ghiMay(muc: Muc, viec: string, them: Record<string, unknown> = {}) {
  dau(JSON.stringify({ luc: new Date().toISOString(), muc, viec, ...(che(them) as object) }), muc);
}
export const chiTietLoi = (e: unknown) => {
  const x = e as { message?: string; code?: string; stack?: string };
  return {
    loi: x?.message ?? String(e),
    ma_loi: x?.code,
    vet: x?.stack
      ?.split('\n')
      .slice(1, 6)
      .map((s) => s.trim()),
  };
};
