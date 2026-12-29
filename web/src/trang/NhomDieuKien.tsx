import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { DieuKienKhach, MaTen, NhomDieuKien } from '../../../shared/kieu.ts';
import { bo, gui, sua, useDanhMuc, useTai, vnd } from '../api.ts';
import { bao, Cuon, Hop, O, useCo, useLenh, viSaoMo, XacNhan } from '../ui.tsx';
import { chuoiDieuKien, gonDieuKien, OLocThem } from './LocDoiTac.tsx';

type FormNhomDk = Pick<NhomDieuKien, 'ten' | 'dieu_kien' | 'ghi_chu'> & { id?: string };

/** Đặt tên và lưu một bộ điều kiện. Mở từ màn Nhóm khách hoặc từ bộ lọc đang dùng ở danh sách khách. */
export function HopNhomDieuKien({ san, dong, xong }: { san?: FormNhomDk; dong: () => void; xong: () => void }) {
  const [b, dat] = useState<FormNhomDk>(san ?? { ten: '', dieu_kien: {}, ghi_chu: '' });
  const nhom = useDanhMuc<MaTen[]>('/api/nhom-khach');
  const co = useCo();
  const l = useLenh();
  const doi = (o: DieuKienKhach) => dat((x) => ({ ...x, dieu_kien: { ...x.dieu_kien, ...o } }));
  const coDk = !!chuoiDieuKien(b.dieu_kien);
  return (
    <Hop
      ten={b.id ? 'Sửa nhóm theo điều kiện' : 'Thêm nhóm theo điều kiện'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.ten.trim() || !coDk}
          data-thieu={viSaoMo(!coDk && 'Ghi ít nhất một điều kiện')}
          onClick={() =>
            l.chay(async () => {
              const gt = { ten: b.ten, dieu_kien: gonDieuKien(b.dieu_kien), ghi_chu: b.ghi_chu };
              await (b.id ? sua(`/api/nhom-dieu-kien/${b.id}`, gt) : gui('/api/nhom-dieu-kien', gt));
              bao(`Đã lưu nhóm ${b.ten}`);
              xong();
            })
          }
        >
          Lưu
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Tên nhóm" bat>
          <input value={b.ten} maxLength={100} onChange={(e) => dat({ ...b, ten: e.target.value })} />
        </O>
        <O ten="Ghi chú">
          <input value={b.ghi_chu} maxLength={300} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
        </O>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Khách phải đúng mọi điều kiện ghi dưới đây. Ô để trống thì không xét. Nhóm này chỉ để lọc và xem, không đổi giá bán.
      </p>
      <div className="cot">
        <O ten="Nhóm khách">
          <select value={b.dieu_kien.nhom ?? ''} onChange={(e) => doi({ nhom: e.target.value || undefined })}>
            <option value="">Tất cả</option>
            {nhom?.map((n) => (
              <option key={n.id}>{n.ten}</option>
            ))}
          </select>
        </O>
        <OLocThem khach trongForm dk={b.dieu_kien} doi={doi} xemDu={co('khach.sua', 'du_lieu.xuat')} />
      </div>
      {!coDk && <p className="mo">Hãy ghi ít nhất một điều kiện.</p>}
    </Hop>
  );
}

/** Danh sách nhóm theo điều kiện ở màn Nhóm khách. */
export function KhoiNhomDieuKien() {
  const { data, loi, lai } = useTai<NhomDieuKien[]>('/api/nhom-dieu-kien?dem=1');
  const [b, dat] = useState<FormNhomDk | 'moi' | null>(null);
  const [xoa, datXoa] = useState<NhomDieuKien | null>(null);
  return (
    <>
      <div className="tua">
        <h2 style={{ margin: 0 }}>Nhóm theo điều kiện</h2>
        <button type="button" className="nut day" onClick={() => dat('moi')}>
          <Plus size={16} />
          Tự tạo nhóm
        </button>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        App tự tìm khách đúng điều kiện mỗi lần mở. Chỉ để lọc và xem, không giảm giá.
      </p>
      {loi && <p className="loi">{loi}</p>}
      <div className="khoi" style={{ padding: 0 }}>
        <Cuon>
          <table className="the-dt du-ten">
            <thead>
              <tr>
                <th>Tên nhóm</th>
                <th>Gồm những ai</th>
                <th className="so">Số khách</th>
                <th>Việc</th>
              </tr>
            </thead>
            <tbody>
              {data?.map((n) => (
                <tr key={n.id}>
                  <td className="ca-dong" data-ten="Tên nhóm">
                    <b>{n.ten}</b>
                  </td>
                  <td data-ten="Gồm những ai">{n.ghi_chu}</td>
                  <td className="so" data-ten="Số khách">
                    {n.so_khach === null ? '' : <Link to={`/doi-tac/khach?${chuoiDieuKien(n.dieu_kien)}`}>{vnd(n.so_khach)}</Link>}
                  </td>
                  <td className="ca-dong">
                    <span className="hang-nut">
                      <Link className="nut" to={`/doi-tac/khach?${chuoiDieuKien(n.dieu_kien)}`}>
                        Xem khách
                      </Link>
                      {!n.mau && (
                        <>
                          <button type="button" className="nut" onClick={() => dat(n)}>
                            Sửa
                          </button>
                          <button type="button" className="nut nguy" onClick={() => datXoa(n)}>
                            Xóa
                          </button>
                        </>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cuon>
      </div>
      {b && <HopNhomDieuKien san={b === 'moi' ? undefined : b} dong={() => dat(null)} xong={() => (dat(null), lai())} />}
      {xoa && (
        <XacNhan
          cau={`Xóa nhóm ${xoa.ten}? Khách vẫn còn nguyên, chỉ mất bộ điều kiện này.`}
          nut="Xóa nhóm"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/nhom-dieu-kien/${xoa.id}`), bao('Đã xóa'), lai())}
        />
      )}
    </>
  );
}
