import { useId } from 'react';
import type { MaTen } from '../../../shared/kieu.ts';
import { TINH_THANH } from '../../../shared/tinh-thanh.ts';
import { useTai } from '../api.ts';
import { O, Tich, useToi } from '../ui.tsx';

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

/** Dòng chữ tả phạm vi chi nhánh. Chi nhánh người xem không có quyền vào thì chỉ đếm. */
export const tenPhamVi = (ids: string[] | null, cn: MaTen[]) => {
  if (!ids) return 'Mọi chi nhánh';
  const ten = cn.filter((c) => ids.includes(c.id)).map((c) => c.ten);
  return [...ten, ...(ids.length > ten.length ? [`${ids.length - ten.length} chi nhánh khác`] : [])].join(', ');
};
/** Chọn chi nhánh được dùng. Trống là mọi chi nhánh, kể cả chi nhánh mở sau này. */
export function OPhamVi({ gt, doi }: { gt: string[] | null; doi: (ids: string[] | null) => void }) {
  const cn = useToi().chi_nhanh;
  return (
    <fieldset className="o-pham-vi">
      <legend>Phạm vi áp dụng</legend>
      <Tich ten="Mọi chi nhánh" co={!gt} doi={(v) => doi(v ? null : cn.map((c) => c.id))} />
      {gt && cn.map((c) => <Tich key={c.id} ten={c.ten} co={gt.includes(c.id)} doi={(v) => doi(v ? [...gt, c.id] : gt.filter((i) => i !== c.id))} />)}
      {gt?.length === 0 && <p className="loi">Chọn ít nhất một chi nhánh</p>}
      {gt && <p className="mo">Chi nhánh không chọn sẽ không thấy tài khoản này khi thu, chi, bán hàng. Phiếu cũ vẫn xem được.</p>}
    </fieldset>
  );
}
