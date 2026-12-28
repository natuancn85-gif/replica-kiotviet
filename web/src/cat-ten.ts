/** Cắt một câu tại những tên đã biết, để tên thành chỗ bấm được mà phần còn lại của câu giữ nguyên. */
export function catTen(cau: string, ten: string[]): string[] {
  const t = ten.filter((x) => x && cau.includes(x)).sort((a, b) => b.length - a.length)[0];
  if (!t) return cau ? [cau] : [];
  const i = cau.indexOf(t);
  return [...catTen(cau.slice(0, i), ten), t, ...catTen(cau.slice(i + t.length), ten)];
}
