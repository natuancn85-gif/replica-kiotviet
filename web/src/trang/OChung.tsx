import { useId } from 'react';
import type { MaTen } from '../../../shared/kieu.ts';
import { TINH_THANH } from '../../../shared/tinh-thanh.ts';
import { useTai } from '../api.ts';
import { O } from '../ui.tsx';

/** Hai ô Tỉnh, thành phố và Phường, xã. */
export function OKhuVuc<T extends { khu_vuc: string; phuong_xa: string }>({
  gt,
  doi,
  bat,
  chiTinh,
}: {
  gt: T;
  doi: (v: T) => void;
  bat?: boolean /** Bộ lọc chỉ cần ô tỉnh. */;
  chiTinh?: boolean;
}) {
  const ds = useId();
  return (
    <>
      <O ten="Tỉnh, thành phố" bat={bat}>
        <input name="khu_vuc" value={gt.khu_vuc} maxLength={100} list={ds} onChange={(e) => doi({ ...gt, khu_vuc: e.target.value })} />
        <datalist id={ds}>
          {TINH_THANH.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </O>
      {!chiTinh && (
        <O ten="Phường, xã">
          <input value={gt.phuong_xa} maxLength={100} onChange={(e) => doi({ ...gt, phuong_xa: e.target.value })} />
        </O>
      )}
    </>
  );
}

/** Ô chọn một người dùng của chi nhánh đang làm. Dùng cả trong form lẫn bộ lọc. */
export function ONguoi({ ten, gt, doi, trong = 'Tất cả' }: { ten: string; gt: string; doi: (id: string) => void; trong?: string }) {
  const { data } = useTai<MaTen[]>('/api/nguoi-dung/ten');
  return (
    <O ten={ten}>
      <select value={gt} onChange={(e) => doi(e.target.value)}>
        <option value="">{trong}</option>
        {data?.map((n) => (
          <option key={n.id} value={n.id}>
            {n.ten}
          </option>
        ))}
      </select>
    </O>
  );
}
