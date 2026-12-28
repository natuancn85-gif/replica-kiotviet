// Từ một mặt hàng xem tiếp: đơn nào đang chờ nó, khách nào đã mua, đã nhập của ai, và nó đang nằm ở combo, khuyến mại, voucher, bảng hoa hồng nào.
import type { ReactNode } from 'react';
import type { Hang } from '../../../shared/kieu.ts';
import type { DonChoCuaHang, DungCuaHang, NoiDung } from '../../../shared/kieu-noi.ts';
import { gio, lay, soLe, TRANG_THAI, useTai } from '../api.ts';
import { Cuon, the, useCo, useToi } from '../ui.tsx';
import { LOAI, NoiPhieu } from './ChiTietPhieu.tsx';
import { DsMuaBan } from './DsNoi.tsx';
import { duongUuDai, LinkNoi, NoiDoiTac, NoiHang, NutHop } from './Noi.tsx';

/** Mục nào hiện trong chi tiết hàng: theo quyền của người xem và theo phần cửa hàng đang dùng. */
export function useMucHang(r: Hang): [string, string][] {
  const co = useCo();
  const ban = co(...LOAI.HD!.quyen);
  const nhap = r.loai === 'hang' && co(...LOAI.PN!.quyen);
  const datHang = useToi().thiet_lap.dung_dat_hang && ban;
  const neu = (duoc: boolean, k: string, ten: string): [string, string][] => (duoc ? [[k, ten]] : []);
  return [
    ...neu(datHang || nhap, 'don', 'Đơn đang chờ'),
    ...neu(ban, 'khach', 'Khách đã mua'),
    ...neu(nhap, 'ncc', 'Nhà cung cấp'),
    ['dung', 'Dùng ở đâu'],
  ];
}
export function NoiDungHang({ tab, r }: { tab: string; r: Hang }) {
  switch (tab) {
    case 'don':
      return <DonChoHang r={r} />;
    case 'khach':
      return <DsMuaBan o="hang" id={r.id} ban />;
    case 'ncc':
      return <DsMuaBan o="hang" id={r.id} ban={false} />;
    case 'dung':
      return <DungODau hang={r.id} />;
    default:
      return null;
  }
}

/** Số Khách đặt, Đặt nhà cung cấp ở danh sách: bấm vào thì thấy đúng những đơn tạo nên số đó. */
export function SoDonCho({ r, so }: { r: Hang; so: string }) {
  const co = useCo();
  if (!Number(so)) return '';
  if (!co(...LOAI.DH!.quyen, ...LOAI.DN!.quyen)) return soLe(so);
  return (
    <NutHop chu={soLe(so)} ten={`Đơn đang chờ ${r.ten}`}>
      {() => <DonChoHang r={r} />}
    </NutHop>
  );
}

const TEN_DON = { DH: 'Khách đặt', DN: 'Đặt nhà cung cấp' };
function DonChoHang({ r }: { r: Hang }) {
  const { data, loi } = useTai<DonChoCuaHang>(`/api/hang-hoa/${r.id}/don-cho`);
  if (loi) return <p className="loi">{loi}</p>;
  if (!data) return <p className="mo">Đang tải</p>;
  const { dong, an } = data;
  const khuat = an > 0 && <p className="mo">Còn {an} đơn khác có hàng này mà bạn không được xem.</p>;
  if (!dong.length) return khuat || <p className="trong-rong">Không có đơn nào đang chờ hàng này</p>;
  const tong = (loai: 'DH' | 'DN') => dong.filter((d) => d.loai === loai).reduce((a, d) => a + Number(d.con_goc), 0);
  return (
    <div className="cot">
      <p style={{ margin: 0 }}>
        Khách đang đợi <b>{soLe(tong('DH'))}</b> {r.don_vi}, đang đợi nhà cung cấp giao <b>{soLe(tong('DN'))}</b> {r.don_vi}, trong kho còn{' '}
        <b>{soLe(r.ton)}</b> {r.don_vi}.
      </p>
      <Cuon>
        <table className="the-dt">
          <thead>
            <tr>
              <th>Đơn</th>
              <th>Loại</th>
              <th>Khách, nhà cung cấp</th>
              <th>Ngày đặt</th>
              <th>Hẹn giao</th>
              <th>Trạng thái</th>
              <th className="so">Còn chờ</th>
            </tr>
          </thead>
          <tbody>
            {dong.map((d) => (
              <tr key={`${d.id}${d.don_vi}`}>
                <td data-ten="Đơn">
                  <NoiPhieu id={d.id} ma={d.ma} />
                </td>
                <td data-ten="Loại">{TEN_DON[d.loai]}</td>
                <td data-ten="Khách, nhà cung cấp">
                  {d.doi_tac ? <NoiDoiTac loai={d.loai === 'DH' ? 'khach' : 'ncc'} ma={d.doi_tac_ma} ten={d.doi_tac} /> : 'Không ghi'}
                </td>
                <td data-ten="Ngày đặt">{gio(d.thoi_gian)}</td>
                <td data-ten="Hẹn giao" className={d.tre ? 'am' : ''}>
                  {d.hen_ngay?.split('-').reverse().join('/')}
                  {d.tre && ', trễ hẹn'}
                </td>
                <td data-ten="Trạng thái">{the(TRANG_THAI[d.trang_thai]!)}</td>
                <td className="so" data-ten="Còn chờ">
                  {soLe(d.con)} {d.don_vi}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      {khuat}
    </div>
  );
}

/** Vừa ngừng bán một món: combo, khuyến mại, đợt voucher đang chạy không tự bỏ món đó ra, nên nói rõ nó còn nằm ở đâu. */
export async function cauNgungBan(hang: string): Promise<string> {
  const d = await lay<DungCuaHang>(`/api/hang-hoa/${hang}/dung-o`).catch(() => null);
  const cua = (ten: string, ds: NoiDung[] = []) => ds.filter((n) => n.con_chay && n.cach !== 'nhom').map((n) => `${ten} ${n.ma}`);
  const o = [
    ...(d?.thanh_phan ?? []).filter((t) => t.hoat_dong).map((t) => `${t.loai === 'combo' ? 'combo' : 'hàng sản xuất'} ${t.ma}`),
    ...cua('khuyến mại', d?.khuyen_mai),
    ...cua('đợt voucher', d?.dot_voucher),
  ];
  if (!o.length) return 'Đã ngừng bán';
  const con = o.length - 3;
  return `Đã ngừng bán. Món này còn nằm trong ${o.slice(0, 3).join(', ')}${con > 0 ? ` và ${con} nơi khác` : ''}. Bấm vào mã để mở`;
}

const CACH: Record<NoiDung['cach'], string> = { hang: 'ghi đúng hàng này', nhom: 'theo nhóm hàng', qua: 'là món được tặng, được giảm' };
function DungODau({ hang }: { hang: string }) {
  const { data: d, loi } = useTai<DungCuaHang>(`/api/hang-hoa/${hang}/dung-o`);
  if (loi) return <p className="loi">{loi}</p>;
  if (!d) return <p className="mo">Đang tải</p>;
  const dong = (duong: (n: NoiDung) => string) => (n: NoiDung) => (
    <li key={n.id}>
      <LinkNoi toi={duong(n)}>{n.ten}</LinkNoi> <span className="mo nho">{[n.ma, CACH[n.cach]].filter(Boolean).join(', ')}</span>{' '}
      {!n.con_chay && the(['Đã hết hoặc đã dừng', ''])}
    </li>
  );
  const khoi: [string, ReactNode[]][] = [
    [
      'Thành phần của',
      d.thanh_phan.map((t) => (
        <li key={t.id}>
          <NoiHang ma={t.ma} ten={t.ten} />{' '}
          <span className="mo nho">
            {t.ma}, {t.loai === 'combo' ? 'combo' : 'hàng sản xuất'}, mỗi cái cần {soLe(t.so_luong)}
          </span>{' '}
          {!t.hoat_dong && the(['Ngừng bán', 'do'])}
        </li>
      )),
    ],
    ['Khuyến mại', (d.khuyen_mai ?? []).map(dong((n) => duongUuDai('km', n)))],
    ['Đợt voucher', (d.dot_voucher ?? []).map(dong((n) => duongUuDai('dot', n)))],
    ['Bảng hoa hồng', (d.hoa_hong ?? []).map(dong(() => '/nhan-vien/hoa-hong'))],
  ];
  const co = khoi.filter(([, ds]) => ds.length);
  if (!co.length) return <p className="trong-rong">Hàng này chưa nằm trong combo, khuyến mại, voucher hay bảng hoa hồng nào</p>;
  return (
    <div className="luoi2">
      {co.map(([ten, ds]) => (
        <div key={ten}>
          <b>{ten}</b>
          <ul className="ds-noi">{ds}</ul>
        </div>
      ))}
    </div>
  );
}
