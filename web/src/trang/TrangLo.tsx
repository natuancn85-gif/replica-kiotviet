import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { type Dong, gio, soLe, useTai, vnd } from '../api.ts';
import { Bang, Hop, OTim, Tab, the, useCho, useCo } from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';

import { ngayLo } from './Lo.tsx';

export function TrangLo() {
  const co = useCo();
  const [ts] = useSearchParams();
  const [tab, datTab] = useState('lo');
  const [q, datQ] = useState('');
  const [han, datHan] = useState(ts.get('han') ?? '');
  const [xuat, datXuat] = useState('');
  const von = co('gia_von.xem');
  const lo = tab === 'lo';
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
      <Bang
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
                { ten: 'Hạn dùng', ve: (r: Dong) => ngayLo(r.han_dung) },
                { ten: 'Tình trạng', ve: (r: Dong) => the(tinhHan(r.con_ngay)), csv: (r: Dong) => tinhHan(r.con_ngay)[0] },
                { ten: 'Còn', so: true, ve: (r: Dong) => `${soLe(r.ton)} ${r.don_vi}`, csv: (r: Dong) => Number(r.ton) },
              ]
            : []),
          ...(von && lo ? [{ ten: 'Giá trị', so: true, ve: (r: Dong) => vnd(r.gia_tri), csv: (r: Dong) => Number(r.gia_tri) }] : []),
        ]}
        chiTiet={(r) => <LichSuLo id={r.id} />}
      />
    </main>
  );
}
const tinhHan = (n: number | null): [string, string] =>
  n === null ? ['Không có hạn', ''] : n < 0 ? [`Quá hạn ${-n} ngày`, 'do'] : n <= 30 ? [`Còn ${n} ngày`, 'vang'] : [`Còn ${n} ngày`, 'xanh'];
const LOAI: Record<string, string> = {
  HD: 'Bán hàng',
  TH: 'Khách trả',
  PN: 'Nhập hàng',
  TN: 'Trả nhà cung cấp',
  KK: 'Kiểm kho',
  CH: 'Chuyển hàng',
  XH: 'Xuất hủy',
  SX: 'Sản xuất',
};
export function LichSuLo({ id }: { id: string }) {
  const { data, loi } = useTai<Dong[]>(`/api/lo/${id}/lich-su`);
  if (loi) return <p className="loi">{loi}</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>Thời gian</th>
          <th>Việc</th>
          <th>Phiếu</th>
          <th>Đối tác</th>
          <th>Chi nhánh</th>
          <th className="so">Số lượng</th>
        </tr>
      </thead>
      <tbody>
        {data?.map((r) => (
          <tr key={r.stt}>
            <td>{gio(r.thoi_gian)}</td>
            <td>{LOAI[r.loai]}</td>
            <td>{r.chung_tu_id && <NoiPhieu id={r.chung_tu_id} ma={r.ma} />}</td>
            <td>{r.doi_tac}</td>
            <td>{r.chi_nhanh}</td>
            <td className="so">
              <b className={Number(r.so_luong) < 0 ? 'am' : 'duong'}>
                {Number(r.so_luong) > 0 && '+'}
                {soLe(r.so_luong)}
              </b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export const DsLo = ({ hang }: { hang: string }) => {
  const [het, dat] = useState('');
  const { data, loi } = useTai<Dong[]>(`/api/hang-hoa/${hang}/lo${het ? '?tat_ca=1' : ''}`);
  const [mo, datMo] = useState<string | null>(null);
  if (loi) return <p className="loi">{loi}</p>;
  return (
    <>
      <select aria-label="Lọc" style={{ width: 'auto', marginBottom: 8 }} value={het} onChange={(e) => dat(e.target.value)}>
        <option value="">Còn trong kho</option>
        <option value="1">Tất cả, gồm đã hết</option>
      </select>
      <table>
        <thead>
          <tr>
            <th>Số lô, serial</th>
            <th>Hạn dùng</th>
            <th className="so">Còn</th>
            <th>Lịch sử</th>
          </tr>
        </thead>
        <tbody>
          {data?.map((l) => (
            <tr key={l.id}>
              <td>
                <b>{l.so_lo}</b>
              </td>
              <td>
                {ngayLo(l.han_dung)}
                {l.het_han && <span className="the do"> Hết hạn</span>}
              </td>
              <td className="so">{soLe(l.ton)}</td>
              <td>
                <button type="button" className="nut" onClick={() => datMo(l.id)}>
                  Xem
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {data?.length === 0 && <p className="mo">Chưa có lô nào</p>}
      {mo && (
        <Hop rong ten="Lịch sử lô" dong={() => datMo(null)}>
          <LichSuLo id={mo} />
        </Hop>
      )}
    </>
  );
};
