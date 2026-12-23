import type { DoiTac, NoiNhan } from '../../../shared/kieu.ts';
import { useTai } from '../api.ts';
import { O } from '../ui.tsx';

/** Chọn một nơi nhận hàng khác đã ghi trong hồ sơ khách. Khách không có nơi nào thì không hiện gì. */
export function ChonNoiNhan({ khachId, chon }: { khachId: string | undefined; chon: (n: NoiNhan) => void }) {
  const { data } = useTai<{ dong: DoiTac[] }>(khachId ? `/api/doi-tac?loai=khach&trang_thai=tat_ca&id=${khachId}` : null);
  const ds = data?.dong[0]?.dia_chi_khac ?? [];
  if (!ds.length) return null;
  return (
    <O ten="Giao tới nơi khác đã ghi của khách">
      <select value="" onChange={(e) => chon(ds[Number(e.target.value)]!)}>
        <option value="" disabled>
          Chọn nơi nhận
        </option>
        {ds.map((n, i) => (
          <option key={i} value={i}>
            {[n.dia_chi, n.phuong_xa, n.khu_vuc, n.ten].filter(Boolean).join(', ')}
          </option>
        ))}
      </select>
    </O>
  );
}
