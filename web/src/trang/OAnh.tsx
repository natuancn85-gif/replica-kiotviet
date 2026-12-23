import { baoLoi } from '../ui.tsx';

/** Thu ảnh về cạnh dài 480 điểm trước khi gửi, để hồ sơ nhẹ. */
async function thuNho(f: File): Promise<string> {
  const a = await createImageBitmap(f).catch(() => {
    throw new Error('Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG');
  });
  const tl = Math.min(1, 480 / Math.max(a.width, a.height));
  const k = document.createElement('canvas');
  k.width = Math.max(1, Math.round(a.width * tl));
  k.height = Math.max(1, Math.round(a.height * tl));
  const v = k.getContext('2d')!;
  v.fillStyle = '#fff';
  v.fillRect(0, 0, k.width, k.height);
  v.drawImage(a, 0, 0, k.width, k.height);
  return k.toDataURL('image/jpeg', 0.8);
}

/** `cu` là địa chỉ ảnh đang có. `gt` trống nghĩa là bỏ ảnh, chưa có nghĩa là chưa đổi gì. */
export function OAnh({ ten, cu, gt, doi }: { ten: string; cu: string; gt: string | undefined; doi: (anh: string) => void }) {
  const anh = gt ?? cu;
  return (
    <div className="hang-nut o-anh">
      {anh && <img src={anh} alt={ten} />}
      <label className="nut">
        {anh ? 'Đổi ảnh' : 'Thêm ảnh'}
        <input
          type="file"
          accept="image/*"
          aria-label={`Chọn ${ten.toLowerCase()}`}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void thuNho(f).then(doi, baoLoi);
          }}
        />
      </label>
      {anh && (
        <button type="button" className="nut" onClick={() => doi('')}>
          Bỏ ảnh
        </button>
      )}
    </div>
  );
}
