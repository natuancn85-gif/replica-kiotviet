import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { soLe, useTai, vnd } from '../api.ts';
import { Bang, Cuon, OTim, Tab, the, useCho, useCo, useToi } from '../ui.tsx';
import { LichSuLo } from './ChiTietLo.tsx';
import { type LoCuaHang, ngayLo } from './Lo.tsx';
import { NoiHang, NoiLo } from './Noi.tsx';

interface LoTrongKho {
  id: string;
  hang_hoa_id: string;
  ma: string;
  ten: string;
  don_vi: string;
  so_lo: string;
  han_dung: string | null;
  ton: string;
  con_ngay: number | null;
  gia_tri?: string | null;
}
export function TrangLo() {
  const co = useCo();
  const [ts] = useSearchParams();
  const [tab, datTab] = useState('lo');
  const [q, datQ] = useState('');
  const [han, datHan] = useState(ts.get('han') ?? '');
  const [xuat, datXuat] = useState('');
  const von = co('gia_von.xem');
  const lo = tab === 'lo';
  const { nhac_han_ngay: nhac } = useToi().thiet_lap;
  return (
    <main className="trang">
      <div className="tua">
        <h1>Lô, hạn dùng, serial</h1>
        <OTim gt={q} doi={datQ} goiY={lo ? 'Tìm số lô, tên hàng' : 'Tìm serial, tên hàng'} />
        {lo ? (
          <select aria-label="Hạn dùng" style={{ width: 'auto' }} value={han} onChange={(e) => datHan(e.target.value)}>
            <option value="">Mọi hạn dùng</option>
            <option value="het">Đã hết hạn</option>
            <option value="sap">Sắp hết hạn</option>
            <option value="het_sap">Đã hết hoặc sắp hết hạn</option>
            <option value="con">Còn hạn dài</option>
          </select>
        ) : (
          <select aria-label="Tình trạng" style={{ width: 'auto' }} value={xuat} onChange={(e) => datXuat(e.target.value)}>
            <option value="">Còn trong kho</option>
            <option value="1">Đã bán, đã xuất</option>
          </select>
        )}
      </div>
      <Tab
        ds={[
          ['lo', 'Lô, hạn dùng'],
          ['serial', 'Serial, IMEI'],
        ]}
        dang={tab}
        doi={datTab}
      />
      <Bang<LoTrongKho>
        key={tab}
        url="/api/lo"
        loc={{ loai: tab, q: useCho(q), han: lo ? han : '', da_xuat: lo ? '' : xuat }}
        file={lo ? 'lo-han-dung' : 'serial'}
        rong={lo ? 'Chưa có lô nào khớp. Bật theo dõi lô trong phần sửa hàng hóa, rồi nhập số lô khi nhập hàng' : 'Chưa có serial nào khớp'}
        cot={[
          { ten: lo ? 'Số lô' : 'Serial', ve: (r) => <b>{r.so_lo}</b>, csv: (r) => r.so_lo },
          { ten: 'Mã hàng', ve: (r) => r.ma },
          { ten: 'Tên hàng', ve: (r) => r.ten },
          ...(lo
            ? [
                { ten: 'Hạn dùng', ve: (r: LoTrongKho) => ngayLo(r.han_dung) },
                { ten: 'Tình trạng', ve: (r: LoTrongKho) => the(tinhHan(r.con_ngay, nhac)), csv: (r: LoTrongKho) => tinhHan(r.con_ngay, nhac)[0] },
                { ten: 'Còn', so: true, ve: (r: LoTrongKho) => `${soLe(r.ton)} ${r.don_vi}`, csv: (r: LoTrongKho) => Number(r.ton) },
              ]
            : []),
          ...(von && lo ? [{ ten: 'Giá trị', so: true, ve: (r: LoTrongKho) => vnd(r.gia_tri), csv: (r: LoTrongKho) => Number(r.gia_tri) }] : []),
        ]}
        chiTiet={(r) => (
          <>
            <p style={{ margin: 0 }}>
              Hàng: <NoiHang ma={r.ma} ten={`${r.ma}, ${r.ten}`} />
            </p>
            <LichSuLo id={r.id} />
          </>
        )}
      />
    </main>
  );
}
/** `nhac`: số ngày báo trước ở Thiết lập. Tô vàng đúng những lô mà Tổng quan nhắc. */
const tinhHan = (n: number | null, nhac: number): [string, string] =>
  n === null ? ['Không có hạn', ''] : n < 0 ? [`Quá hạn ${-n} ngày`, 'do'] : n <= nhac ? [`Còn ${n} ngày`, 'vang'] : [`Còn ${n} ngày`, 'xanh'];
/** Máy chủ trả nhiều nhất từng này lô, serial của một mặt hàng. */
const LIET_KE = 2000;
export const DsLo = ({ hang }: { hang: string }) => {
  const [het, dat] = useState('');
  const { data, loi } = useTai<LoCuaHang[]>(`/api/hang-hoa/${hang}/lo${het ? '?tat_ca=1' : ''}`);
  if (loi) return <p className="loi">{loi}</p>;
  return (
    <>
      <select aria-label="Lọc" style={{ width: 'auto', marginBottom: 8 }} value={het} onChange={(e) => dat(e.target.value)}>
        <option value="">Còn trong kho</option>
        <option value="1">Tất cả, gồm đã hết</option>
      </select>
      <Cuon>
        <table>
          <thead>
            <tr>
              <th>Số lô, serial</th>
              <th>Hạn dùng</th>
              <th className="so">Còn</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((l) => (
              <tr key={l.id}>
                <td>
                  <b>
                    <NoiLo id={l.id} ma={l.so_lo} />
                  </b>
                </td>
                <td>
                  {ngayLo(l.han_dung)}
                  {l.het_han && <span className="the do"> Hết hạn</span>}
                </td>
                <td className="so">{soLe(l.ton)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      {data?.length === 0 && <p className="mo">Chưa có lô nào</p>}
      {(data?.length ?? 0) >= LIET_KE && (
        <p className="mo">
          Chỉ liệt kê {vnd(LIET_KE)} dòng: cái còn trong kho trước, rồi tới cái mới nhất. Tìm cái cũ hơn ở menu Hàng hóa, mục Lô, hạn dùng, serial.
        </p>
      )}
    </>
  );
};
