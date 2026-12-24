import { ArrowLeftRight, BookUser, Plus, Printer } from 'lucide-react';
import { useState } from 'react';
import type { LoaiThuChi, PhieuQuyDayDu, PhieuQuyXem } from '../../../shared/kieu.ts';
import { DOI_TUONG, gio, gui, LOAI_QUY, PHUONG_THUC, thamSo, useTai, vnd } from '../api.ts';
import { inPhieuQuy } from '../in-quy.ts';
import type { TaiKhoanQuy } from '../qr.ts';
import { Bang, BoLoc, bao, type Cot, ChonKy as Ky, O, OTim, useCho, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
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

/** Tên loại hiện ra: phiếu lập tay lấy tên loại tự đặt, phiếu máy ghi thì thêm loại chi nếu có. */
const tenLoai = (r: PhieuQuyXem) =>
  r.loai === 'khac' ? (r.loai_thu_chi ?? LOAI_QUY.khac) : [LOAI_QUY[r.loai] ?? r.loai, r.loai_thu_chi].filter(Boolean).join(': ');

const COT: Cot<PhieuQuyXem>[] = [
  {
    ten: 'Mã phiếu',
    sap: 'ma',
    ve: (r) => (
      <>
        {r.ma} {r.da_huy && <span className="the do">Đã hủy</span>}
        {r.dao_cua_id && <span className="the vang">Phiếu hủy</span>}
      </>
    ),
    csv: (r) => r.ma,
  },
  { ten: 'Thời gian', sap: 'thoi_gian', ve: (r) => gio(r.thoi_gian) },
  { ten: 'Loại thu chi', ve: tenLoai },
  { ten: 'Người nộp, nhận', ve: (r) => r.nguoi },
  { ten: 'Nội dung', ve: (r) => r.dien_giai },
  { ten: 'Tên tài khoản', ve: (r) => r.tai_khoan },
  {
    ten: 'Số tiền',
    so: true,
    sap: 'so_tien',
    ve: (r) => (
      <b className={r.chieu === 'chi' ? 'am' : 'duong'}>
        {r.chieu === 'chi' ? '−' : '+'}
        {vnd(r.so_tien)}
      </b>
    ),
    csv: (r) => (r.chieu === 'chi' ? -r.so_tien : r.so_tien),
  },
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
  const co = useCo();
  const [quy, datQuy] = useState('tien_mat');
  const [tk, datTk] = useState('');
  const [ky, datKy] = useState<[string, string]>(() => [
    `${new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 8)}01`,
    new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10),
  ]);
  const [b, datB] = useState(LOC_TRONG);
  const [q, datQ] = useState('');
  const [hop, datHop] = useState<null | 'thu' | 'chi' | 'chuyen' | 'danh_ba'>(null);
  const [huy, datHuy] = useState<PhieuQuyXem | null>(null);
  const [lan, datLan] = useState(0);
  const taiKhoan = useTai<TaiKhoanQuy[]>('/api/tai-khoan-quy?tat_ca=1').data ?? [];
  const loaiTu = useTai<LoaiThuChi[]>('/api/loai-thu-chi?tat_ca=1').data ?? [];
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
          cot={COT}
          chiTiet={(r) => <ChiTiet r={r} huy={() => datHuy(r)} />}
        />
      </div>
      {(hop === 'thu' || hop === 'chi') && <FormQuy chieu={hop} dong={() => datHop(null)} xong={() => (datHop(null), nap())} />}
      {hop === 'chuyen' && <HopChuyenQuy dong={() => datHop(null)} xong={() => (datHop(null), nap())} />}
      {hop === 'danh_ba' && <DanhBa dong={() => datHop(null)} />}
      {huy && (
        <XacNhan
          cau={`Hủy phiếu ${huy.ma}, ${vnd(huy.so_tien)} đ? Hệ thống ghi một phiếu ngược lại vào hôm nay.${
            ['thu_no', 'tra_no'].includes(huy.loai) ? ' Công nợ trở lại như trước, kể cả phần chiết khấu đi cùng phiếu.' : ''
          }${huy.loai === 'chuyen_quy' ? ' Phiếu kia của lần chuyển quỹ này cũng bị hủy theo.' : ''}`}
          nut="Hủy phiếu"
          dong={() => datHuy(null)}
          lam={async () => (await gui(`/api/so-quy/${huy.id}/huy`), bao('Đã hủy phiếu'), nap())}
        />
      )}
    </main>
  );
}

function ChiTiet({ r, huy }: { r: PhieuQuyXem; huy: () => void }) {
  const co = useCo();
  const toi = useToi();
  const l = useLenh();
  // Chi tiết đọc riêng từng phiếu, vì số điện thoại khách chỉ hiện đủ khi mở từng người.
  const { data: p, loi } = useTai<PhieuQuyDayDu>(`/api/so-quy/${r.id}`);
  if (loi) return <p className="loi">{loi}</p>;
  if (!p) return <p className="mo">Đang tải</p>;
  const thu = p.chieu === 'thu';
  const o: [string, React.ReactNode][] = [
    ['Người tạo', p.nguoi_tao],
    [thu ? 'Nhân viên thu' : 'Nhân viên chi', p.nguoi_lam],
    ['Phương thức', PHUONG_THUC[p.phuong_thuc]],
    ['Tài khoản', [p.tai_khoan, p.so_tai_khoan].filter(Boolean).join(' ')],
    ['Loại thu chi', tenLoai(p)],
    ['Tính vào kết quả kinh doanh', p.hach_toan ? 'Có' : 'Không'],
    ['Đối tượng', DOI_TUONG[p.nhom_nguoi]],
    [thu ? 'Người nộp' : 'Người nhận', [p.ma_nguoi, p.nguoi].filter(Boolean).join(' ')],
    ['Điện thoại', p.sdt_nguoi],
    ['Địa chỉ', p.dia_chi_nguoi],
    ['Chứng từ', p.ma_chung_tu && p.chung_tu_id && <NoiPhieu id={p.chung_tu_id} ma={p.ma_chung_tu} />],
    ['Phiếu kia của lần chuyển', p.cap && `${p.cap.ma}, ${p.cap.tai_khoan}`],
    ['Ghi chú', p.ghi_chu],
  ];
  return (
    <>
      <div className="luoi2">
        {o
          .filter(([, v]) => v)
          .map(([t, v]) => (
            <div key={t}>
              <span className="mo nho">{t}</span>
              <br />
              {v}
            </div>
          ))}
      </div>
      <div className="hang-nut" style={{ marginTop: 12 }}>
        <button type="button" className="nut" disabled={l.dang} onClick={() => l.chay(() => inPhieuQuy(p.id, toi.thiet_lap))}>
          <Printer size={16} />
          In
        </button>
        {co('quy.lap') && !p.chung_tu_id && !p.da_huy && !p.dao_cua_id && (
          <button type="button" className="nut nguy" onClick={huy}>
            Hủy phiếu
          </button>
        )}
      </div>
    </>
  );
}
