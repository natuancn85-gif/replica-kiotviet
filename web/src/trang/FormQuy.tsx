// Hộp lập phiếu thu, phiếu chi và hộp chuyển tiền giữa các quỹ.
import { useRef, useState } from 'react';
import { gui, useDanhMuc } from '../api.ts';
import { inPhieuQuy } from '../in-quy.ts';
import { khoaNgau } from '../khoa.ts';
import type { TaiKhoanQuy } from '../qr.ts';
import { bao, baoLoi, Hop, O, OSo, Tich, useLenh, useToi } from '../ui.tsx';
import { CHUA_CHON, type NguoiGhi, ODoiTuong, OLoaiThuChi } from './NguoiNop.tsx';
import { ONguoi } from './OChung.tsx';
import { useChi, useTraBang } from './TraBang.tsx';

type DaLap = { id: string; ma: string };

export function FormQuy({ chieu, dong, xong }: { chieu: 'thu' | 'chi'; dong: () => void; xong: () => void }) {
  const toi = useToi();
  const thu = chieu === 'thu';
  const [b, dat] = useState({
    khoa_lap: khoaNgau(),
    chieu,
    so_tien: 0,
    dien_giai: '',
    loai_thu_chi_id: '',
    hach_toan: true,
    nguoi_lam_id: '',
    ghi_chu: '',
  });
  const [nguoi, datNguoi] = useState<NguoiGhi>(CHUA_CHON);
  const inLuon = useRef(false);
  const tra = useTraBang('tien_mat');
  const l = useLenh();
  const chi = useChi<DaLap>((r) => {
    bao(`Đã lập ${r.ma}`);
    // Phiếu đã ghi xong; in hỏng thì chỉ báo, không để người dùng bấm lưu lần nữa.
    if (inLuon.current) void inPhieuQuy(r.id, toi.thiet_lap).catch(baoLoi);
    xong();
  });
  const luu = (kemIn: boolean) => {
    inLuon.current = kemIn;
    const goi = {
      ...b,
      ...nguoi,
      ...tra.gui,
      loai_thu_chi_id: b.loai_thu_chi_id || null,
      nguoi_lam_id: b.nguoi_lam_id || null,
    };
    void l.chay(() => chi.ghi((them) => gui('/api/so-quy', { ...goi, ...them })));
  };
  if (chi.hoi) return chi.hoi;
  const thieu = l.dang || !b.so_tien || !b.dien_giai.trim();
  return (
    <Hop
      ten={thu ? 'Lập phiếu thu' : 'Lập phiếu chi'}
      dong={dong}
      duoi={
        <>
          <button type="button" className="nut" disabled={thieu} data-thieu="" onClick={() => luu(true)}>
            Lưu và in
          </button>
          <button type="button" className="nut chinh" disabled={thieu} onClick={() => luu(false)}>
            Lưu phiếu
          </button>
        </>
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
            maxLength={300}
            placeholder={thu ? 'Ví dụ: bán vỏ bao' : 'Ví dụ: tiền điện tháng 12'}
            onChange={(e) => dat({ ...b, dien_giai: e.target.value })}
          />
        </O>
        <OLoaiThuChi
          chieu={chieu}
          gt={b.loai_thu_chi_id}
          doi={(x) => dat({ ...b, loai_thu_chi_id: x?.id ?? '', hach_toan: x?.hach_toan ?? b.hach_toan })}
        />
      </div>
      <Tich ten="Tính vào kết quả kinh doanh. Bỏ chọn nếu chỉ là góp vốn, rút vốn" co={b.hach_toan} doi={(v) => dat({ ...b, hach_toan: v })} />
      <ODoiTuong thu={thu} gt={nguoi} doi={datNguoi} />
      <details className="o-nhom">
        <summary>Thông tin thêm</summary>
        <div className="luoi2">
          <ONguoi
            ten={thu ? 'Nhân viên thu' : 'Nhân viên chi'}
            gt={b.nguoi_lam_id}
            doi={(nguoi_lam_id) => dat({ ...b, nguoi_lam_id })}
            trong="Người lập phiếu"
          />
          <O ten="Ghi chú">
            <input value={b.ghi_chu} maxLength={300} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
          </O>
        </div>
      </details>
    </Hop>
  );
}

/** Chuyển tiền giữa két, tài khoản, ví của cùng chi nhánh. Máy ghi hai phiếu, tổng tiền không đổi. */
export function HopChuyenQuy({ dong, xong }: { dong: () => void; xong: () => void }) {
  const data = useDanhMuc<TaiKhoanQuy[]>('/api/tai-khoan-quy');
  const [b, dat] = useState({ khoa_lap: khoaNgau(), tu_id: '', den_id: '', so_tien: 0, ghi_chu: '', nguoi_lam_id: '' });
  const l = useLenh();
  const chi = useChi<DaLap & { ma_thu: string }>((r) => (bao(`Đã chuyển quỹ, phiếu ${r.ma} và ${r.ma_thu}`), xong()));
  if (chi.hoi) return chi.hoi;
  const o = (k: 'tu_id' | 'den_id', ten: string) => (
    <O ten={ten} bat>
      <select value={b[k]} onChange={(e) => dat({ ...b, [k]: e.target.value })}>
        <option value="">Chọn quỹ</option>
        {data?.map((t) => (
          <option key={t.id} value={t.id} disabled={t.id === b[k === 'tu_id' ? 'den_id' : 'tu_id']}>
            {[t.ten, t.so_tai_khoan].filter(Boolean).join(' ')}
          </option>
        ))}
      </select>
    </O>
  );
  return (
    <Hop
      ten="Chuyển tiền giữa các quỹ"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.so_tien || !b.tu_id || !b.den_id}
          onClick={() => l.chay(() => chi.ghi((them) => gui('/api/so-quy/chuyen', { ...b, nguoi_lam_id: b.nguoi_lam_id || null, ...them })))}
        >
          Chuyển tiền
        </button>
      }
    >
      <p className="mo" style={{ margin: 0 }}>
        Dùng khi nộp tiền mặt vào ngân hàng, rút tiền về két. Máy ghi một phiếu chi và một phiếu thu, không tính vào lãi lỗ.
      </p>
      <div className="luoi2">
        {o('tu_id', 'Từ quỹ')}
        {o('den_id', 'Sang quỹ')}
        <O ten="Số tiền" bat>
          <OSo gt={b.so_tien} toiDa={1e12} doi={(so_tien) => dat({ ...b, so_tien })} />
        </O>
        <O ten="Ghi chú">
          <input value={b.ghi_chu} maxLength={300} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
        </O>
        <ONguoi ten="Nhân viên chuyển" gt={b.nguoi_lam_id} doi={(nguoi_lam_id) => dat({ ...b, nguoi_lam_id })} trong="Người lập phiếu" />
      </div>
    </Hop>
  );
}
