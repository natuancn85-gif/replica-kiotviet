// Đọc, ghi file .xlsx ngay trên máy người dùng. Chỉ tải thư viện khi cần.
export type OExcel = string | number | null;

export async function taiExcel(ten: string, dau: string[], dong: OExcel[][]) {
  const { default: ghi } = await import('write-excel-file/universal-single-thread');
  const rong = dau.map((d, i) => ({ width: Math.min(50, Math.max(d.length, ...dong.slice(0, 200).map((r) => String(r[i] ?? '').length)) + 3) }));
  // Ghi rõ kiểu chữ cho ô chữ, nên chữ bắt đầu bằng dấu = không thành công thức.
  const o = (v: OExcel) =>
    v === null || v === ''
      ? null
      : typeof v === 'number'
        ? { value: v, type: Number, ...(Number.isInteger(v) ? { format: '#,##0' } : {}) }
        : { value: v, type: String };
  const blob = await ghi([dau.map((d) => ({ value: d, type: String, fontWeight: 'bold' as const })), ...dong.map((r) => r.map(o))], {
    columns: rong,
    stickyRowsCount: 1,
  }).toBlob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob as Blob);
  a.download = `${ten}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function docExcel(f: File): Promise<unknown[][]> {
  if (f.size > 10_000_000) throw new Error('File lớn hơn 10 MB. Hãy chia nhỏ ra');
  const { readSheet } = await import('read-excel-file/universal-single-thread');
  return readSheet(f).catch(() => {
    throw new Error('Không đọc được file. Hãy lưu lại bằng Excel với đuôi .xlsx rồi chọn lại');
  });
}
