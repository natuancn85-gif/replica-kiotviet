// Từ hồ sơ một nhân viên mở sang việc họ đã làm và tiền họ đã nhận: hóa đơn đã bán, ca giữ két, đơn đã giao, máy đã sửa, lương, phiếu thu chi.
import { useState } from 'react';
import type { NhanVien } from '../../../shared/kieu.ts';
import type { LuongCuaNguoi } from '../../../shared/kieu-noi.ts';
import { useTai, vnd } from '../api.ts';
import { Cuon, LamMoiCtx, Tab, useCo, useToi } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { LA_KHO, LOAI } from './ChiTietPhieu.tsx';
import { DsGiao, DsKhach, DsPhieu, DsQuy, DsSua } from './DsNoi.tsx';
import { DsViec } from './DsViec.tsx';
import { DsCa } from './KetCa.tsx';
import { cachPhay, LinkNoi, NoiDoiTac, NoiQuy, NoiTaiKhoan, NutHop, useDungSua } from './Noi.tsx';

type MucXem = [string, string][];
const loc = (ds: [string, string, boolean][]): MucXem => ds.flatMap(([k, t, duoc]): MucXem => (duoc ? [[k, t]] : []));
/** Việc ghi theo tài khoản đăng nhập `tk`. Ai cũng xem được phần của chính mình. */
export function useMucTk(tk: string): MucXem {
  const co = useCo();
  const toi = useToi();
  const sua = useDungSua();
  const minh = tk === toi.id;
  const phieu = minh || co('chung_tu.xem_het');
  return loc([
    ['ban', 'Hóa đơn đã bán', phieu && co(...LOAI.HD!.quyen)],
    ['dat', 'Đơn đặt đã nhận', phieu && toi.thiet_lap.dung_dat_hang && co(...LOAI.DH!.quyen)],
    ['lap', 'Phiếu đã lập', phieu],
    ['ca', 'Ca bán hàng', minh || co('bao_cao.xem')],
    ['sua', 'Máy đã sửa', sua],
    ['khach', 'Khách phụ trách', co('khach.sua', 'khach.no', 'ban.tao')],
    ['thu', 'Thu chi đã lập', co('quy.xem')],
    ['viec', 'Lịch sử thao tác', co('thiet_lap.sua')],
  ]);
}
export function NoiDungTk({ tab, tk }: { tab: string; tk: string }) {
  switch (tab) {
    case 'ban':
      return <DsPhieu loai="HD" nguoi loc={{ nguoi_ban: tk }} rong="Chưa bán hóa đơn nào" />;
    case 'dat':
      return <DsPhieu loai="DH" nguoi loc={{ nguoi_ban: tk }} rong="Chưa nhận đơn đặt hàng nào" />;
    case 'lap':
      return <PhieuDaLap tk={tk} />;
    case 'ca':
      return <DsCa nguoi={false} loc={{ nguoi: tk }} />;
    case 'sua':
      return <DsSua loc={{ ky_thuat: tk }} />;
    case 'khach':
      return <DsKhach loc={{ phu_trach: tk }} rong="Chưa được giao khách nào" />;
    case 'thu':
      return <DsQuy loc={{ nguoi_tao: tk }} />;
    case 'viec':
      return <DsViec loc={{ nguoi: tk }} />;
  }
  return null;
}
/** Phiếu người này đã lập, mỗi loại một nút kèm số phiếu, để người làm kho hay mua hàng cũng xem được việc của mình. */
function PhieuDaLap({ tk }: { tk: string }) {
  const { data, loi } = useTai<{ loai: string; so: number }[]>(`/api/nguoi/${tk}/phieu`);
  const [chon, dat] = useState('');
  if (loi) return <p className="loi">{loi}</p>;
  if (!data) return <p className="mo">Đang tải</p>;
  const ds = Object.keys(LOAI).flatMap((k) => data.filter((d) => d.loai === k));
  if (!ds.length) return <p className="trong-rong">Chưa lập phiếu nào ở chi nhánh này</p>;
  const loai = chon || ds[0]!.loai;
  return (
    <>
      <div className="hang-nut" style={{ marginBottom: 8 }}>
        {ds.map((d) => (
          <button
            type="button"
            key={d.loai}
            className={`nut ${d.loai === loai ? 'chinh' : ''}`}
            aria-pressed={d.loai === loai}
            onClick={() => dat(d.loai)}
          >
            {LOAI[d.loai]!.ten} ({vnd(d.so)})
          </button>
        ))}
      </div>
      <DsPhieu key={loai} loai={loai} nguoi={!LA_KHO.includes(loai)} loc={{ nguoi_lap: tk }} />
    </>
  );
}

/** Phòng ban, chức danh: bấm vào thấy mọi người cùng phòng, cùng chức danh. */
const CungNhom = ({ n }: { n: NhanVien }) =>
  cachPhay(
    (
      [
        ['phong_ban', 'Phòng ban'],
        ['chuc_danh', 'Chức danh'],
      ] as const
    ).flatMap(([k, ten]) =>
      n[k]
        ? [
            <LinkNoi key={k} toi={`/nhan-vien/ho-so?${k}=${encodeURIComponent(n[k])}`}>
              {ten} {n[k]}
            </LinkNoi>,
          ]
        : [],
    ),
  );
export function ChiTietNv({ n }: { n: NhanVien }) {
  const co = useCo();
  const { dung_giao_hang } = useToi().thiet_lap;
  const tk = n.nguoi_dung_id;
  // Hóa đơn, ca, phiếu sửa chữa ghi theo tài khoản đăng nhập; đơn giao, lương, phiếu thu chi ghi theo hồ sơ.
  const mucTk = useMucTk(tk ?? 'chưa gắn');
  const hoSo = loc([
    ['giao', 'Đơn đã giao', !!dung_giao_hang && co('giao_hang.sua')],
    ['luong', 'Lương', co('luong.xem')],
    ['quy', 'Tiền đã nhận, đã nộp', co('quy.xem')],
  ]);
  const muc = [...(tk ? mucTk : []), ...hoSo];
  const [tab, datTab] = useState(muc[0]?.[0] ?? '');
  return (
    <div className="cot">
      {!tk && mucTk.length > 0 && (
        <p className="mo" style={{ margin: 0 }}>
          Hồ sơ này chưa gắn tài khoản đăng nhập nên chưa nối được với hóa đơn, ca bán hàng và phiếu sửa chữa. Bấm Sửa rồi chọn ở ô Tài khoản đăng
          nhập.
        </p>
      )}
      {n.ten_dang_nhap && (
        <p style={{ margin: 0 }}>
          Tài khoản đăng nhập: <NoiTaiKhoan ten={n.ten_dang_nhap} />
        </p>
      )}
      {co('cham_cong.sua') && n.hoat_dong && (
        <p style={{ margin: 0 }}>
          <LinkNoi toi={`/nhan-vien/lich?q=${encodeURIComponent(n.ten)}`}>Lịch làm</LinkNoi>,{' '}
          <LinkNoi toi={`/nhan-vien/cham-cong?q=${encodeURIComponent(n.ten)}`}>bảng công tháng</LinkNoi> của người này
        </p>
      )}
      {co('luong.xem') && !!(n.mau_luong || n.bang_hoa_hong) && (
        <p style={{ margin: 0 }}>
          {cachPhay([
            ...(n.mau_luong
              ? [
                  <LinkNoi key="mau" toi="/nhan-vien/mau-luong">
                    Mẫu lương {n.mau_luong}
                  </LinkNoi>,
                ]
              : []),
            ...(n.bang_hoa_hong
              ? [
                  <LinkNoi key="hh" toi="/nhan-vien/hoa-hong">
                    Bảng hoa hồng {n.bang_hoa_hong}
                  </LinkNoi>,
                ]
              : []),
          ])}
        </p>
      )}
      {!!(n.phong_ban || n.chuc_danh) && (
        <p style={{ margin: 0 }}>
          <CungNhom n={n} />
        </p>
      )}
      {n.ghi_chu && (
        <p style={{ margin: 0 }}>
          Ghi chú: <CauCoMa cau={n.ghi_chu} />
        </p>
      )}
      {muc.length > 0 && <Tab ds={muc} dang={tab} doi={datTab} />}
      {tk && mucTk.some(([k]) => k === tab) && <NoiDungTk key={tab} tab={tab} tk={tk} />}
      {tab === 'giao' && <DsGiao loc={{ nguoi_giao: n.id }} />}
      {tab === 'luong' && <LuongCua id={n.id} />}
      {tab === 'quy' && <DsQuy loc={{ ho_so_nv: n.id }} />}
    </div>
  );
}

const O_LUONG: [string, (r: LuongCuaNguoi) => number][] = [
  ['Thực nhận', (r) => r.thuc_nhan],
  ['Đã trừ tiền ứng', (r) => r.tam_ung],
  ['Đã trả', (r) => r.da_tra],
  ['Còn phải trả', (r) => r.thuc_nhan - r.da_tra],
];
function LuongCua({ id }: { id: string }) {
  const { data, loi, lai } = useTai<LuongCuaNguoi[]>(`/api/nhan-vien/${id}/bang-luong`);
  if (loi) return <p className="loi">{loi}</p>;
  if (!data) return <p className="mo">Đang tải</p>;
  if (!data.length) return <p className="trong-rong">Chưa chốt lương tháng nào ở chi nhánh này</p>;
  return (
    <LamMoiCtx.Provider value={lai}>
      <Cuon>
        <table className="the-dt">
          <thead>
            <tr>
              <th>Tháng</th>
              {O_LUONG.map(([t]) => (
                <th key={t} className="so">
                  {t}
                </th>
              ))}
              <th>Phiếu chi</th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id}>
                <td data-ten="Tháng">
                  <LinkNoi toi={`/nhan-vien/luong?thang=${r.thang.slice(0, 7)}`}>
                    {r.thang.slice(5, 7)}/{r.thang.slice(0, 4)}
                  </LinkNoi>
                </td>
                {O_LUONG.map(([t, so]) => (
                  <td key={t} className="so" data-ten={t}>
                    {vnd(so(r))}
                  </td>
                ))}
                <td data-ten="Phiếu chi">
                  <CacPhieuChi ds={r.phieu} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
    </LamMoiCtx.Provider>
  );
}
export const CacPhieuChi = ({ ds }: { ds: LuongCuaNguoi['phieu'] }) =>
  ds.map((p, i) => (
    <span key={p.id}>
      {i > 0 && ', '}
      <NoiQuy id={p.id} ma={p.ma} />
    </span>
  ));

/** Số người đang theo một bảng hoa hồng, một mẫu lương. Bấm vào thì thấy tên từng người. */
export const SoNguoi = ({ so, ten, dung }: { so: number; ten: string; dung: (n: NhanVien) => boolean }) =>
  so ? (
    <NutHop chu={so} ten={ten}>
      {() => <TenNguoi so={so} dung={dung} />}
    </NutHop>
  ) : (
    0
  );
function TenNguoi({ so, dung }: { so: number; dung: (n: NhanVien) => boolean }) {
  const { data, loi } = useTai<NhanVien[]>('/api/nhan-vien');
  if (loi) return <p className="loi">{loi}</p>;
  if (!data) return <p className="mo">Đang tải</p>;
  const ds = data.filter(dung);
  return (
    <>
      <ul className="xep">
        {ds.map((n) => (
          <li key={n.id}>
            <NoiDoiTac loai="nhan_vien" ma={n.ma} ten={n.ten} />
            <span className="mo">{[n.phong_ban, n.chuc_danh, !n.hoat_dong && 'đã nghỉ'].filter(Boolean).join(', ')}</span>
          </li>
        ))}
      </ul>
      {so > ds.length && (
        <p className="mo" style={{ margin: 0 }}>
          Còn {so - ds.length} người ở chi nhánh khác.
        </p>
      )}
    </>
  );
}
