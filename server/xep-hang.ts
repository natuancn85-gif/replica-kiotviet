// Việc cùng một khóa chạy lần lượt trong tiến trình này. Dùng cho việc so mật khẩu: đếm lần sai chỉ đúng khi từng lần thử thấy kết quả lần trước.
const hang = new Map<string, Promise<unknown>>();

export async function xepHang<T>(khoa: string, viec: () => Promise<T>): Promise<T> {
  const truoc = hang.get(khoa) ?? Promise.resolve();
  const nay = truoc.then(viec);
  const xong = nay.catch(() => {});
  hang.set(khoa, xong);
  try {
    return await nay;
  } finally {
    if (hang.get(khoa) === xong) hang.delete(khoa);
  }
}
