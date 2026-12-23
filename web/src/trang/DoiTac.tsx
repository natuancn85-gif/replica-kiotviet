import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { DoiTac as DoiTacChung, DongTong, MaTen, PhieuQuy, PhieuTrongDanhSach } from '../../../shared/kieu.ts';
import { bo, gio, goi, gui, LOAI_QUY, PHUONG_THUC, soLe, sua, thamSo, useTai, vnd } from '../api.ts';
import { khoaNgau } from '../khoa.ts';
import {
  Bang,
  BoLoc,
  bao,
  baoLoi,
  type Cot,
  Cuon,
  Hop,
  ChonKy as Ky,
  O,
  OSo,
  OTim,
  Tab,
  Tich,
  useCho,
  useCo,
  useLenh,
  useToi,
  XacNhan,
} from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { useChi, useTraBang } from './TraBang.tsx';
import { DongYZalo, HopXemDiem } from './Zalo.tsx';

type Loai = 'khach' | 'ncc' | 'giao_hang';
const TEN = { khach: 'khách hàng', ncc: 'nhà cung cấp', giao_hang: 'bên giao hàng' };
const QUYEN_SUA = { khach: 'khach.sua', ncc: 'ncc.sua', giao_hang: 'giao_hang.sua' } as const;

/** Một dòng danh sách đối tác. */
interface DoiTacDong extends DoiTacChung {
  loai: Loai;
}
/** Hồ sơ vừa thêm hoặc vừa sửa: chưa kèm mức giảm, bảng giá của nhóm và tổng mua. */
export type HoSoDoiTac = Omit<DoiTacDong, 'nhom_giam' | 'nhom_bang_gia' | 'tong_mua'>;
type FormDt = Pick<DoiTacDong, 'loai' | 'ma' | 'ten' | 'sdt' | 'dia_chi' | 'email' | 'ma_so_thue' | 'nhom' | 'ghi_chu' | 'hoat_dong' | 'no_toi_da'>;
interface DongNo {
  stt: number;
  loai: string;
  chung_tu_id: string | null;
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
interface NhomKhachDong {
  id: string;
  ten: string;
  giam: string;
  bang_gia_id: string | null;
  bang_gia: string | null;
  mua_tu: number;
  ghi_chu: string;
  so_khach: number;
}
interface FormNhom {
  id?: string;
  ten: string;
  giam: number;
  bang_gia_id: string | null;
  mua_tu: number;
  ghi_chu: string;
}

export function FormDoiTac({
  loai,
  cu,
  tenSan = '',
  dong,
  xong,
}: {
  loai: Loai;
  cu?: HoSoDoiTac;
  tenSan?: string;
  dong: () => void;
  xong: (d: HoSoDoiTac) => void;
}) {
  // Ở quầy, chữ đang tìm được chuyển thẳng vào đây: toàn số thì là số điện thoại.
  const laSo = /^[\d .+-]*\d[\d .+-]*$/.test(tenSan);
  const [b, dat] = useState<FormDt>({
    loai,
    ma: cu?.ma ?? '',
    ten: cu?.ten ?? (laSo ? '' : tenSan),
    sdt: cu?.sdt ?? (laSo ? tenSan : ''),
    dia_chi: cu?.dia_chi ?? '',
    email: cu?.email ?? '',
    ma_so_thue: cu?.ma_so_thue ?? '',
    nhom: cu?.nhom ?? '',
    ghi_chu: cu?.ghi_chu ?? '',
    hoat_dong: cu?.hoat_dong ?? true,
    no_toi_da: cu?.no_toi_da ?? 0,
  });
  const { data: nhom } = useTai<NhomKhachDong[]>(loai === 'khach' ? '/api/nhom-khach' : null);
  const co = useCo();
  const duocGiam = co('ban.giam_gia');
  const coGiam = (n: NhomKhachDong) => Number(n.giam) > 0 || !!n.bang_gia_id;
  const khoaNo = !!cu && !co('no.dieu_chinh');
  const [zalo, datZalo] = useState(false);
  const [moThem] = useState(!!(b.email || b.ma_so_thue || b.ghi_chu || b.no_toi_da));
  const form = useId();
  const l = useLenh();
  const o = (k: Exclude<keyof FormDt, 'loai' | 'hoat_dong' | 'no_toi_da'>, ten: string, them: object = {}) => (
    <O ten={ten} bat={k === 'ten'}>
      <input value={b[k]} onChange={(e) => dat({ ...b, [k]: e.target.value })} {...them} />
    </O>
  );
  const luu = () =>
    l.chay(async () => {
      if (!cu) {
        const r = await gui<HoSoDoiTac>('/api/doi-tac', b);
        bao(`Đã thêm ${b.ten}`);
        // Khách đã thêm xong; ghi đồng ý mà hỏng thì chỉ báo, không để người dùng bấm Lưu lần nữa thành hai khách.
        if (zalo && b.sdt.trim()) await sua(`/api/zalo/khach/${r.id}/dong-y`, { dong_y: true }).catch(baoLoi);
        return xong(r);
      }
      const { hoi_lai_zalo } = await sua<{ hoi_lai_zalo: boolean }>(`/api/doi-tac/${cu.id}`, b);
      bao(hoi_lai_zalo ? 'Đã lưu. Số điện thoại đã đổi, hãy hỏi lại khách có nhận tin Zalo không' : 'Đã lưu');
      xong({ ...cu, ...b });
    });
  return (
    <Hop
      ten={`${cu ? 'Sửa' : 'Thêm'} ${TEN[loai]}`}
      dong={dong}
      duoi={
        <button type="submit" form={form} className="nut chinh" disabled={l.dang || !b.ten.trim()}>
          Lưu
        </button>
      }
    >
      <form id={form} className="cot" onSubmit={(e) => (e.preventDefault(), void luu())}>
        <div className="luoi2">
          {o('ten', 'Tên')}
          {o('sdt', 'Số điện thoại', { inputMode: 'tel' })}
          {o('dia_chi', 'Địa chỉ')}
          {o('nhom', 'Nhóm', { list: 'ds-nhom' })}
        </div>
        {loai === 'khach' && !cu && (
          <Tich
            ten={`Khách đồng ý nhận tin Zalo${b.sdt.trim() ? '' : ', cần có số điện thoại'}`}
            co={zalo && !!b.sdt.trim()}
            khoa={!b.sdt.trim()}
            doi={datZalo}
          />
        )}
        <details className="o-nhom" open={moThem}>
          <summary>Thêm chi tiết</summary>
          <div className="luoi2">
            {o('email', 'Email')}
            {o('ma_so_thue', 'Mã số thuế')}
            {o('ma', 'Mã', { placeholder: 'Để trống thì tự sinh' })}
            {o('ghi_chu', 'Ghi chú')}
            {loai === 'khach' && (
              <O ten="Nợ tối đa, để 0 nếu không giới hạn">
                <OSo
                  gt={b.no_toi_da}
                  toiDa={1e12}
                  disabled={khoaNo}
                  title={khoaNo ? 'Chỉ người được điều chỉnh công nợ mới đổi được hạn mức' : undefined}
                  doi={(no_toi_da) => dat((x) => ({ ...x, no_toi_da }))}
                />
              </O>
            )}
          </div>
        </details>
        <datalist id="ds-nhom">
          {nhom
            ?.filter((n) => duocGiam || !coGiam(n))
            .map((n) => (
              <option key={n.id} value={n.ten} />
            ))}
        </datalist>
      </form>
      {loai === 'khach' && !duocGiam && nhom?.some(coGiam) && (
        <p className="mo">Nhóm được giảm giá không có trong gợi ý. Muốn xếp khách vào nhóm đó hãy nhờ người có quyền giảm giá.</p>
      )}
      {cu && <Tich ten="Đang giao dịch" co={b.hoat_dong} doi={(v) => dat({ ...b, hoat_dong: v })} />}
    </Hop>
  );
}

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

function HopNo({ d, dong, xong }: { d: DoiTacDong; dong: () => void; xong: () => void }) {
  const khach = d.loai === 'khach';
  const duocGiam = useCo()('no.dieu_chinh');
  const [ck, datCk] = useState(0);
  // Chưa ai sửa ô số tiền thì nó luôn là phần nợ còn lại sau chiết khấu.
  const [soTay, dat] = useState<number | null>(null);
  const so = soTay ?? Math.max(d.no - ck, 0);
  const tra = useTraBang('tien_mat');
  const [ghi, datGhi] = useState('');
  const [khoa] = useState(() => khoaNgau());
  const con = d.no - so - ck;
  const [choDu, datChoDu] = useState(false);
  const l = useLenh();
  const chi = useChi<unknown>(() => (bao('Đã ghi thanh toán'), xong()));
  if (chi.hoi) return chi.hoi;
  return (
    <Hop
      ten={`${khach ? 'Thu nợ' : 'Trả nợ'} ${d.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || (!so && !ck) || (con < 0 && !choDu)}
          onClick={() =>
            l.chay(() =>
              chi.ghi((them) =>
                gui(`/api/doi-tac/${d.id}/thanh-toan`, {
                  khoa_lap: khoa,
                  so_tien: so,
                  chiet_khau: ck,
                  ...tra.gui,
                  ghi_chu: ghi,
                  cho_tra_truoc: choDu,
                  ...them,
                }),
              ),
            )
          }
        >
          {khach ? 'Thu tiền' : 'Trả tiền'}
        </button>
      }
    >
      <div className="luoi2">
        <O ten={khach ? 'Số tiền thu' : 'Số tiền trả'}>
          <OSo gt={so} toiDa={1e12} doi={dat} />
        </O>
        {duocGiam && (
          <O ten="Chiết khấu, giảm nợ không qua quỹ">
            <OSo gt={ck} toiDa={Math.max(d.no, 0)} doi={datCk} />
          </O>
        )}
        {tra.o('Phương thức')}
        <O ten="Ghi chú">
          <input value={ghi} onChange={(e) => datGhi(e.target.value)} />
        </O>
      </div>
      <div className="cap">
        <span>Nợ hiện tại</span>
        <b>{vnd(d.no)}</b>
        <span>{con < 0 ? 'Trả trước' : 'Còn lại'}</span>
        <b className={con < 0 ? 'am' : ''}>{vnd(Math.abs(con))}</b>
      </div>
      {con < 0 && <Tich ten="Số tiền lớn hơn nợ. Ghi phần dư là trả trước" co={choDu} doi={datChoDu} />}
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
  thu_no: 'Thu nợ',
  tra_no: 'Trả nợ',
  dieu_chinh: 'Điều chỉnh',
  chiet_khau: 'Chiết khấu',
  thu_ho: 'Thu hộ',
  phi_giao: 'Phí giao hàng',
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
  const [tab, datTab] = useState('tt');
  const [hop, datHop] = useState<null | 'sua' | 'no' | 'dc' | 'xoa' | 'diem' | 'xoa-dl' | 'xem-diem'>(null);
  const [lan, datLan] = useState(0);
  const xong = () => (datHop(null), datLan((n) => n + 1), lai());
  const cotNo: Cot<DongNo>[] = [
    { ten: 'Phiếu', ve: (d) => (d.chung_tu_id ? <NoiPhieu id={d.chung_tu_id} ma={d.ma} /> : d.ma), csv: (d) => d.ma },
    { ten: 'Thời gian', ve: (d) => gio(d.thoi_gian) },
    { ten: 'Loại', ve: (d) => LOAI_NO[d.loai] },
    { ten: 'Phát sinh', so: true, ve: (d) => <span className={d.so_tien < 0 ? 'duong' : ''}>{vnd(d.so_tien)}</span>, csv: (d) => d.so_tien },
    { ten: 'Dư nợ', so: true, ve: (d) => vnd(d.du_cuoi), csv: (d) => d.du_cuoi },
    { ten: 'Ghi chú', ve: (d) => d.ghi_chu },
  ];
  return (
    <>
      <Tab
        ds={[
          ['tt', 'Thông tin'],
          ...((khach
            ? [
                ['HD', 'Hóa đơn'],
                ['TH', 'Trả hàng'],
              ]
            : !giao && co('nhap.tao')
              ? [
                  ['PN', 'Nhập hàng'],
                  ['TN', 'Trả hàng nhập'],
                ]
              : []) as [string, string][]),
          ['no', khach ? 'Nợ cần thu' : giao ? 'Sổ quyết toán' : 'Nợ cần trả'],
          ...((khach && (muc > 0 || r.diem !== 0) ? [['diem', 'Tích điểm']] : []) as [string, string][]),
        ]}
        dang={tab}
        doi={datTab}
      />
      {tab === 'tt' && (
        <div className="luoi2">
          {[
            ['Mã', r.ma],
            ['Số điện thoại', r.sdt],
            ['Địa chỉ', r.dia_chi],
            ['Nhóm', r.nhom],
            ['Email', r.email],
            ['Mã số thuế', r.ma_so_thue],
            ...(khach
              ? [
                  ['Nợ tối đa', r.no_toi_da ? `${vnd(r.no_toi_da)} đ` : 'Không giới hạn'],
                  ...(Number(r.nhom_giam) ? [['Giảm theo nhóm', `${soLe(r.nhom_giam)}%`]] : []),
                ]
              : []),
            ['Ghi chú', r.ghi_chu],
            ['Ngày tạo', gio(r.tao_luc)],
          ].map(([t, v]) => (
            <div key={t}>
              <span className="mo nho">{t}</span>
              <br />
              {v || 'Chưa có'}
            </div>
          ))}
          {khach && r.sdt && <DongYZalo key={r.sdt} id={r.id} />}
        </div>
      )}
      {['HD', 'TH', 'PN', 'TN'].includes(tab) && (
        <Bang<PhieuTrongDanhSach>
          url="/api/chung-tu"
          loc={{ loai: tab, doi_tac: r.id }}
          cot={[
            { ten: 'Mã', ve: (d) => <NoiPhieu id={d.id} ma={d.ma} /> },
            { ten: 'Thời gian', ve: (d) => gio(d.thoi_gian) },
            { ten: 'Trạng thái', ve: (d) => (d.trang_thai === 'huy' ? 'Đã hủy' : 'Hoàn thành') },
            { ten: 'Tổng tiền', so: true, ve: (d) => vnd(d.tong) },
          ]}
        />
      )}
      {tab === 'no' && <Bang<DongNo> key={lan} khoa="stt" url={`/api/doi-tac/${r.id}/so-no`} loc={{}} cot={cotNo} file={`cong-no-${r.ma}`} />}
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
    </>
  );
}

export default function DoiTac() {
  const loai = ({ 'nha-cung-cap': 'ncc', 'giao-hang': 'giao_hang' } as Record<string, Loai>)[useParams().loai!] ?? 'khach';
  return <DanhSach key={loai} loai={loai} />;
}
function DanhSach({ loai }: { loai: Loai }) {
  const co = useCo();
  const [ts] = useSearchParams();
  const [q, datQ] = useState('');
  const [no, datNo] = useState(ts.get('no') === 'co' ? 'co' : '');
  const [tt, datTt] = useState('dang_dung');
  const [nhom, datNhom] = useState('');
  const [them, datThem] = useState(false);
  const [lan, datLan] = useState(0);
  const khach = loai === 'khach';
  const giao = loai === 'giao_hang';
  const { data: dsNhom } = useTai<MaTen[]>(khach ? '/api/nhom-khach' : null);
  const cot: Cot<DoiTacDong>[] = [
    { ten: 'Mã', sap: 'ma', ve: (r) => r.ma },
    { ten: khach ? 'Tên khách hàng' : giao ? 'Tên bên giao hàng' : 'Tên nhà cung cấp', sap: 'ten', ve: (r) => r.ten },
    { ten: 'Điện thoại', ve: (r) => r.sdt },
    { ten: 'Nhóm', ve: (r) => r.nhom },
    {
      ten: khach ? 'Nợ cần thu' : giao ? 'Cần trả phí (âm là đang giữ tiền thu hộ)' : 'Nợ cần trả',
      so: true,
      sap: 'no',
      ve: (r) => <span className={r.no > 0 ? 'am' : ''}>{vnd(r.no)}</span>,
      csv: (r) => r.no,
      tong: (t) => vnd(t.no),
    },
    ...(giao
      ? []
      : [
          {
            ten: khach ? 'Tổng bán trừ trả' : 'Tổng mua trừ trả',
            so: true,
            sap: 'tong_mua',
            ve: (r: DoiTacDong) => vnd(r.tong_mua),
            csv: (r: DoiTacDong) => r.tong_mua,
            tong: (t: DongTong) => vnd(t.tong_mua),
          },
        ]),
  ];
  return (
    <main className="trang">
      <div className="tua">
        <h1>{khach ? 'Khách hàng' : giao ? 'Bên giao hàng' : 'Nhà cung cấp'}</h1>
        <OTim gt={q} doi={datQ} goiY="Tìm theo tên, mã, số điện thoại" />
        {co(QUYEN_SUA[loai]) && (
          <button type="button" className="nut chinh day" onClick={() => datThem(true)}>
            <Plus size={16} />
            Thêm {TEN[loai]}
          </button>
        )}
      </div>
      <div className="co-loc">
        <BoLoc>
          {khach && !!dsNhom?.length && (
            <O ten="Nhóm khách">
              <select value={nhom} onChange={(e) => datNhom(e.target.value)}>
                <option value="">Tất cả</option>
                {dsNhom.map((n) => (
                  <option key={n.id}>{n.ten}</option>
                ))}
              </select>
            </O>
          )}
          {!giao && (
            <O ten="Công nợ">
              <select value={no} onChange={(e) => datNo(e.target.value)}>
                <option value="">Tất cả</option>
                <option value="co">Đang còn nợ</option>
                <option value="lon">Nợ từ 1.000.000 đ</option>
                <option value="10">Nợ từ 10.000.000 đ</option>
              </select>
            </O>
          )}
          <O ten="Trạng thái">
            <select value={tt} onChange={(e) => datTt(e.target.value)}>
              <option value="dang_dung">Đang giao dịch</option>
              <option value="ngung">Đã ngừng</option>
              <option value="tat_ca">Tất cả</option>
            </select>
          </O>
        </BoLoc>
        <Bang<DoiTacDong>
          url="/api/doi-tac"
          loc={{ loai, nhom, q: useCho(q), no_tu: { co: 1, lon: 1_000_000, 10: 10_000_000 }[no], trang_thai: tt }}
          cot={cot}
          lamMoi={lan}
          file={khach ? 'khach-hang' : giao ? 'ben-giao-hang' : 'nha-cung-cap'}
          rong={`Chưa có ${TEN[loai]} nào ở đây. Bấm nút Thêm ở góc trên. Đang tìm hay lọc thì bỏ bớt điều kiện`}
          chiTiet={(r, lai) => <ChiTiet r={r} lai={lai} />}
        />
      </div>
      {them && <FormDoiTac loai={loai} dong={() => datThem(false)} xong={() => (datThem(false), datLan(lan + 1))} />}
    </main>
  );
}

export function SoQuy() {
  const co = useCo();
  const [quy, datQuy] = useState('tien_mat');
  const [ky, datKy] = useState<[string, string]>(() => [
    `${new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 8)}01`,
    new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10),
  ]);
  const [chieu, datChieu] = useState('');
  const [q, datQ] = useState('');
  const [hop, datHop] = useState<null | 'thu' | 'chi'>(null);
  const [huy, datHuy] = useState<PhieuQuy | null>(null);
  const [lan, datLan] = useState(0);
  const loc = { quy, tu: ky[0], den: ky[1], chieu, q: useCho(q) };
  const { data, dang, cu, lai } = useTai<{ tong: { dau_ky: number; thu: number; chi: number; ton: number } }>(
    `/api/so-quy?${thamSo({ ...loc, co: 1 })}`,
  );
  const nap = () => (datLan((n) => n + 1), lai());
  return (
    <main className="trang">
      <div className="tua">
        <h1>Sổ quỹ</h1>
        <OTim gt={q} doi={datQ} goiY="Tìm mã phiếu, nội dung, người nộp nhận" />
        {cu && (
          <span className="mo" role="status">
            Đang tải
          </span>
        )}
        {co('quy.lap') && (
          <span className="day hang-nut">
            <button type="button" className="nut" onClick={() => datHop('thu')}>
              <Plus size={16} />
              Phiếu thu
            </button>
            <button type="button" className="nut" onClick={() => datHop('chi')}>
              <Plus size={16} />
              Phiếu chi
            </button>
          </span>
        )}
      </div>
      <div className={`the-so ${cu ? 'so-cu' : ''}`} aria-busy={dang}>
        {[
          ['Quỹ đầu kỳ', data?.tong.dau_ky],
          ['Tổng thu', data?.tong.thu],
          ['Tổng chi', data?.tong.chi],
          ['Tồn quỹ', data?.tong.ton],
        ].map(([t, n]) => (
          <div className="khoi" key={t}>
            <span className="mo">{t}</span>
            <b>{vnd(n)}</b>
          </div>
        ))}
      </div>
      <div className="co-loc">
        <BoLoc>
          <O ten="Quỹ">
            <select value={quy} onChange={(e) => datQuy(e.target.value)}>
              <option value="tien_mat">Tiền mặt</option>
              <option value="ngan_hang">Ngân hàng</option>
              <option value="vi">Ví điện tử</option>
              <option value="tat_ca">Tổng quỹ</option>
            </select>
          </O>
          <Ky ky={ky} doi={datKy} />
          <O ten="Loại phiếu">
            <select value={chieu} onChange={(e) => datChieu(e.target.value)}>
              <option value="">Thu và chi</option>
              <option value="thu">Phiếu thu</option>
              <option value="chi">Phiếu chi</option>
            </select>
          </O>
        </BoLoc>
        <Bang<PhieuQuy>
          url="/api/so-quy"
          loc={loc}
          lamMoi={lan}
          file="so-quy"
          rong="Không có phiếu nào trong kỳ"
          toanThoiGian={() => datKy(['', ''])}
          cot={[
            {
              ten: 'Mã phiếu',
              ve: (r) => (
                <>
                  {r.ma} {r.da_huy && <span className="the do">Đã hủy</span>}
                  {r.dao_cua_id && <span className="the vang">Phiếu hủy</span>}
                </>
              ),
              csv: (r) => r.ma,
            },
            { ten: 'Thời gian', ve: (r) => gio(r.thoi_gian) },
            { ten: 'Loại', ve: (r) => LOAI_QUY[r.loai] },
            { ten: 'Người nộp, nhận', ve: (r) => r.nguoi },
            { ten: 'Nội dung', ve: (r) => r.dien_giai },
            { ten: 'Quỹ', ve: (r) => r.tai_khoan },
            {
              ten: 'Số tiền',
              so: true,
              ve: (r) => (
                <b className={r.chieu === 'chi' ? 'am' : 'duong'}>
                  {r.chieu === 'chi' ? '−' : '+'}
                  {vnd(r.so_tien)}
                </b>
              ),
              csv: (r) => (r.chieu === 'chi' ? -r.so_tien : r.so_tien),
            },
          ]}
          chiTiet={(r) => (
            <>
              <div className="luoi2">
                {[
                  ['Người lập', r.nguoi_tao],
                  ['Phương thức', PHUONG_THUC[r.phuong_thuc]],
                  ['Tính vào kết quả kinh doanh', r.hach_toan ? 'Có' : 'Không'],
                  ['Chứng từ', r.ma_chung_tu],
                ].map(([t, v]) => (
                  <div key={t}>
                    <span className="mo nho">{t}</span>
                    <br />
                    {t === 'Chứng từ' && v && r.chung_tu_id ? <NoiPhieu id={r.chung_tu_id} ma={v} /> : v || 'Không có'}
                  </div>
                ))}
              </div>
              {co('quy.lap') && !r.chung_tu_id && !r.da_huy && !r.dao_cua_id && (
                <button type="button" className="nut nguy" style={{ marginTop: 12 }} onClick={() => datHuy(r)}>
                  Hủy phiếu
                </button>
              )}
            </>
          )}
        />
      </div>
      {hop && <FormQuy chieu={hop} dong={() => datHop(null)} xong={() => (datHop(null), nap())} />}
      {huy && (
        <XacNhan
          cau={`Hủy phiếu ${huy.ma}, ${vnd(huy.so_tien)} đ? Hệ thống ghi một phiếu ngược lại vào hôm nay.${
            ['thu_no', 'tra_no'].includes(huy.loai) ? ' Công nợ trở lại như trước, kể cả phần chiết khấu đi cùng phiếu.' : ''
          }`}
          nut="Hủy phiếu"
          dong={() => datHuy(null)}
          lam={async () => (await gui(`/api/so-quy/${huy.id}/huy`), bao('Đã hủy phiếu'), nap())}
        />
      )}
    </main>
  );
}

function FormQuy({ chieu, dong, xong }: { chieu: 'thu' | 'chi'; dong: () => void; xong: () => void }) {
  const [b, dat] = useState({
    khoa_lap: khoaNgau(),
    chieu,
    so_tien: 0,
    dien_giai: '',
    nguoi: '',
    hach_toan: true,
  });
  const tra = useTraBang('tien_mat');
  const l = useLenh();
  const chi = useChi<{ id: string; ma: string }>((r) => (bao(`Đã lập ${r.ma}`), xong()));
  if (chi.hoi) return chi.hoi;
  return (
    <Hop
      ten={chieu === 'thu' ? 'Lập phiếu thu' : 'Lập phiếu chi'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.so_tien || !b.dien_giai.trim()}
          onClick={() => l.chay(() => chi.ghi((them) => gui('/api/so-quy', { ...b, ...tra.gui, ...them })))}
        >
          Lưu phiếu
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Số tiền" bat>
          <OSo gt={b.so_tien} toiDa={1e12} doi={(so_tien) => dat({ ...b, so_tien })} />
        </O>
        {tra.o('Phương thức')}
        <O ten="Nội dung" bat>
          <input
            value={b.dien_giai}
            placeholder={chieu === 'chi' ? 'Ví dụ: tiền điện tháng 12' : 'Ví dụ: bán vỏ bao'}
            onChange={(e) => dat({ ...b, dien_giai: e.target.value })}
          />
        </O>
        <O ten={chieu === 'thu' ? 'Người nộp' : 'Người nhận'}>
          <input value={b.nguoi} onChange={(e) => dat({ ...b, nguoi: e.target.value })} />
        </O>
      </div>
      <Tich
        ten="Tính vào kết quả kinh doanh. Bỏ chọn nếu chỉ là góp vốn, rút vốn, chuyển tiền"
        co={b.hach_toan}
        doi={(v) => dat({ ...b, hach_toan: v })}
      />
    </Hop>
  );
}

/** Nhóm khách: giảm giá, bảng giá riêng, tự xếp nhóm khi mua đủ tiền. */
export function NhomKhach() {
  const { data, loi, lai } = useTai<NhomKhachDong[]>('/api/nhom-khach');
  const { data: bg } = useTai<MaTen[]>('/api/bang-gia');
  const [b, dat] = useState<FormNhom | null>(null);
  const [xoa, datXoa] = useState<NhomKhachDong | null>(null);
  const l = useLenh();
  const luu = () =>
    l.chay(async () => {
      const gt = { ten: b!.ten, giam: Number(b!.giam), bang_gia_id: b!.bang_gia_id || null, mua_tu: b!.mua_tu, ghi_chu: b!.ghi_chu };
      await (b!.id ? sua(`/api/nhom-khach/${b!.id}`, gt) : gui('/api/nhom-khach', gt));
      bao('Đã lưu nhóm khách');
      dat(null);
      lai();
    });
  return (
    <main className="trang">
      <div className="tua">
        <h1>Nhóm khách hàng</h1>
        <button type="button" className="nut chinh day" onClick={() => dat({ ten: '', giam: 0, bang_gia_id: '', mua_tu: 0, ghi_chu: '' })}>
          <Plus size={16} />
          Thêm nhóm
        </button>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Chọn khách thuộc nhóm ở màn hình bán thì mức giảm và bảng giá của nhóm tự áp dụng.
      </p>
      {loi && <p className="loi">{loi}</p>}
      <div className="khoi" style={{ padding: 0 }}>
        <Cuon>
          <table className="the-dt du-ten">
            <thead>
              <tr>
                <th>Tên nhóm</th>
                <th className="so">Giảm giá</th>
                <th>Bảng giá</th>
                <th className="so">Tự vào nhóm khi mua đủ</th>
                <th className="so">Số khách</th>
                <th>Ghi chú</th>
                <th>Việc</th>
              </tr>
            </thead>
            <tbody>
              {data?.map((n) => (
                <tr key={n.id}>
                  <td className="ca-dong" data-ten="Tên nhóm">
                    <b>{n.ten}</b>
                  </td>
                  <td className="so" data-ten="Giảm giá">
                    {soLe(n.giam)}%
                  </td>
                  <td data-ten="Bảng giá">{n.bang_gia ?? 'Giá chung'}</td>
                  <td className="so" data-ten="Tự vào nhóm khi mua đủ">
                    {n.mua_tu ? vnd(n.mua_tu) : 'Không tự động'}
                  </td>
                  <td className="so" data-ten="Số khách">
                    {n.so_khach}
                  </td>
                  <td data-ten="Ghi chú">{n.ghi_chu}</td>
                  <td className="ca-dong">
                    <span className="hang-nut">
                      <button type="button" className="nut" onClick={() => dat({ ...n, giam: Number(n.giam) })}>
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
        {data?.length === 0 && <p className="trong-rong">Chưa có nhóm nào. Ví dụ: Đại lý giảm 5%, Khách quen giảm 2%.</p>}
      </div>
      {b && (
        <Hop
          ten={b.id ? 'Sửa nhóm khách' : 'Thêm nhóm khách'}
          dong={() => dat(null)}
          duoi={
            <button type="button" className="nut chinh" disabled={l.dang || !b.ten.trim()} onClick={luu}>
              Lưu
            </button>
          }
        >
          <div className="luoi2">
            <O ten="Tên nhóm" bat>
              <input value={b.ten} onChange={(e) => dat({ ...b, ten: e.target.value })} />
            </O>
            <O ten="Giảm giá (%)">
              <OSo gt={b.giam} le={2} toiDa={100} doi={(giam) => dat((x) => ({ ...x!, giam }))} />
            </O>
            <O ten="Bảng giá">
              <select value={b.bang_gia_id ?? ''} onChange={(e) => dat({ ...b, bang_gia_id: e.target.value })}>
                <option value="">Giá chung</option>
                {bg?.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.ten}
                  </option>
                ))}
              </select>
            </O>
            <O ten="Tự vào nhóm khi tổng mua từ, để 0 nếu không">
              <OSo gt={b.mua_tu} toiDa={1e12} doi={(mua_tu) => dat((x) => ({ ...x!, mua_tu }))} />
            </O>
          </div>
          <O ten="Ghi chú">
            <input value={b.ghi_chu} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
          </O>
        </Hop>
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa nhóm ${xoa.ten}? Khách trong nhóm vẫn còn, chỉ không được giảm giá theo nhóm nữa.`}
          nut="Xóa nhóm"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/nhom-khach/${xoa.id}`), bao('Đã xóa'), lai())}
        />
      )}
    </main>
  );
}
