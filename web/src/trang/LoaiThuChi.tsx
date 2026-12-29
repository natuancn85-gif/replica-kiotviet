// Danh mục loại thu chi: dùng ở phiếu thu, phiếu chi, phiếu mua dịch vụ và bảng chi phí của báo cáo.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { LoaiThuChi } from '../../../shared/kieu.ts';
import { bo, gui, sua, useTai } from '../api.ts';
import { bao, CauLoi, Cuon, Hop, O, Tich, the, useCo, useLenh, XacNhan } from '../ui.tsx';
import { NoiLoaiQuy } from './Noi.tsx';

/** Thêm hoặc sửa một loại. Chiều thu, chi không đổi được sau khi thêm. */
export function HopLoai({ chieu, cu, dong, xong }: { chieu: 'thu' | 'chi'; cu?: LoaiThuChi; dong: () => void; xong: (l: LoaiThuChi) => void }) {
  const [b, dat] = useState({
    ten: cu?.ten ?? '',
    hach_toan: cu?.hach_toan ?? true,
    ghi_chu: cu?.ghi_chu ?? '',
    hoat_dong: cu?.hoat_dong ?? true,
  });
  const l = useLenh(true);
  const luu = async () => {
    const { hoat_dong: _, ...moi } = b;
    const r = cu
      ? await sua(`/api/loai-thu-chi/${cu.id}`, b).then(() => ({ ...cu, ...b }))
      : await gui<LoaiThuChi>('/api/loai-thu-chi', { ...moi, chieu });
    bao(cu ? 'Đã lưu loại thu chi' : `Đã thêm loại ${b.ten.trim()}`);
    xong(r);
  };
  return (
    <Hop
      ten={cu ? `Sửa ${cu.ten}` : `Thêm loại ${chieu}`}
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={l.dang || !b.ten.trim()} onClick={() => l.chay(luu)}>
          Lưu loại
        </button>
      }
    >
      <O ten="Tên loại" bat>
        <input
          value={b.ten}
          maxLength={100}
          placeholder={chieu === 'chi' ? 'Ví dụ: Tiền thuê mặt bằng' : 'Ví dụ: Bán vỏ bao'}
          onChange={(e) => dat({ ...b, ten: e.target.value })}
        />
      </O>
      <Tich ten="Tính vào kết quả kinh doanh" co={b.hach_toan} doi={(hach_toan) => dat({ ...b, hach_toan })} />
      <p className="mo" style={{ margin: 0 }}>
        Bỏ chọn cho khoản không phải lãi lỗ, như góp vốn, rút vốn, vay, trả gốc vay.
      </p>
      <O ten="Ghi chú">
        <input value={b.ghi_chu} maxLength={300} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
      </O>
      {cu && <Tich ten="Đang dùng" co={b.hoat_dong} doi={(hoat_dong) => dat({ ...b, hoat_dong })} />}
      <CauLoi cau={l.loi} />
    </Hop>
  );
}

/** Mục Danh mục loại thu chi trong Thiết lập. */
export function LoaiThuChiTrang() {
  const { data, loi, lai } = useTai<LoaiThuChi[]>('/api/loai-thu-chi?tat_ca=1');
  const [hop, datHop] = useState<{ chieu: 'thu' | 'chi'; cu?: LoaiThuChi } | null>(null);
  const [xoa, datXoa] = useState<LoaiThuChi | null>(null);
  const xemQuy = useCo()('quy.xem');
  const mo = (l: LoaiThuChi, chu: string | number) => (l.so_phieu ? <NoiLoaiQuy loai={`tu:${l.id}`} ten={chu} /> : chu);
  return (
    <section className="khoi cot" style={{ maxWidth: 860 }}>
      <div>
        <h2 style={{ margin: 0 }}>Danh mục loại thu chi</h2>
        <p className="mo" style={{ margin: '4px 0 0' }}>
          Chọn loại khi lập phiếu thu, phiếu chi, phiếu mua dịch vụ để cuối tháng biết tiền đi đâu.
        </p>
      </div>
      <div className="hang-nut">
        <button type="button" className="nut chinh" onClick={() => datHop({ chieu: 'chi' })}>
          <Plus size={16} />
          Thêm loại chi
        </button>
        <button type="button" className="nut" onClick={() => datHop({ chieu: 'thu' })}>
          <Plus size={16} />
          Thêm loại thu
        </button>
      </div>
      {loi && <p className="loi">{loi}</p>}
      {(['chi', 'thu'] as const).map((chieu) => (
        <Cuon key={chieu}>
          <table className="the-dt">
            <thead>
              <tr>
                <th>{chieu === 'chi' ? 'Loại chi' : 'Loại thu'}</th>
                <th>Tính vào kết quả kinh doanh</th>
                <th className="so">Số phiếu</th>
                <th>Ghi chú</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {data
                ?.filter((l) => l.chieu === chieu)
                .map((l) => (
                  <tr key={l.id}>
                    <td data-ten={chieu === 'chi' ? 'Loại chi' : 'Loại thu'}>
                      <b>{mo(l, l.ten)}</b>
                    </td>
                    <td data-ten="Tính vào kết quả kinh doanh">{l.hach_toan ? 'Có' : 'Không'}</td>
                    <td className="so" data-ten="Số phiếu">
                      {mo(l, l.so_phieu)}
                    </td>
                    <td data-ten="Ghi chú">{l.ghi_chu}</td>
                    <td data-ten="Trạng thái">{the(l.hoat_dong ? ['Đang dùng', 'xanh'] : ['Đã ngừng', 'do'])}</td>
                    <td data-ten="Thao tác">
                      <span className="hang-nut" style={{ flexWrap: 'nowrap' }}>
                        <button type="button" className="nut" aria-label={`Sửa ${l.ten}`} onClick={() => datHop({ chieu, cu: l })}>
                          Sửa
                        </button>
                        {l.so_phieu > 0 && xemQuy && mo(l, 'Xem trong sổ quỹ')}
                        {!l.so_phieu && (
                          <button type="button" className="nut nguy" aria-label={`Xóa ${l.ten}`} onClick={() => datXoa(l)}>
                            Xóa
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Cuon>
      ))}
      <p className="mo" style={{ margin: 0 }}>
        Loại đã có phiếu thì không xóa được. Bấm Sửa rồi bỏ chọn Đang dùng để không còn thấy khi lập phiếu mới.
      </p>
      {hop && <HopLoai chieu={hop.chieu} cu={hop.cu} dong={() => datHop(null)} xong={() => (datHop(null), lai())} />}
      {xoa && (
        <XacNhan
          cau={`Xóa loại ${xoa.ten}?`}
          nut="Xóa loại"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/loai-thu-chi/${xoa.id}`), bao('Đã xóa loại thu chi'), lai())}
        />
      )}
    </section>
  );
}
