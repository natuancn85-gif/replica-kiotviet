import { type ReactNode, useId, useState } from 'react';
import type { Hang, MaTen } from '../../../shared/kieu.ts';
import { TINH_THANH } from '../../../shared/tinh-thanh.ts';
import { thamSo, useDanhMuc, useTai } from '../api.ts';
import { CauMay, Hop, O, Tich, useCho, useToi } from '../ui.tsx';
import { NoiHang } from './Noi.tsx';

/** Tìm theo từng ô: chữ gõ vào ô nào chỉ dò đúng ô đó. `loc` đưa vào tham số của danh sách, `o` đặt trong khung lọc. */
export function useTimTheoO(ds: [string, string][]): { loc: Record<string, string>; o: ReactNode; dang: boolean; xoa: () => void } {
  const [go, dat] = useState<Record<string, string>>({});
  const [mo, datMo] = useState(false);
  const so = Object.values(go).filter((s) => s.trim()).length;
  return {
    loc: useCho(go),
    dang: so > 0,
    xoa: () => dat({}),
    o: (
      <details className="loc-them" onToggle={(e) => datMo(e.currentTarget.open)}>
        <summary>Tìm theo từng ô{so > 0 && ` (đang tìm ${so} ô)`}</summary>
        {mo && (
          <div>
            {ds.map(([k, ten]) => (
              <O key={k} ten={ten}>
                <input type="search" maxLength={100} value={go[k] ?? ''} onChange={(e) => dat({ ...go, [k]: e.target.value })} />
              </O>
            ))}
            {so > 0 && (
              <button type="button" className="nut" onClick={() => dat({})}>
                Xóa các ô tìm
              </button>
            )}
          </div>
        )}
      </details>
    ),
  };
}
/** Ô lọc chỉ lấy những dòng mình đã đánh dấu sao. */
export const OSao = ({ gt, doi }: { gt: string; doi: (v: string) => void }) => (
  <Tich ten="Chỉ xem dòng có dấu sao" co={!!gt} doi={(v) => doi(v ? '1' : '')} />
);

/**
 * Tên vừa gõ đã có ở một món khác. Hai món trùng tên thì ở quầy khó phân biệt, nên nhắc; vẫn lưu được vì có khi là hai món thật.
 * `bo`: mã của chính món đang sửa và của mẫu hàng nó thuộc về, vì các màu, cỡ của một mẫu thường để cùng tên.
 */
export function TrungTenHang({ ten, bo = [] }: { ten: string; bo?: (string | null | undefined)[] }) {
  const go = useCho(ten.trim(), 400);
  const url = go ? `/api/hang-hoa?${thamSo({ trung_ten: go, trang_thai: 'tat_ca', co: 15 })}` : null;
  const { data, cu } = useTai<{ dong: Hang[] }>(url);
  const h = url && !cu && data?.dong.find((r) => !bo.includes(r.id) && !(r.cung_loai && bo.includes(r.cung_loai)));
  return h ? (
    <span className="mo nho" role="status">
      Đã có {h.ma} cùng tên này{h.hoat_dong ? '' : ', đang ngừng bán'}. Nếu là món khác thì cứ lưu.
    </span>
  ) : null;
}

export interface BoQua {
  ten: string;
  /** Mã hàng, khi `ten` là tên hàng. Hóa đơn thì `ten` đã là mã. */
  ma?: string;
  ly_do: string;
}
/** Làm một việc cho nhiều dòng: kể ra dòng nào chưa làm được và vì sao. */
export const HopBoQua = ({ ds, ten, dong }: { ds: BoQua[]; ten: string; dong: () => void }) => (
  <Hop ten={ten} dong={dong}>
    <ul>
      {ds.map((s, i) => (
        <li key={i}>
          <b>{s.ma ? <NoiHang ma={s.ma} ten={s.ten} /> : <CauMay cau={s.ten} />}</b>: <CauMay cau={s.ly_do} />
        </li>
      ))}
    </ul>
  </Hop>
);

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
  const data = useDanhMuc<MaTen[]>('/api/nguoi-dung/ten');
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

/** Dòng chữ tả phạm vi chi nhánh. Chi nhánh người xem không có quyền vào thì chỉ đếm. Danh sách rỗng là nơi duy nhất được dùng đã bị xóa. */
export const tenPhamVi = (ids: string[] | null, cn: MaTen[]) => {
  if (!ids) return 'Mọi chi nhánh';
  if (!ids.length) return 'Chi nhánh đã xóa';
  const ten = cn.filter((c) => ids.includes(c.id)).map((c) => c.ten);
  return [...ten, ...(ids.length > ten.length ? [`${ids.length - ten.length} chi nhánh khác`] : [])].join(', ');
};
/** Chọn chi nhánh được dùng. `null` là mọi chi nhánh, kể cả chi nhánh mở sau này. Danh sách rỗng là chưa chọn nơi nào: nơi gọi không cho lưu. */
export function OPhamVi({ gt, doi, dan }: { gt: string[] | null; doi: (ids: string[] | null) => void; dan: string }) {
  const cn = useToi().chi_nhanh;
  const khac = gt?.filter((i) => !cn.some((c) => c.id === i)).length ?? 0;
  return (
    <fieldset className="o-pham-vi">
      <legend>Phạm vi áp dụng</legend>
      <Tich ten="Mọi chi nhánh" co={!gt} doi={(v) => doi(v ? null : cn.map((c) => c.id))} />
      {gt && cn.map((c) => <Tich key={c.id} ten={c.ten} co={gt.includes(c.id)} doi={(v) => doi(v ? [...gt, c.id] : gt.filter((i) => i !== c.id))} />)}
      {khac > 0 && <p className="mo">Đang dùng cả ở {khac} chi nhánh khác mà bạn không vào được.</p>}
      {gt?.length === 0 && <p className="loi">Chọn ít nhất một chi nhánh</p>}
      {gt && <p className="mo">{dan}</p>}
    </fieldset>
  );
}
