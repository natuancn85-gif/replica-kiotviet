import { useContext, useState } from 'react';
import { TEN_O_KHACH } from '../../../shared/ho-so.ts';
import { sua } from '../api.ts';
import { bao, Tich, ToiCtx, useLenh } from '../ui.tsx';

/** Thiết lập: ô nào phải nhập khi thêm, sửa khách. */
export function KhachBatBuoc() {
  const { toi, lai } = useContext(ToiCtx);
  const [chon, dat] = useState<string[]>(toi.thiet_lap.khach_bat_buoc);
  const l = useLenh();
  return (
    <section className="khoi cot" style={{ maxWidth: 860 }}>
      <div>
        <h2 style={{ margin: 0 }}>Trường bắt buộc của khách</h2>
        <p className="mo" style={{ margin: '4px 0 0' }}>
          Tên khách thì luôn phải nhập. Ô nào chọn dưới đây cũng phải nhập mới lưu được khách, kể cả khi thêm nhanh lúc bán hàng và khi nhập từ Excel.
          Khách cũ vẫn dùng bình thường, lần sau sửa hồ sơ mới phải nhập cho đủ.
        </p>
      </div>
      {Object.entries(TEN_O_KHACH).map(([k, ten]) => (
        <Tich key={k} ten={ten} co={chon.includes(k)} doi={(v) => dat(Object.keys(TEN_O_KHACH).filter((x) => (x === k ? v : chon.includes(x))))} />
      ))}
      <div>
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang}
          onClick={() => l.chay(async () => (await sua('/api/thiet-lap', { khach_bat_buoc: chon }), await lai(), bao('Đã lưu thiết lập')))}
        >
          Lưu thiết lập
        </button>
      </div>
    </section>
  );
}
