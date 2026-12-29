// Kết ca: từng ca so tiền đếm được với tiền mặt phải có trên sổ, và phiếu đã ghi tiền thừa, thiếu của ca vào sổ quỹ.
import { type ReactNode, useContext, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { CaBan } from '../../../shared/kieu-noi.ts';
import { gio, KY, vnd } from '../api.ts';
import { Bang, BoLoc, ChonKy, type Cot, LamMoiCtx, O, the, useCo } from '../ui.tsx';
import { chuLech, HopCa, NutGhiLech } from './Ca.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { DsQuy } from './DsNoi.tsx';
import { NoiNguoi, NoiQuy } from './Noi.tsx';
import { ONguoi } from './OChung.tsx';

const TT_CA: [string, string][] = [
  ['dang_mo', 'Đang mở'],
  ['mo_lau', 'Quên kết ca'],
  ['da_ket', 'Đã kết'],
  ['lech', 'Đếm lệch tiền'],
  ['chua_ghi', 'Lệch, chưa ghi sổ quỹ'],
];
const tinhTrang = (r: CaBan): [string, string] => (r.qua_ngay ? ['Quên kết ca', 'do'] : ['Đang mở', 'vang']);

/** Tiền lệch của ca đã vào sổ quỹ ở phiếu nào. Chưa vào thì người lập được phiếu thu chi có nút để ghi. */
function OPhieuLech({ r }: { r: CaBan }) {
  const lamMoi = useContext(LamMoiCtx);
  const ghi = useCo()('quy.lap');
  if (r.phieu_lech) return <NoiQuy id={r.phieu_lech.id} ma={r.phieu_lech.ma} />;
  if (!r.lech) return null;
  return ghi ? <NutGhiLech id={r.id} nguoi={r.nguoi} lech={r.lech} xong={lamMoi} /> : the(['Chưa ghi', 'vang']);
}
/**
 * Các cột của bảng ca. `nguoi`: có cột người giữ ca, bỏ đi khi đang đứng ở hồ sơ của người đó.
 * `noi`: dòng không bấm mở ra được, nên tên người và mã trong lý do phải bấm được ngay trên dòng.
 */
export const cotCa = ({ nguoi = true, noi = false }: { nguoi?: boolean; noi?: boolean } = {}): Cot<CaBan>[] => [
  ...(nguoi ? [{ ten: 'Người giữ ca', ve: (r: CaBan) => (noi ? <NoiNguoi ten={r.nguoi} /> : r.nguoi), csv: (r: CaBan) => r.nguoi }] : []),
  { ten: 'Mở ca', sap: 'mo_luc', ve: (r) => gio(r.mo_luc) },
  {
    ten: 'Kết ca',
    sap: 'ket_luc',
    ve: (r) => (r.ket_luc ? gio(r.ket_luc) : the(tinhTrang(r))),
    csv: (r) => (r.ket_luc ? gio(r.ket_luc) : tinhTrang(r)[0]),
  },
  { ten: 'Tiền đầu ca', so: true, an: true, ve: (r) => vnd(r.tien_dau_ca), csv: (r) => r.tien_dau_ca },
  { ten: 'Phải có', so: true, ve: (r) => vnd(r.tien_phai_co), csv: (r) => r.tien_phai_co },
  { ten: 'Đếm được', so: true, ve: (r) => (r.tien_dem === null ? '' : vnd(r.tien_dem)), csv: (r) => r.tien_dem },
  {
    ten: 'Lệch',
    so: true,
    sap: 'lech',
    ve: (r) => r.lech !== null && <span className={r.lech ? 'am' : 'mo'}>{chuLech(r.lech)}</span>,
    csv: (r) => r.lech,
  },
  { ten: 'Lý do', ve: (r) => (noi ? <CauCoMa cau={r.ly_do} /> : r.ly_do), csv: (r) => r.ly_do },
  { ten: 'Phiếu trên sổ quỹ', ve: (r) => <OPhieuLech r={r} />, csv: (r) => r.phieu_lech?.ma },
];

function ChiTietCa({ r }: { r: CaBan }) {
  const o: [string, ReactNode][] = [
    ['Người giữ ca', <NoiNguoi key="nguoi" ten={r.nguoi} />],
    ['Tiền đầu ca', vnd(r.tien_dau_ca)],
    ['Thu trừ chi tiền mặt trong ca', vnd(r.tien_phai_co - r.tien_dau_ca)],
    ['Tiền mặt phải có', vnd(r.tien_phai_co)],
  ];
  if (r.tien_dem !== null) o.push(['Tiền đếm được', vnd(r.tien_dem)], ['Lệch', chuLech(r.lech ?? 0)]);
  if (r.ly_do) o.push(['Lý do', <CauCoMa key="ly-do" cau={r.ly_do} />]);
  return (
    <div className="cot">
      <div className="luoi2">
        {o.map(([t, v]) => (
          <div key={t}>
            <span className="mo nho">{t}</span>
            <br />
            {v}
          </div>
        ))}
      </div>
      {!r.ket_luc && <p className="mo">Ca này chưa kết. Nhờ {r.nguoi} vào màn Bán hàng, bấm Ca làm việc, đếm tiền trong két rồi kết ca.</p>}
      {useCo()('quy.xem') && (
        <>
          <h3>Phiếu thu chi tiền mặt trong ca</h3>
          <DsQuy loc={{ ca: r.id }} rong="Trong ca không có phiếu tiền mặt nào" />
        </>
      )}
    </div>
  );
}

/** Danh sách ca theo điều kiện cho sẵn, dùng ở màn này và ở hồ sơ nhân viên. */
export const DsCa = ({
  loc,
  nguoi,
  file,
  lan,
  moHet,
}: {
  loc: Record<string, string>;
  nguoi?: boolean;
  file?: string;
  lan?: number;
  moHet?: () => void;
}) => (
  <Bang<CaBan>
    url="/api/ca/danh-sach"
    tenCot={nguoi === false ? 'ca-cua-nguoi' : 'ket-ca'}
    loc={loc}
    cot={cotCa({ nguoi })}
    file={file}
    lamMoi={lan}
    toanThoiGian={moHet}
    rong="Không có ca nào"
    chiTiet={(r) => <ChiTietCa r={r} />}
  />
);

export function KetCa() {
  // Bấm vào một đường dẫn khác cũng tới màn này thì lọc lại từ đầu theo đường dẫn đó.
  return <Trang key={useLocation().key} />;
}
function Trang() {
  const co = useCo();
  const [ts] = useSearchParams();
  const ngay = ts.get('ngay');
  const [ky, datKy] = useState<[string, string]>(() => (ngay ? [ngay, ngay] : KY.ba_muoi_ngay![1]()));
  const [tt, datTt] = useState(ts.get('trang_thai') ?? '');
  const [nguoi, datNguoi] = useState(ts.get('nguoi') ?? '');
  const [mo, datMo] = useState(false);
  const [lan, datLan] = useState(0);
  return (
    <main className="trang">
      <div className="tua">
        <h1>Kết ca</h1>
        {co('ban.tao') && (
          <button type="button" className="nut day" onClick={() => datMo(true)}>
            Ca của tôi
          </button>
        )}
      </div>
      <p className="mo">
        Cuối ca đếm tiền trong két rồi so với tiền mặt phải có trên sổ. Ca nào lệch thì ghi phần lệch vào sổ quỹ, để tiền mặt trên sổ bằng tiền thật
        trong két.
      </p>
      <div className="co-loc">
        <BoLoc>
          <ChonKy ky={ky} doi={datKy} macDinh={['hom_nay', 'hom_qua', 'bay_ngay', 'ba_muoi_ngay', 'thang_nay', 'thang_truoc', 'tat_ca']} />
          <O ten="Tình trạng">
            <select value={tt} onChange={(e) => datTt(e.target.value)}>
              <option value="">Tất cả</option>
              {TT_CA.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </O>
          {co('bao_cao.xem') && <ONguoi ten="Người giữ ca" gt={nguoi} doi={datNguoi} />}
        </BoLoc>
        <DsCa loc={{ tu: ky[0], den: ky[1], trang_thai: tt, nguoi }} file="ket-ca" lan={lan} moHet={() => datKy(['', ''])} />
      </div>
      {mo && <HopCa dong={() => (datMo(false), datLan(lan + 1))} />}
    </main>
  );
}
