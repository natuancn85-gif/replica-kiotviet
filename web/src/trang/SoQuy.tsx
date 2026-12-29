import { ArrowLeftRight, BookUser, Plus } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { LoaiThuChi, PhieuQuyXem } from '../../../shared/kieu.ts';
import { DOI_TUONG, kyTuDuong, LOAI_QUY, PHUONG_THUC, thamSo, useDanhMuc, useTai, vnd } from '../api.ts';
import type { TaiKhoanQuy } from '../qr.ts';
import { Bang, BoLoc, type Cot, ChonKy as Ky, O, OTim, useCho, useCo } from '../ui.tsx';
import { ChiTietQuy, cotQuy } from './ChiTietQuy.tsx';
import { FormQuy, HopChuyenQuy } from './FormQuy.tsx';
import { DanhBa } from './NguoiNop.tsx';
import { ONguoi, OSao, useTimTheoO } from './OChung.tsx';

const TEN_QUY: Record<string, string> = { tien_mat: 'Tiền mặt', ngan_hang: 'Ngân hàng', vi: 'Ví điện tử', tat_ca: 'Tổng quỹ' };
/** Loại do máy ghi mà sổ quỹ có thể có. Phí giao, tiền thu hộ ghi chung với thu nợ, trả nợ nên không có ở đây. */
const LOAI_MAY = Object.entries(LOAI_QUY).filter(([k]) => !['thu_ho', 'phi_giao', 'khac'].includes(k));
const LOC_TRONG = { chieu: '', loai: '', trang_thai: '', hach_toan: '', nguoi_tao: '', nhan_vien: '', doi_tuong: '', cong_no: '', sao: '' };
const TIM_O: [string, string][] = [
  ['tim_ma', 'Mã phiếu'],
  ['tim_ghi_chu', 'Nội dung, ghi chú'],
  ['tim_noi_dung_ck', 'Nội dung chuyển khoản'],
];

const COT: Cot<PhieuQuyXem>[] = [
  ...cotQuy(),
  { ten: 'Phương thức', an: true, ve: (r) => PHUONG_THUC[r.phuong_thuc] },
  { ten: 'Số tài khoản', an: true, ve: (r) => r.so_tai_khoan },
  { ten: 'Người tạo', an: true, ve: (r) => r.nguoi_tao },
  { ten: 'Nhân viên thu chi', an: true, ve: (r) => r.nguoi_lam },
  { ten: 'Đối tượng', an: true, ve: (r) => DOI_TUONG[r.nhom_nguoi] ?? '' },
  { ten: 'Mã người nộp, nhận', an: true, ve: (r) => r.ma_nguoi ?? '' },
  { ten: 'Điện thoại', an: true, ve: (r) => r.sdt_nguoi ?? '' },
  { ten: 'Địa chỉ', an: true, ve: (r) => r.dia_chi_nguoi ?? '' },
  { ten: 'Nội dung chuyển khoản', an: true, ve: (r) => r.noi_dung_ck ?? '' },
  { ten: 'Ghi chú', an: true, ve: (r) => r.ghi_chu },
  { ten: 'Trạng thái', an: true, ve: (r) => (r.da_huy ? 'Đã hủy' : r.dao_cua_id ? 'Phiếu hủy' : 'Đã ghi sổ') },
];

/** Bốn số của quỹ, hoặc hai số của phần đang lọc. Lọc hẹp thì đầu kỳ và tồn không còn nghĩa nên không hiện. */
function TheSo({ tong, hep, cu, dang }: { tong?: Record<string, number>; hep: boolean; cu: boolean; dang: boolean }) {
  const ds: [string, number | undefined][] = hep
    ? [
        ['Tổng thu của phần đang lọc', tong?.loc_thu],
        ['Tổng chi của phần đang lọc', tong?.loc_chi],
      ]
    : [
        ['Quỹ đầu kỳ', tong?.dau_ky],
        ['Tổng thu', tong?.thu],
        ['Tổng chi', tong?.chi],
        ['Tồn quỹ', tong?.ton],
      ];
  return (
    <>
      <div className={`the-so ${cu ? 'so-cu' : ''}`} aria-busy={dang}>
        {ds.map(([t, n]) => (
          <div className="khoi" key={t}>
            <span className="mo">{t}</span>
            <b>{vnd(n)}</b>
          </div>
        ))}
      </div>
      {hep && <p className="mo ghi-loc">Đang lọc một phần của sổ nên không hiện quỹ đầu kỳ và tồn quỹ. Bỏ bớt ô lọc để xem.</p>}
    </>
  );
}

export function SoQuy() {
  return <Trang key={useLocation().key} />;
}
function Trang() {
  const co = useCo();
  // Mở từ dòng báo quỹ âm, từ một tài khoản hay một loại thu chi thì xem thẳng phần đó. Loại thu chi mà nơi bấm không ghi khoảng ngày thì xem mọi ngày, để thấy đủ các phiếu đã ghi loại này.
  const [ts] = useSearchParams();
  const [tkSan, loaiSan, quySan] = [ts.get('tai_khoan') ?? '', ts.get('loai') ?? '', ts.get('quy') ?? ''];
  const [quy, datQuy] = useState(Object.hasOwn(TEN_QUY, quySan) ? quySan : tkSan || loaiSan ? 'tat_ca' : 'tien_mat');
  const [tk, datTk] = useState(tkSan);
  const [ky, datKy] = useState<[string, string]>(() => kyTuDuong(ts, loaiSan ? 'tat_ca' : 'thang_nay'));
  const [b, datB] = useState({ ...LOC_TRONG, loai: loaiSan });
  const [q, datQ] = useState('');
  const [hop, datHop] = useState<null | 'thu' | 'chi' | 'chuyen' | 'danh_ba'>(null);
  const [lan, datLan] = useState(0);
  const taiKhoan = useDanhMuc<TaiKhoanQuy[]>('/api/tai-khoan-quy?tat_ca=1') ?? [];
  const loaiTu = useDanhMuc<LoaiThuChi[]>('/api/loai-thu-chi?tat_ca=1') ?? [];
  const tim = useTimTheoO(TIM_O);
  const loc = { quy, tai_khoan: tk, tu: ky[0], den: ky[1], ...b, ...tim.loc, q: useCho(q) };
  const hep = Object.values(b).some(Boolean) || Object.values(tim.loc).some((s) => s.trim()) || !!loc.q.trim();
  const { data, dang, cu, lai } = useTai<{ tong: Record<string, number> }>(`/api/so-quy?${thamSo({ ...loc, co: 1 })}`);
  const nap = () => (datLan((n) => n + 1), lai());
  const chon = (k: keyof typeof LOC_TRONG, ten: string, ds: [string, string][]) => (
    <O ten={ten}>
      <select value={b[k]} onChange={(e) => datB({ ...b, [k]: e.target.value })}>
        <option value="">Tất cả</option>
        {ds.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </O>
  );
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
        <span className="day hang-nut">
          <button type="button" className="nut" onClick={() => datHop('danh_ba')}>
            <BookUser size={16} />
            Danh bạ
          </button>
          {co('quy.lap') && (
            <>
              <button type="button" className="nut" onClick={() => datHop('chuyen')}>
                <ArrowLeftRight size={16} />
                Chuyển quỹ
              </button>
              <button type="button" className="nut" onClick={() => datHop('thu')}>
                <Plus size={16} />
                Phiếu thu
              </button>
              <button type="button" className="nut" onClick={() => datHop('chi')}>
                <Plus size={16} />
                Phiếu chi
              </button>
            </>
          )}
        </span>
      </div>
      <TheSo tong={data?.tong} hep={hep} cu={cu} dang={dang} />
      <div className="co-loc">
        <BoLoc>
          {tim.o}
          <OSao gt={b.sao} doi={(sao) => datB({ ...b, sao })} />
          <O ten="Quỹ">
            <select value={quy} onChange={(e) => (datQuy(e.target.value), datTk(''))}>
              {Object.entries(TEN_QUY).map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </O>
          {quy !== 'tien_mat' && (
            <O ten="Tài khoản">
              <select value={tk} onChange={(e) => datTk(e.target.value)}>
                <option value="">Tất cả</option>
                {taiKhoan
                  .filter((t) => quy === 'tat_ca' || t.loai === quy)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {[t.ten, t.so_tai_khoan].filter(Boolean).join(' ')}
                    </option>
                  ))}
              </select>
            </O>
          )}
          <Ky ky={ky} doi={datKy} />
          {chon('chieu', 'Loại phiếu', [
            ['thu', 'Phiếu thu'],
            ['chi', 'Phiếu chi'],
          ])}
          <O ten="Loại thu chi">
            <select value={b.loai} onChange={(e) => datB({ ...b, loai: e.target.value })}>
              <option value="">Tất cả</option>
              {(['chi', 'thu'] as const).map((c) => (
                <optgroup key={c} label={c === 'chi' ? 'Loại chi tự đặt' : 'Loại thu tự đặt'}>
                  {loaiTu
                    .filter((l) => l.chieu === c)
                    .map((l) => (
                      <option key={l.id} value={`tu:${l.id}`}>
                        {l.ten}
                      </option>
                    ))}
                </optgroup>
              ))}
              <optgroup label="Máy tự ghi">
                {LOAI_MAY.map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </optgroup>
              <option value="khac">Lập tay, chưa ghi loại</option>
            </select>
          </O>
          {chon('trang_thai', 'Trạng thái', [
            ['con', 'Đã ghi sổ'],
            ['da_huy', 'Đã hủy'],
            ['phieu_huy', 'Phiếu hủy'],
          ])}
          {chon('hach_toan', 'Tính vào kết quả kinh doanh', [
            ['1', 'Có tính'],
            ['0', 'Không tính'],
          ])}
          {chon('doi_tuong', 'Đối tượng nộp, nhận', Object.entries(DOI_TUONG))}
          {chon('cong_no', 'Công nợ đối tác', [
            ['1', 'Có thu nợ, trả nợ'],
            ['0', 'Không'],
          ])}
          <ONguoi ten="Người tạo" gt={b.nguoi_tao} doi={(nguoi_tao) => datB({ ...b, nguoi_tao })} />
          <ONguoi ten="Nhân viên thu chi" gt={b.nhan_vien} doi={(nhan_vien) => datB({ ...b, nhan_vien })} />
          {hep && (
            <button type="button" className="nut" onClick={() => (datB(LOC_TRONG), datQ(''), tim.xoa())}>
              Bỏ lọc
            </button>
          )}
        </BoLoc>
        <Bang<PhieuQuyXem>
          url="/api/so-quy"
          loc={loc}
          lamMoi={lan}
          file="so-quy"
          sao={{ loai: 'quy', nhan: (r) => r.ma }}
          rong="Không có phiếu nào trong kỳ"
          toanThoiGian={() => datKy(['', ''])}
          moRong={hep && (quy !== 'tat_ca' || !!tk) && ['Tìm ở mọi quỹ', () => (datQuy('tat_ca'), datTk(''))]}
          cot={COT}
          chiTiet={(r) => <ChiTietQuy id={r.id} lai={nap} />}
        />
      </div>
      {(hop === 'thu' || hop === 'chi') && <FormQuy chieu={hop} dong={() => datHop(null)} xong={() => (datHop(null), nap())} />}
      {hop === 'chuyen' && <HopChuyenQuy dong={() => datHop(null)} xong={() => (datHop(null), nap())} />}
      {hop === 'danh_ba' && <DanhBa dong={() => datHop(null)} />}
    </main>
  );
}
