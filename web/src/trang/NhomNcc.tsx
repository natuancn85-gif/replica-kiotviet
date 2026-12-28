import { useState } from 'react';
import { bo, gui, sua, useTai, vnd } from '../api.ts';
import { bao, Cuon, Hop, O, useLenh, XacNhan } from '../ui.tsx';
import { LinkNoi } from './Noi.tsx';

export interface NhomNccDong {
  id: string;
  ten: string;
  ghi_chu: string;
  so_ncc: number;
}

const moNhom = (n: NhomNccDong, chu: string) =>
  n.so_ncc ? <LinkNoi toi={`/doi-tac/nha-cung-cap?nhom=${encodeURIComponent(n.ten)}`}>{chu}</LinkNoi> : chu;
/** Danh mục nhóm nhà cung cấp, mở ngay từ danh sách nhà cung cấp. */
export function HopNhomNcc({ dong }: { dong: () => void }) {
  const { data, loi, lai } = useTai<NhomNccDong[]>('/api/nhom-ncc');
  const TRONG = { id: '', ten: '', ghi_chu: '' };
  const [b, dat] = useState(TRONG);
  const [xoa, datXoa] = useState<NhomNccDong | null>(null);
  const l = useLenh();
  const luu = () =>
    l.chay(async () => {
      const gt = { ten: b.ten, ghi_chu: b.ghi_chu };
      await (b.id ? sua(`/api/nhom-ncc/${b.id}`, gt) : gui('/api/nhom-ncc', gt));
      bao('Đã lưu nhóm nhà cung cấp');
      dat(TRONG);
      lai();
    });
  return (
    <Hop ten="Nhóm nhà cung cấp" dong={dong}>
      <form className="cot" onSubmit={(e) => (e.preventDefault(), void luu())}>
        <div className="luoi2">
          <O ten={b.id ? 'Tên nhóm' : 'Tên nhóm mới'} bat>
            <input value={b.ten} maxLength={100} onChange={(e) => dat({ ...b, ten: e.target.value })} />
          </O>
          <O ten="Ghi chú">
            <input value={b.ghi_chu} maxLength={300} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
          </O>
        </div>
        <div className="hang-nut">
          <button type="submit" className="nut chinh" disabled={l.dang || !b.ten.trim()}>
            {b.id ? 'Lưu nhóm' : 'Thêm nhóm'}
          </button>
          {b.id && (
            <button type="button" className="nut" onClick={() => dat(TRONG)}>
              Bỏ sửa
            </button>
          )}
        </div>
      </form>
      {loi && <p className="loi">{loi}</p>}
      {data?.length === 0 && <p className="trong-rong">Chưa có nhóm nào. Ví dụ: Phân bón, Thuốc bảo vệ thực vật.</p>}
      {!!data?.length && (
        <Cuon>
          <table className="the-dt du-ten">
            <thead>
              <tr>
                <th>Tên nhóm</th>
                <th className="so">Số nhà cung cấp</th>
                <th>Ghi chú</th>
                <th>Việc</th>
              </tr>
            </thead>
            <tbody>
              {data.map((n) => (
                <tr key={n.id}>
                  <td className="ca-dong" data-ten="Tên nhóm">
                    <b>{moNhom(n, n.ten)}</b>
                  </td>
                  <td className="so" data-ten="Số nhà cung cấp">
                    {moNhom(n, vnd(n.so_ncc))}
                  </td>
                  <td data-ten="Ghi chú">{n.ghi_chu}</td>
                  <td className="ca-dong">
                    <span className="hang-nut">
                      <button type="button" className="nut" onClick={() => dat({ id: n.id, ten: n.ten, ghi_chu: n.ghi_chu })}>
                        Sửa
                      </button>
                      <button type="button" className="nut nguy" onClick={() => datXoa(n)}>
                        Xóa
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cuon>
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa nhóm ${xoa.ten}? Nhà cung cấp trong nhóm vẫn còn, chỉ không thuộc nhóm nào nữa.`}
          nut="Xóa nhóm"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/nhom-ncc/${xoa.id}`), bao('Đã xóa'), lai())}
        />
      )}
    </Hop>
  );
}
