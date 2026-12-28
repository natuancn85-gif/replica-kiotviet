// Danh mục quanh hàng hóa: nhóm hàng nhiều cấp, thương hiệu, vị trí, thuộc tính, đơn vị tính.
import { Plus } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { DanhMucHang, NhanHang, NhomHang as Nhom } from '../../../shared/kieu.ts';
import { bo, gui, sua, thamSo, useTai, vnd } from '../api.ts';
import { bao, Cuon, Hop, O, useLenh, XacNhan } from '../ui.tsx';
import { LinkNoi } from './Noi.tsx';

type Loai = 'nhom' | 'thuong_hieu' | 'vi_tri' | 'don_vi' | 'thuoc_tinh' | 'gia_tri';
const TEN: Record<Loai, string> = {
  nhom: 'nhóm hàng',
  thuong_hieu: 'thương hiệu',
  vi_tri: 'vị trí',
  don_vi: 'đơn vị tính',
  thuoc_tinh: 'thuộc tính',
  gia_tri: 'giá trị',
};
/** Nhóm hàng tối đa 3 cấp nên chỉ nhóm cấp 1, 2 làm nhóm cha được. */
const CAP_CHA = 2;
interface DangSua {
  loai: Loai;
  id?: string;
  cu?: string;
  ten: string;
  cha: string;
  /** Tên thuộc tính, khi đang đổi một giá trị của nó. */
  cua?: string;
}
interface HangBang {
  khoa: string;
  ten: string;
  cap: number;
  so_hang: number;
  /** Điều kiện lọc để mở đúng số hàng này ở trang Hàng hóa. Không có thì chỉ hiện số. */
  loc?: Record<string, string>;
  sua: () => void;
  xoa?: () => void;
}

function BangTen({ ds, trong }: { ds: HangBang[] | undefined; trong: string }) {
  return (
    <Cuon>
      <table>
        <thead>
          <tr>
            <th>Tên</th>
            <th className="so">Số hàng</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {ds?.map((n) => (
            <tr key={n.khoa}>
              <td style={{ paddingLeft: 10 + (n.cap - 1) * 22 }}>{n.cap === 1 ? <b>{n.ten}</b> : n.ten}</td>
              <td className="so">
                {n.loc && n.so_hang ? (
                  <LinkNoi toi={`/hang-hoa?${thamSo({ ...n.loc, trang_thai: 'tat_ca' })}`}>{vnd(n.so_hang)}</LinkNoi>
                ) : (
                  vnd(n.so_hang)
                )}
              </td>
              <td>
                <span className="hang-nut" style={{ flexWrap: 'nowrap' }}>
                  <button type="button" className="nut" onClick={n.sua}>
                    Sửa
                  </button>
                  {n.xoa && (
                    <button type="button" className="nut nguy" onClick={n.xoa}>
                      Xóa
                    </button>
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {ds?.length === 0 && <div className="trong-rong">{trong}</div>}
    </Cuon>
  );
}
const Muc = ({ ten, mo, children }: { ten: string; mo?: string; children: ReactNode }) => (
  <section className="khoi cot" style={{ maxWidth: 860 }}>
    <h2 style={{ margin: 0 }}>{ten}</h2>
    {mo && <p className="mo sat">{mo}</p>}
    {children}
  </section>
);

export function NhomHang() {
  const nhom = useTai<Nhom[]>('/api/nhom-hang');
  const nhan = useTai<DanhMucHang>('/api/nhan-hang');
  const [hop, datHop] = useState<DangSua | null>(null);
  const [xoa, datXoa] = useState<{ cau: string; lam: () => Promise<unknown> } | null>(null);
  const l = useLenh();
  const lai = () => (nhom.lai(), nhan.lai());
  const theoTen = (loai: Exclude<Loai, 'nhom'>, ds: NhanHang[] | undefined, cua?: string): HangBang[] | undefined =>
    ds?.map((n) => ({
      khoa: n.ten,
      ten: n.ten,
      cap: 1,
      so_hang: n.so_hang,
      // Lọc hàng theo đơn vị tính thì chưa có, nên đơn vị chỉ hiện số.
      loc: loai === 'don_vi' ? undefined : loai === 'gia_tri' ? { thuoc_tinh: cua!, gia_tri: n.ten } : { [loai]: n.ten },
      sua: () => datHop({ loai, cu: n.ten, ten: n.ten, cha: '', cua }),
      // Hàng nào cũng phải có đơn vị nên chỉ đổi tên hoặc gộp được.
      xoa:
        loai === 'don_vi'
          ? undefined
          : () =>
              datXoa({
                cau: `Bỏ ${TEN[loai]} ${n.ten} khỏi ${vnd(n.so_hang)} hàng?`,
                lam: () => sua('/api/nhan-hang', { loai, thuoc_tinh: cua, cu: n.ten, moi: '' }),
              }),
    }));
  // Không cho chọn chính nhóm đang sửa hoặc nhóm con của nó làm nhóm cha.
  const goc = hop?.loai === 'nhom' ? nhom.data?.find((n) => n.id === hop.id) : undefined;
  const chaDuoc = nhom.data?.filter((n) => n.cap <= CAP_CHA && (!goc || (n.id !== goc.id && !n.duong.startsWith(`${goc.duong} / `)))) ?? [];
  const luu = () =>
    l.chay(async () => {
      const h = hop!;
      if (h.loai !== 'nhom') await sua('/api/nhan-hang', { loai: h.loai, thuoc_tinh: h.cua, cu: h.cu, moi: h.ten });
      else if (h.id) await sua(`/api/nhom-hang/${h.id}`, { ten: h.ten, cha_id: h.cha || null });
      else await gui('/api/nhom-hang', { ten: h.ten, cha_id: h.cha || null });
      datHop(null);
      lai();
      bao('Đã lưu');
    });
  return (
    <>
      <Muc ten="Nhóm hàng" mo="Nhóm có thể nằm trong nhóm khác, tối đa 3 cấp. Lọc theo nhóm cha thì ra cả hàng của nhóm con.">
        <div>
          <button type="button" className="nut chinh" onClick={() => datHop({ loai: 'nhom', ten: '', cha: '' })}>
            <Plus size={16} />
            Thêm nhóm hàng
          </button>
        </div>
        <BangTen
          trong="Chưa có nhóm hàng nào"
          ds={nhom.data?.map((n) => ({
            khoa: n.id,
            ten: n.ten,
            cap: n.cap,
            so_hang: n.so_hang_ca,
            loc: { nhom: n.id },
            sua: () => datHop({ loai: 'nhom', id: n.id, cu: n.ten, ten: n.ten, cha: n.cha_id ?? '' }),
            xoa: () =>
              datXoa({ cau: `Xóa nhóm ${n.ten}? Chỉ xóa được nhóm không còn hàng và không còn nhóm con.`, lam: () => bo(`/api/nhom-hang/${n.id}`) }),
          }))}
        />
      </Muc>
      <Muc ten="Thương hiệu" mo="Thương hiệu, vị trí, thuộc tính, đơn vị tạo ngay khi nhập hàng hóa. Ở đây để đổi tên hoặc gộp hàng loạt.">
        <BangTen trong="Chưa có thương hiệu nào" ds={theoTen('thuong_hieu', nhan.data?.thuong_hieu)} />
      </Muc>
      <Muc ten="Vị trí để hàng">
        <BangTen trong="Chưa có vị trí nào" ds={theoTen('vi_tri', nhan.data?.vi_tri)} />
      </Muc>
      <Muc ten="Thuộc tính" mo="Ví dụ màu, cỡ, chất liệu. Bấm Các giá trị để sửa từng giá trị.">
        <BangTen trong="Chưa có thuộc tính nào" ds={theoTen('thuoc_tinh', nhan.data?.thuoc_tinh)} />
        {nhan.data?.thuoc_tinh.map((t) => (
          <details className="o-nhom" key={t.ten}>
            <summary>
              Các giá trị của {t.ten} ({t.gia_tri.length})
            </summary>
            <BangTen trong="" ds={theoTen('gia_tri', t.gia_tri, t.ten)} />
          </details>
        ))}
      </Muc>
      <Muc ten="Đơn vị tính" mo="Đổi tên ở đây là đổi cho mọi hàng đang dùng. Phiếu đã lập giữ tên đơn vị lúc lập.">
        <BangTen trong="Chưa có đơn vị nào" ds={theoTen('don_vi', nhan.data?.don_vi)} />
      </Muc>
      {hop && (
        <Hop
          ten={hop.cu ? `Sửa ${TEN[hop.loai]}` : 'Thêm nhóm hàng'}
          dong={() => datHop(null)}
          duoi={
            <button type="button" className="nut chinh" disabled={l.dang || !hop.ten.trim()} onClick={() => void luu()}>
              Lưu
            </button>
          }
        >
          <div className="cot">
            <O ten="Tên" bat>
              <input value={hop.ten} onChange={(e) => datHop({ ...hop, ten: e.target.value })} />
            </O>
            {hop.loai === 'nhom' ? (
              <O ten="Nhóm cha">
                <select value={hop.cha} onChange={(e) => datHop({ ...hop, cha: e.target.value })}>
                  <option value="">Không, là nhóm ngoài cùng</option>
                  {chaDuoc.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.duong}
                    </option>
                  ))}
                </select>
              </O>
            ) : (
              <p className="mo sat">Ghi trùng tên đang có thì gộp hai tên làm một.</p>
            )}
          </div>
        </Hop>
      )}
      {xoa && <XacNhan cau={xoa.cau} nut="Xóa" dong={() => datXoa(null)} lam={async () => (await xoa.lam(), lai(), bao('Đã xóa'))} />}
    </>
  );
}
