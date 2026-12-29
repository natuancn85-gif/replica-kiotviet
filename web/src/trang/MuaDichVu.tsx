import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { LoaiThuChi, PhieuDichVu } from '../../../shared/kieu.ts';
import { gio, gui, KY, TRANG_THAI, useDanhMuc, vnd } from '../api.ts';
import { khoaNgau } from '../khoa.ts';
import { Bang, BoLoc, bao, ChonKy, type Cot, Hop, O, OSo, OTim, the, useCho, useCo, useLenh, viSaoMo } from '../ui.tsx';
import { ChiTietPhieu } from './ChiTietPhieu.tsx';
import { FormDoiTac } from './DoiTac.tsx';
import { CHUA_CHON, type NguoiGhi, OChonNguoi, OLoaiThuChi } from './NguoiNop.tsx';
import { ONguoi } from './OChung.tsx';
import { useChi, useTraBang } from './TraBang.tsx';

const COT: Cot<PhieuDichVu>[] = [
  { ten: 'Mã phiếu', sap: 'ma', ve: (r) => r.ma },
  { ten: 'Thời gian', sap: 'thoi_gian', ve: (r) => gio(r.thoi_gian) },
  { ten: 'Loại chi', sap: 'loai_chi', ve: (r) => r.loai_chi },
  { ten: 'Mã người nhận', an: true, ve: (r) => r.ma_nguoi ?? '' },
  { ten: 'Người nhận', ve: (r) => r.nguoi },
  { ten: 'Điện thoại', an: true, ve: (r) => r.sdt_nguoi ?? '' },
  { ten: 'Địa chỉ', an: true, ve: (r) => r.dia_chi_nguoi ?? '' },
  { ten: 'Cần thanh toán', so: true, sap: 'tong', ve: (r) => vnd(r.tong), csv: (r) => r.tong, tong: (t) => vnd(t.tong) },
  { ten: 'Đã thanh toán', so: true, sap: 'da_tra', ve: (r) => vnd(r.da_tra), csv: (r) => r.da_tra, tong: (t) => vnd(t.da_tra) },
  {
    ten: 'Còn phải trả',
    so: true,
    sap: 'con_no',
    ve: (r) => <span className={r.con_no ? 'am' : ''}>{vnd(r.con_no)}</span>,
    csv: (r) => r.con_no,
    tong: (t) => vnd(t.con_no),
  },
  { ten: 'Số hóa đơn đầu vào', an: true, ve: (r) => r.so_ngoai },
  { ten: 'Người tạo', an: true, ve: (r) => r.nguoi_tao },
  { ten: 'Người chi', an: true, ve: (r) => r.nguoi_lam },
  { ten: 'Ghi chú', an: true, ve: (r) => r.ghi_chu },
  { ten: 'Trạng thái', ve: (r) => the(TRANG_THAI[r.trang_thai]!), csv: (r) => TRANG_THAI[r.trang_thai]![0] },
];
const LOC_TRONG = { trang_thai: '', loai_chi: '', doi_tuong: '', con_no: '' };

export function MuaDichVu() {
  const [ky, datKy] = useState<[string, string]>(KY.thang_nay![1]);
  const [q, datQ] = useState('');
  const [b, datB] = useState(LOC_TRONG);
  const [lap, datLap] = useState(false);
  const [lan, datLan] = useState(0);
  const loai = useDanhMuc<LoaiThuChi[]>('/api/loai-thu-chi?tat_ca=1')?.filter((l) => l.chieu === 'chi') ?? [];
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
        <h1>Mua dịch vụ</h1>
        <OTim gt={q} doi={datQ} goiY="Tìm mã phiếu, số hóa đơn, người nhận" />
        <button type="button" className="nut chinh day" onClick={() => datLap(true)}>
          <Plus size={16} />
          Lập phiếu
        </button>
      </div>
      <p className="mo">Ghi tiền điện, nước, thuê mặt bằng, sửa chữa. Chi phí tính một lần theo số cần thanh toán, trả nợ về sau không tính thêm.</p>
      <div className="co-loc">
        <BoLoc>
          <ChonKy ky={ky} doi={datKy} />
          {chon('trang_thai', 'Trạng thái', [
            ['hoan_thanh', 'Hoàn thành'],
            ['huy', 'Đã hủy'],
          ])}
          {chon(
            'loai_chi',
            'Loại chi',
            loai.map((l) => [l.id, l.ten]),
          )}
          {chon('doi_tuong', 'Người nhận', [
            ['ncc', 'Nhà cung cấp'],
            ['khac', 'Người khác'],
          ])}
          {chon('con_no', 'Công nợ', [
            ['1', 'Chưa trả đủ lúc lập'],
            ['0', 'Đã trả đủ'],
          ])}
        </BoLoc>
        <Bang<PhieuDichVu>
          url="/api/dich-vu"
          loc={{ tu: ky[0], den: ky[1], q: useCho(q), ...b }}
          lamMoi={lan}
          file="mua-dich-vu"
          rong="Chưa có phiếu mua dịch vụ nào ở đây. Bấm Lập phiếu khi trả tiền điện, nước, thuê nhà"
          toanThoiGian={() => datKy(['', ''])}
          cot={COT}
          chiTiet={(r, lai) => <ChiTietPhieu id={r.id} lai={lai} />}
        />
      </div>
      {lap && <FormDichVu dong={() => datLap(false)} xong={() => (datLap(false), datLan((n) => n + 1))} />}
    </main>
  );
}

function FormDichVu({ dong, xong }: { dong: () => void; xong: () => void }) {
  const co = useCo();
  const [b, dat] = useState({ khoa_lap: khoaNgau(), loai_thu_chi_id: '', tong: 0, so_ngoai: '', ghi_chu: '', nguoi_lam_id: '' });
  // Chưa gõ số trả thì coi như trả đủ, vì phần lớn khoản dịch vụ trả ngay.
  const [tay, datTay] = useState<number | null>(null);
  const [nguoi, datNguoi] = useState<NguoiGhi>({ ...CHUA_CHON, doi_tuong: 'ncc' });
  const [themNcc, datThemNcc] = useState<string | null>(null);
  const tra = useTraBang('tien_mat');
  const l = useLenh();
  const chi = useChi<{ ma: string }>((r) => (bao(`Đã lập ${r.ma}`), xong()));
  if (chi.hoi) return chi.hoi;
  const daTra = tay ?? b.tong;
  const conNo = b.tong - daTra;
  const thieuNcc = conNo > 0 && !(nguoi.doi_tuong === 'ncc' && nguoi.nguoi_id);
  const goi = {
    ...b,
    ...nguoi,
    // Gõ tên mà không chọn hồ sơ nhà cung cấp thì đó là người nhận ngoài danh sách.
    doi_tuong: nguoi.nguoi_id ? nguoi.doi_tuong : 'khac',
    ...tra.gui,
    da_tra: daTra,
    nguoi_lam_id: b.nguoi_lam_id || null,
  };
  return (
    <Hop
      rong
      ten="Lập phiếu mua dịch vụ"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.loai_thu_chi_id || !b.tong || conNo < 0 || thieuNcc}
          data-thieu={viSaoMo(conNo < 0 && 'Số tiền thanh toán lớn hơn số cần trả')}
          onClick={() => l.chay(() => chi.ghi((them) => gui('/api/dich-vu', { ...goi, ...them })))}
        >
          Lưu phiếu
        </button>
      }
    >
      <div className="luoi2">
        <OLoaiThuChi chieu="chi" bat gt={b.loai_thu_chi_id} doi={(x) => dat({ ...b, loai_thu_chi_id: x?.id ?? '' })} />
        <O ten="Số hóa đơn đầu vào">
          <input value={b.so_ngoai} maxLength={300} onChange={(e) => dat({ ...b, so_ngoai: e.target.value })} />
        </O>
        <O ten="Đối tượng nhận">
          <select value={nguoi.doi_tuong} onChange={(e) => datNguoi({ ...CHUA_CHON, doi_tuong: e.target.value })}>
            <option value="ncc">Nhà cung cấp</option>
            <option value="khac">Người khác</option>
          </select>
        </O>
        <OChonNguoi ten="Người nhận" gt={nguoi} doi={datNguoi} them={co('ncc.sua') ? datThemNcc : undefined} />
        <O ten="Cần thanh toán" bat>
          <OSo gt={b.tong} toiDa={1e12} doi={(tong) => dat({ ...b, tong })} />
        </O>
        <O ten="Số tiền thanh toán">
          <OSo gt={daTra} toiDa={b.tong} doi={datTay} />
        </O>
        {daTra > 0 && tra.o('Phương thức')}
      </div>
      {conNo > 0 && (
        <p className={thieuNcc ? 'loi' : 'mo'} style={{ margin: 0 }}>
          Còn phải trả {vnd(conNo)} đ,{' '}
          {thieuNcc ? 'hãy chọn nhà cung cấp để ghi nợ. Người nhận khác thì phải trả đủ.' : `ghi vào nợ của ${nguoi.nguoi}.`} Sau này trả ở{' '}
          <Link to="/doi-tac/nha-cung-cap">Nhà cung cấp</Link>, bấm Trả nợ.
        </p>
      )}
      <details className="o-nhom">
        <summary>Thông tin thêm</summary>
        <div className="luoi2">
          <ONguoi ten="Người chi" gt={b.nguoi_lam_id} doi={(nguoi_lam_id) => dat({ ...b, nguoi_lam_id })} trong="Người lập phiếu" />
          <O ten="Ghi chú">
            <input value={b.ghi_chu} maxLength={500} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
          </O>
        </div>
      </details>
      {themNcc !== null && (
        <FormDoiTac
          loai="ncc"
          tenSan={themNcc}
          dong={() => datThemNcc(null)}
          xong={(k) => (datNguoi({ doi_tuong: 'ncc', nguoi_id: k.id, nguoi: k.ten }), datThemNcc(null))}
        />
      )}
    </Hop>
  );
}
