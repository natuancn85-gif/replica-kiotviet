import { FileSpreadsheet, Plus } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import type { DieuKienKhach, DoiTacTrongDanhSach, MaTen, NhomDieuKien } from '../../../shared/kieu.ts';
import { gio, goi, gui, useTai, vnd } from '../api.ts';
import { khoaNgau } from '../khoa.ts';
import { Bang, BoLoc, bao, type Cot, Hop, LamMoiCtx, O, OSo, OTim, Tab, useCho, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { KhachLaNcc } from './CanTru.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { DangCoCua, NoiDungNoi, useMucNoi } from './DoiTacNoi.tsx';
import { FormDoiTac, type HoSoDoiTac, type LoaiDoiTac, TEN_DOI_TAC } from './FormDoiTac.tsx';
import { HopNo } from './HopNo.tsx';
import { chuoiDieuKien, docDieuKien, gonDieuKien, OLocThem } from './LocDoiTac.tsx';
import { NhapKhach } from './NhapKhach.tsx';
import { HopNhomDieuKien } from './NhomDieuKien.tsx';
import { HopNhomNcc } from './NhomNcc.tsx';
import { NoiQuy } from './Noi.tsx';
import { ONguoi, useTimTheoO } from './OChung.tsx';
import { GIOI_TINH, LOAI_KHACH, ngayChu, ThongTinDoiTac } from './ThongTinDoiTac.tsx';
import { useChi, useTraBang } from './TraBang.tsx';
import { DongYZalo, HopXemDiem } from './Zalo.tsx';

export { FormDoiTac, type HoSoDoiTac };

type Loai = LoaiDoiTac;
const TEN = TEN_DOI_TAC;
const QUYEN_SUA = { khach: 'khach.sua', ncc: 'ncc.sua', giao_hang: 'giao_hang.sua' } as const;

/** Một dòng danh sách đối tác. */
interface DoiTacDong extends DoiTacTrongDanhSach {
  loai: Loai;
}
interface DongNo {
  stt: number;
  loai: string;
  /** Phiếu mua bán sinh ra dòng nợ này. Dòng thu hộ, phí giao thì là hóa đơn được giao. */
  mo_phieu_id: string | null;
  /** Phiếu thu, phiếu chi sinh ra dòng nợ này. */
  phieu_id: string | null;
  da_huy: boolean | null;
  ma: string;
  so_tien: number;
  du_cuoi: number;
  ghi_chu: string;
  thoi_gian: string;
}
/** Điểm sinh ra từ phiếu thì có mã phiếu, điểm cộng trừ tay thì không. */
type DongDiem = { stt: number; diem: number; du_cuoi: number; ghi_chu: string; thoi_gian: string } & (
  | { chung_tu_id: string; ma: string }
  | { chung_tu_id: null; ma: null }
);

/** Bên giao hàng: nợ dương là mình phải trả phí, nợ âm là họ đang giữ tiền thu hộ. */
function HopQuyetToan({ d, dong, xong }: { d: DoiTacDong; dong: () => void; xong: () => void }) {
  const nhan = d.no < 0;
  const [so, dat] = useState(Math.abs(d.no));
  const tra = useTraBang('chuyen_khoan');
  const [ghi, datGhi] = useState('');
  const [khoa] = useState(() => khoaNgau());
  const l = useLenh();
  const chi = useChi<unknown>(() => (bao('Đã ghi quyết toán'), xong()));
  if (chi.hoi) return chi.hoi;
  return (
    <Hop
      ten={`Quyết toán với ${d.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !so}
          onClick={() =>
            l.chay(() =>
              chi.ghi((them) => gui(`/api/doi-tac/${d.id}/thanh-toan`, { khoa_lap: khoa, so_tien: so, ...tra.gui, ghi_chu: ghi, ...them })),
            )
          }
        >
          {nhan ? 'Nhận tiền' : 'Trả tiền'}
        </button>
      }
    >
      <p>
        {nhan ? (
          <>
            Bên giao đang giữ <b>{vnd(-d.no)} đ</b> tiền thu hộ, đã trừ phí giao.
          </>
        ) : (
          <>
            Cửa hàng còn phải trả <b>{vnd(d.no)} đ</b> phí giao.
          </>
        )}
      </p>
      <div className="luoi2">
        <O ten={nhan ? 'Số tiền nhận' : 'Số tiền trả'}>
          <OSo gt={so} toiDa={Math.abs(d.no)} doi={dat} />
        </O>
        {tra.o('Phương thức')}
      </div>
      <O ten="Ghi chú">
        <input value={ghi} onChange={(e) => datGhi(e.target.value)} />
      </O>
    </Hop>
  );
}

function HopDieuChinh({ d, dong, xong }: { d: DoiTacDong; dong: () => void; xong: () => void }) {
  const giao = d.loai === 'giao_hang';
  const [am, datAm] = useState(d.no < 0);
  const [so0, dat] = useState(Math.max(giao ? Math.abs(d.no) : d.no, 0));
  const so = giao && am ? -so0 : so0;
  const [ghi, datGhi] = useState('');
  const l = useLenh();
  return (
    <Hop
      ten={`Điều chỉnh nợ ${d.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !ghi.trim() || so === d.no}
          onClick={() =>
            l.chay(
              async () => (await gui(`/api/doi-tac/${d.id}/dieu-chinh`, { no_cu: d.no, no_moi: so, ghi_chu: ghi }), bao('Đã điều chỉnh nợ'), xong()),
            )
          }
        >
          Lưu
        </button>
      }
    >
      <div className="cap">
        <span>Nợ trên sổ</span>
        <b>{vnd(d.no)}</b>
      </div>
      {giao && (
        <O ten="Ai đang nợ ai">
          <select value={am ? '1' : ''} onChange={(e) => datAm(!!e.target.value)}>
            <option value="">Cửa hàng nợ bên giao</option>
            <option value="1">Bên giao đang giữ tiền của cửa hàng</option>
          </select>
        </O>
      )}
      <O ten="Nợ đúng phải là">
        <OSo gt={so0} toiDa={1e12} doi={dat} />
      </O>
      <O ten="Lý do" bat>
        <input value={ghi} onChange={(e) => datGhi(e.target.value)} />
      </O>
    </Hop>
  );
}

function HopDiem({ d, dong, xong }: { d: DoiTacDong; dong: () => void; xong: () => void }) {
  const duocCong = useCo()('no.dieu_chinh');
  const [viec, datViec] = useState<'tru' | 'cong'>('tru');
  const [so, dat] = useState(0);
  const [ghi, datGhi] = useState('');
  const l = useLenh();
  return (
    <Hop
      ten={`Điểm của ${d.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !so || !ghi.trim()}
          onClick={() =>
            l.chay(
              async () => (
                await gui(`/api/doi-tac/${d.id}/diem`, { diem: viec === 'tru' ? -so : so, diem_cu: d.diem, ghi_chu: ghi }), bao('Đã ghi điểm'), xong()
              ),
            )
          }
        >
          Lưu
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Việc cần làm">
          <select value={viec} onChange={(e) => datViec(e.target.value as 'tru')}>
            <option value="tru">Trừ điểm, khách đổi quà</option>
            {duocCong && <option value="cong">Cộng điểm</option>}
          </select>
        </O>
        <O ten="Số điểm">
          <OSo gt={so} toiDa={viec === 'tru' ? Math.max(d.diem, 0) : 1e9} doi={dat} />
        </O>
      </div>
      <O ten="Lý do" bat>
        <input value={ghi} onChange={(e) => datGhi(e.target.value)} placeholder="Ví dụ: đổi 1 đôi găng tay" />
      </O>
    </Hop>
  );
}

const LOAI_NO: Record<string, string> = {
  ban_hang: 'Bán hàng',
  tra_hang: 'Trả hàng',
  nhap_hang: 'Nhập hàng',
  tra_nhap: 'Trả hàng nhập',
  mua_dich_vu: 'Mua dịch vụ',
  thu_no: 'Thu nợ',
  tra_no: 'Trả nợ',
  dieu_chinh: 'Điều chỉnh',
  chiet_khau: 'Chiết khấu',
  thu_ho: 'Thu hộ',
  phi_giao: 'Phí giao hàng',
  can_tru: 'Cấn trừ nợ',
  huy: 'Hủy',
};

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
function ChiTiet({ r, lai }: { r: DoiTacDong; lai: () => void }) {
  const co = useCo();
  const khach = r.loai === 'khach';
  const giao = r.loai === 'giao_hang';
  const duocNo = co(khach ? 'khach.no' : giao ? 'quy.lap' : 'ncc.sua');
  const duocSua = co(QUYEN_SUA[r.loai]);
  const toi = useToi();
  const muc = toi.thiet_lap.diem_muc;
  const noi = useMucNoi(r.loai);
  const [tab, datTab] = useState('tt');
  const [hop, datHop] = useState<null | 'sua' | 'no' | 'dc' | 'xoa' | 'diem' | 'xoa-dl' | 'xem-diem'>(null);
  const [lan, datLan] = useState(0);
  const [soat, datSoat] = useState(0);
  const lamMoi = () => (datSoat((n) => n + 1), lai());
  const xong = () => (datHop(null), datLan((n) => n + 1), lamMoi());
  const phieuNo = (d: DongNo) => {
    if (d.mo_phieu_id) return <NoiPhieu id={d.mo_phieu_id} ma={d.ma} />;
    if (!d.phieu_id) return d.ma;
    return (
      <>
        <NoiQuy id={d.phieu_id} ma={d.ma} />
        {d.da_huy && ', đã hủy'}
      </>
    );
  };
  const cotNo: Cot<DongNo>[] = [
    { ten: 'Phiếu', ve: phieuNo, csv: (d) => d.ma },
    { ten: 'Thời gian', ve: (d) => gio(d.thoi_gian) },
    { ten: 'Loại', ve: (d) => LOAI_NO[d.loai] },
    { ten: 'Phát sinh', so: true, ve: (d) => <span className={d.so_tien < 0 ? 'duong' : ''}>{vnd(d.so_tien)}</span>, csv: (d) => d.so_tien },
    { ten: 'Dư nợ', so: true, ve: (d) => vnd(d.du_cuoi), csv: (d) => d.du_cuoi },
    { ten: 'Ghi chú', ve: (d) => d.ghi_chu },
  ];
  const dsTab: [string, string][] = [
    ['tt', 'Thông tin'],
    ...noi.truoc,
    ...((duocNo || duocSua ? [['no', khach ? 'Nợ cần thu' : giao ? 'Sổ quyết toán' : 'Nợ cần trả']] : []) as [string, string][]),
    ...noi.sau,
    ...((khach && (muc > 0 || r.diem !== 0) ? [['diem', 'Tích điểm']] : []) as [string, string][]),
  ];
  return (
    <LamMoiCtx.Provider value={lamMoi}>
      <DangCoCua r={r} muc={dsTab} sang={datTab} lan={soat} />
      <Tab ds={dsTab} dang={tab} doi={datTab} />
      {tab === 'tt' && (
        <div className="cot">
          <ThongTinDoiTac r={r} />
          {khach && r.sdt && <DongYZalo key={r.sdt} id={r.id} />}
          {!giao && <KhachLaNcc r={r} lai={xong} />}
        </div>
      )}
      <NoiDungNoi key={`${tab}${lan}`} tab={tab} r={r} />
      {tab === 'no' && (
        <Bang<DongNo> key={lan} khoa="stt" url={`/api/doi-tac/${r.id}/so-no`} loc={{}} cot={cotNo} file={`cong-no-${r.ma}`} tenCot="cong-no" />
      )}
      {tab === 'diem' && (
        <>
          <p>
            Đang có <b>{vnd(r.diem)}</b> điểm. {muc > 0 && `Mỗi ${vnd(muc)} đ mua hàng được 1 điểm.`}{' '}
            {duocNo && (
              <button type="button" className="nut" onClick={() => datHop('diem')}>
                Đổi, cộng, trừ điểm
              </button>
            )}{' '}
            {duocSua && (
              <button type="button" className="nut" onClick={() => datHop('xem-diem')}>
                Mã QR cho khách tự xem điểm
              </button>
            )}
          </p>
          <Bang<DongDiem>
            key={lan}
            khoa="stt"
            url={`/api/doi-tac/${r.id}/so-diem`}
            tenCot="so-diem"
            loc={{}}
            rong="Chưa có điểm nào"
            cot={[
              { ten: 'Thời gian', ve: (d) => gio(d.thoi_gian) },
              { ten: 'Nội dung', ve: (d) => d.ghi_chu },
              { ten: 'Phiếu', ve: (d) => (d.chung_tu_id ? <NoiPhieu id={d.chung_tu_id} ma={d.ma} /> : '') },
              {
                ten: 'Điểm',
                so: true,
                ve: (d) => (
                  <b className={d.diem < 0 ? 'am' : 'duong'}>
                    {d.diem > 0 && '+'}
                    {vnd(d.diem)}
                  </b>
                ),
              },
              { ten: 'Còn lại', so: true, ve: (d) => vnd(d.du_cuoi) },
            ]}
          />
        </>
      )}
      <div className="hang-nut" style={{ marginTop: 12 }}>
        {duocNo && (!giao || r.no !== 0) && (
          <button type="button" className="nut chinh" onClick={() => datHop('no')}>
            {khach ? 'Thu nợ' : giao ? 'Quyết toán' : 'Trả nợ'}
          </button>
        )}
        {co('no.dieu_chinh') && (
          <button type="button" className="nut" onClick={() => datHop('dc')}>
            Điều chỉnh nợ
          </button>
        )}
        {duocSua && (
          <button type="button" className="nut" onClick={() => datHop('sua')}>
            Sửa
          </button>
        )}
        {duocSua && (
          <button type="button" className="nut nguy" onClick={() => datHop('xoa')}>
            Xóa
          </button>
        )}
        {khach && toi.vai_tro === 'chu' && (
          <button type="button" className="nut nguy" onClick={() => datHop('xoa-dl')}>
            Xóa dữ liệu cá nhân
          </button>
        )}
      </div>
      {hop === 'xoa-dl' && (
        <XacNhan
          cau={`Khách ${r.ten} yêu cầu xóa dữ liệu cá nhân? Tên, số điện thoại, địa chỉ mất hẳn và không lấy lại được. Hóa đơn cũ vẫn giữ nhưng không còn tên khách.`}
          nut="Xóa dữ liệu cá nhân"
          dong={() => datHop(null)}
          lam={async () => (await gui(`/api/doi-tac/${r.id}/xoa-du-lieu`), bao('Đã xóa dữ liệu cá nhân'), lai())}
        />
      )}
      {hop === 'sua' && <FormDoiTac loai={r.loai} cu={r} dong={() => datHop(null)} xong={xong} />}
      {hop === 'no' && giao && <HopQuyetToan d={r} dong={() => datHop(null)} xong={xong} />}
      {hop === 'no' && !giao && <HopNo d={r} dong={() => datHop(null)} xong={xong} />}
      {hop === 'diem' && <HopDiem d={r} dong={() => datHop(null)} xong={xong} />}
      {hop === 'xem-diem' && <HopXemDiem id={r.id} ten={r.ten} dong={() => datHop(null)} />}
      {hop === 'dc' && <HopDieuChinh d={r} dong={() => datHop(null)} xong={xong} />}
      {hop === 'xoa' && (
        <XacNhan
          cau={`Xóa ${TEN[r.loai]} ${r.ten}?`}
          nut="Xóa"
          dong={() => datHop(null)}
          lam={async () => (await goi('DELETE', `/api/doi-tac/${r.id}`), bao('Đã xóa'), lai())}
        />
      )}
    </LamMoiCtx.Provider>
  );
}

const LOAI_DUONG: Record<string, Loai> = { khach: 'khach', 'nha-cung-cap': 'ncc', 'giao-hang': 'giao_hang' };
export default function DoiTac() {
  const ten = useParams().loai!;
  const { key } = useLocation();
  if (!Object.hasOwn(LOAI_DUONG, ten))
    return (
      <main className="trang">
        <p className="loi">Không có trang này.</p>
      </main>
    );
  const loai = LOAI_DUONG[ten]!;
  // Bấm tên một người ở nơi khác thì mở lại từ đầu, kể cả khi đang đứng sẵn ở trang này.
  return <DanhSach key={`${loai}${key}`} loai={loai} />;
}
/** Cột ít dùng, bật ở nút Chọn cột. `du`: người này được xem đủ hồ sơ. */
function cotThem(khach: boolean, du: boolean): Cot<DoiTacDong>[] {
  const chu = (ten: string, ve: (r: DoiTacDong) => string, sap?: string): Cot<DoiTacDong> => ({ ten, ve, sap, an: true });
  const riengKhach: Cot<DoiTacDong>[] = [
    { ten: 'Điểm', so: true, sap: 'diem', an: true, ve: (r) => vnd(r.diem), csv: (r) => r.diem, tong: (t) => vnd(t.diem) },
    chu('Loại khách', (r) => LOAI_KHACH[r.loai_khach] ?? ''),
    chu('Người phụ trách', (r) => r.phu_trach ?? ''),
    ...(du
      ? [
          chu('Giới tính', (r) => GIOI_TINH[r.gioi_tinh] ?? ''),
          chu('Ngày sinh', (r) => ngayChu(r.ngay_sinh), 'ngay_sinh'),
          chu('Facebook', (r) => r.facebook),
        ]
      : []),
  ];
  return [
    {
      ten: khach ? 'Tổng bán' : 'Tổng mua',
      so: true,
      sap: 'tong_ban',
      an: true,
      ve: (r) => vnd(r.tong_ban),
      csv: (r) => r.tong_ban,
      tong: (t) => vnd(t.tong_ban),
    },
    { ten: 'Số ngày nợ', so: true, sap: 'so_ngay_no', an: true, ve: (r) => r.so_ngay_no ?? '', csv: (r) => r.so_ngay_no },
    chu('Ngày giao dịch cuối', (r) => gio(r.gd_cuoi), 'gd_cuoi'),
    ...(khach ? riengKhach : []),
    chu('Điện thoại 2', (r) => r.sdt2),
    chu('Địa chỉ', (r) => r.dia_chi),
    ...(du || !khach
      ? [
          chu('Tỉnh, thành phố', (r) => r.khu_vuc, du ? 'khu_vuc' : undefined),
          chu('Phường, xã', (r) => r.phuong_xa),
          chu('Email', (r) => r.email),
          chu('Tên công ty', (r) => r.ten_cong_ty),
          chu('Mã số thuế', (r) => r.ma_so_thue),
        ]
      : []),
    ...(du ? [chu('Số căn cước', (r) => r.cccd)] : []),
    chu('Ghi chú', (r) => r.ghi_chu),
    chu('Người tạo', (r) => r.nguoi_tao ?? ''),
    chu('Ngày tạo', (r) => gio(r.tao_luc), 'tao_luc'),
    chu('Trạng thái', (r) => (r.hoat_dong ? 'Đang giao dịch' : 'Đã ngừng')),
  ];
}

function cotDanhSach(loai: Loai, du: boolean, dk: DieuKienKhach): Cot<DoiTacDong>[] {
  const khach = loai === 'khach';
  const giao = loai === 'giao_hang';
  const cot: Cot<DoiTacDong>[] = [
    { ten: 'Mã', sap: 'ma', ve: (r) => r.ma },
    { ten: khach ? 'Tên khách hàng' : giao ? 'Tên bên giao hàng' : 'Tên nhà cung cấp', sap: 'ten', ve: (r) => r.ten },
    { ten: 'Điện thoại', ve: (r) => r.sdt },
    { ten: 'Nhóm', ve: (r) => [r.nhom, ...r.nhom_phu].filter(Boolean).join(', ') },
    {
      ten: khach ? 'Nợ cần thu' : giao ? 'Cần trả phí (âm là đang giữ tiền thu hộ)' : 'Nợ cần trả',
      so: true,
      sap: 'no',
      ve: (r) => <span className={r.no > 0 ? 'am' : ''}>{vnd(r.no)}</span>,
      csv: (r) => r.no,
      tong: (t) => vnd(t.no),
    },
  ];
  if (giao) return cot;
  cot.push({
    ten: khach ? 'Tổng bán trừ trả' : 'Tổng mua trừ trả',
    so: true,
    sap: 'tong_mua',
    ve: (r) => vnd(r.tong_mua),
    csv: (r) => r.tong_mua,
    tong: (t) => vnd(t.tong_mua),
  });
  if (dk.mua_tu_ngay || dk.mua_den_ngay)
    cot.push({ ten: khach ? 'Tổng bán trong khoảng ngày' : 'Tổng mua trong khoảng ngày', so: true, ve: (r) => vnd(r.ban_ky), csv: (r) => r.ban_ky });
  return [...cot, ...cotThem(khach, du)];
}

const MUC_NO: Record<string, number> = { co: 1, lon: 1_000_000, 10: 10_000_000 };
/** Hai cách lọc nợ là một: chọn mức có sẵn hoặc tự nhập ở Lọc thêm. */
function OCongNo({ dk, doi }: { dk: DieuKienKhach; doi: (o: DieuKienKhach) => void }) {
  const san = dk.no_den === undefined ? Object.keys(MUC_NO).find((k) => MUC_NO[k] === dk.no_tu) : undefined;
  const tuNhap = !san && (dk.no_tu !== undefined || dk.no_den !== undefined);
  return (
    <O ten="Công nợ">
      <select value={san ?? (tuNhap ? 'tu' : '')} onChange={(e) => doi({ no_tu: MUC_NO[e.target.value], no_den: undefined })}>
        <option value="">Tất cả</option>
        <option value="co">Đang còn nợ</option>
        <option value="lon">Nợ từ 1.000.000 đ</option>
        <option value="10">Nợ từ 10.000.000 đ</option>
        {tuNhap && <option value="tu">Tự nhập ở Lọc thêm</option>}
      </select>
    </O>
  );
}

const DUONG_NHOM = { khach: '/api/nhom-khach', ncc: '/api/nhom-ncc', giao_hang: null };
interface LocDoiTac {
  loai: Loai;
  dk: DieuKienKhach;
  dat: (dk: DieuKienKhach) => void;
  du: boolean;
  tt: ReactNode;
  tim: ReactNode;
}
function BoLocDoiTac({ loai, dk, dat, du, tt, tim }: LocDoiTac) {
  const khach = loai === 'khach';
  const duocLuu = useCo()('khuyen_mai.sua') && khach;
  const { data: nhom } = useTai<MaTen[]>(DUONG_NHOM[loai]);
  const { data: nhomDk, lai } = useTai<NhomDieuKien[]>(khach ? '/api/nhom-dieu-kien' : null);
  const [luu, datLuu] = useState(false);
  const doi = (o: DieuKienKhach) => dat(gonDieuKien({ ...dk, ...o }));
  const chuoi = chuoiDieuKien(dk);
  const dang = chuoi ? nhomDk?.find((n) => chuoiDieuKien(n.dieu_kien) === chuoi) : undefined;
  const { nhom: _nhom, no_tu: _tu, no_den: _den, ...conLai } = dk;
  const [moSan] = useState(() => !!chuoiDieuKien(conLai));
  return (
    <>
      <BoLoc>
        {tim}
        {!!nhom?.length && (
          <O ten={khach ? 'Nhóm khách' : 'Nhóm nhà cung cấp'}>
            <select value={dk.nhom ?? ''} onChange={(e) => doi({ nhom: e.target.value })}>
              <option value="">Tất cả</option>
              {nhom.map((n) => (
                <option key={n.id}>{n.ten}</option>
              ))}
            </select>
          </O>
        )}
        {khach && !!nhomDk?.length && (
          <O ten="Nhóm theo điều kiện">
            <select value={dang?.id ?? ''} onChange={(e) => dat(nhomDk.find((n) => n.id === e.target.value)?.dieu_kien ?? {})}>
              <option value="">{chuoi ? 'Đang tự chọn' : 'Tất cả'}</option>
              {nhomDk.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.ten}
                </option>
              ))}
            </select>
          </O>
        )}
        {loai !== 'giao_hang' && <OCongNo dk={dk} doi={doi} />}
        {tt}
        {loai !== 'giao_hang' && (
          <details className="o-nhom" open={moSan || undefined}>
            <summary>Lọc thêm</summary>
            <div className="cot">
              <OLocThem khach={khach} dk={dk} doi={doi} xemDu={du} />
            </div>
          </details>
        )}
        {chuoi && (
          <div className="hang-nut">
            <button type="button" className="nut" onClick={() => dat({})}>
              Bỏ lọc
            </button>
            {duocLuu && !dang && (
              <button type="button" className="nut" onClick={() => datLuu(true)}>
                Lưu thành nhóm
              </button>
            )}
          </div>
        )}
      </BoLoc>
      {luu && <HopNhomDieuKien san={{ ten: '', dieu_kien: dk, ghi_chu: '' }} dong={() => datLuu(false)} xong={() => (datLuu(false), lai())} />}
    </>
  );
}

/** Ô tìm riêng. Email, địa chỉ, mã số thuế chỉ dò được khi được xem đủ hồ sơ. */
const timO = (loai: Loai, du: boolean): [string, string][] => [
  ['tim_ghi_chu', 'Ghi chú'],
  ...(loai === 'giao_hang' ? [] : ([['tim_phieu', loai === 'khach' ? 'Mã hóa đơn, mã đơn đặt' : 'Mã phiếu nhập']] as [string, string][])),
  ...(du
    ? ([
        ['tim_dia_chi', 'Địa chỉ, khu vực'],
        ['tim_email', 'Email'],
        ['tim_mst', 'Mã số thuế'],
      ] as [string, string][])
    : []),
];

/** Giao các khách đang chọn cho một nhân viên phụ trách. */
function DoiPhuTrach({ ds, xong }: { ds: DoiTacDong[]; xong: () => void }) {
  const [mo, datMo] = useState(false);
  const [ai, datAi] = useState('');
  const l = useLenh(true);
  return (
    <>
      <button type="button" className="nut" onClick={() => datMo(true)}>
        Đổi người phụ trách
      </button>
      {mo && (
        <Hop
          ten={`Đổi người phụ trách ${vnd(ds.length)} khách`}
          dong={() => datMo(false)}
          duoi={
            <>
              <button type="button" className="nut" onClick={() => datMo(false)}>
                Quay lại
              </button>
              <button
                type="button"
                className="nut chinh"
                disabled={l.dang}
                onClick={() =>
                  l.chay(async () => {
                    const r = await gui<{ so_khach: number }>('/api/doi-tac/phu-trach', { khach: ds.map((d) => d.id), phu_trach_id: ai || null });
                    bao(`Đã đổi người phụ trách của ${vnd(r.so_khach)} khách`);
                    xong();
                  })
                }
              >
                Lưu
              </button>
            </>
          }
        >
          <ONguoi ten="Người phụ trách" gt={ai} doi={datAi} trong="Bỏ người phụ trách" />
          {l.loi && (
            <p className="loi" role="alert">
              {l.loi}
            </p>
          )}
        </Hop>
      )}
    </>
  );
}

function DanhSach({ loai }: { loai: Loai }) {
  const co = useCo();
  const [ts] = useSearchParams();
  const qSan = ts.get('q') ?? '';
  const [q, datQ] = useState(qSan);
  const qCho = useCho(q);
  const [dk, datDk] = useState(() => (loai === 'giao_hang' ? {} : docDieuKien(ts)));
  // Mở từ tên người hay từ một con số ở nơi khác thì người đã ngừng giao dịch cũng phải thấy.
  const [tt, datTt] = useState(() => (qSan || Object.keys(dk).length ? 'tat_ca' : 'dang_dung'));
  const [hop, datHop] = useState<null | 'them' | 'nhap' | 'nhom'>(null);
  const [lan, datLan] = useState(0);
  const khach = loai === 'khach';
  const giao = loai === 'giao_hang';
  const du = co(QUYEN_SUA[loai], 'du_lieu.xuat');
  const duocSua = co(QUYEN_SUA[loai]);
  const dkCho = useCho(dk);
  const tim = useTimTheoO(timO(loai, du));
  const xong = () => (datHop(null), datLan((n) => n + 1));
  return (
    <main className="trang">
      <div className="tua">
        <h1>{khach ? 'Khách hàng' : giao ? 'Bên giao hàng' : 'Nhà cung cấp'}</h1>
        <OTim gt={q} doi={datQ} goiY="Tìm theo tên, mã, số điện thoại" />
        {duocSua && (
          <span className="hang-nut day">
            {!giao && (
              <button type="button" className="nut" onClick={() => datHop('nhap')}>
                <FileSpreadsheet size={16} />
                Nhập từ Excel
              </button>
            )}
            {loai === 'ncc' && (
              <button type="button" className="nut" onClick={() => datHop('nhom')}>
                Nhóm nhà cung cấp
              </button>
            )}
            <button type="button" className="nut chinh" onClick={() => datHop('them')}>
              <Plus size={16} />
              Thêm {TEN[loai]}
            </button>
          </span>
        )}
      </div>
      <div className="co-loc">
        <BoLocDoiTac
          key={lan}
          loai={loai}
          dk={dk}
          dat={datDk}
          du={du}
          tim={tim.o}
          tt={
            <O ten="Trạng thái">
              <select value={tt} onChange={(e) => datTt(e.target.value)}>
                <option value="dang_dung">Đang giao dịch</option>
                <option value="ngung">Đã ngừng</option>
                <option value="tat_ca">Tất cả</option>
              </select>
            </O>
          }
        />
        <Bang<DoiTacDong>
          url="/api/doi-tac"
          loc={{ loai, q: qCho, ...dkCho, ...tim.loc, trang_thai: tt }}
          cot={cotDanhSach(loai, du, dk)}
          lamMoi={lan}
          moSan={qSan && qCho === qSan ? qSan : undefined}
          file={khach ? 'khach-hang' : giao ? 'ben-giao-hang' : 'nha-cung-cap'}
          rong={`Chưa có ${TEN[loai]} nào ở đây. Bấm nút Thêm ở góc trên. Đang tìm hay lọc thì bỏ bớt điều kiện`}
          chonDong={
            khach && duocSua ? { nhan: (r) => r.ma, lam: (ds, bo) => <DoiPhuTrach ds={ds} xong={() => (bo(), datLan((n) => n + 1))} /> } : undefined
          }
          chiTiet={(r, lai) => <ChiTiet r={r} lai={lai} />}
        />
      </div>
      {hop === 'them' && <FormDoiTac loai={loai} dong={() => datHop(null)} xong={xong} />}
      {hop === 'nhap' && !giao && <NhapKhach loai={loai} dong={() => datHop(null)} xong={xong} />}
      {hop === 'nhom' && <HopNhomNcc dong={xong} />}
    </main>
  );
}
