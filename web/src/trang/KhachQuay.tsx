// Khối khách hàng ở đầu cột thanh toán của màn hình bán.
import { HandCoins, X } from 'lucide-react';
import type { RefObject } from 'react';
import { thamSo, useTai, vnd } from '../api.ts';
import { GoiY, LamMoiCtx, useCo, useToi } from '../ui.tsx';
import type { DongKhach, HoaDon, Khach } from './gio-hang.ts';
import { NoiKhachQuay } from './Noi.tsx';
import { DongYZalo } from './Zalo.tsx';

/** Khách còn khoản nợ cũ hơn số ngày đặt trong Thiết lập. Chỉ báo, không chặn bán. */
function NoQuaHan({ id }: { id: string }) {
  const { data, cu } = useTai<{ ngay: number; tien?: number }>(`/api/ban-hang/no-qua-han/${id}`);
  if (cu || !data?.ngay) return null;
  return (
    <p className="the vang" role="status" style={{ whiteSpace: 'normal', margin: 0 }}>
      Khách nợ quá hạn, lâu nhất đã {data.ngay} ngày{data.tien !== undefined && `. Phần quá hạn ${vnd(data.tien)} đ`}
    </p>
  );
}

export function KhachQuay({
  h,
  o,
  chon,
  bo,
  them,
  thuNo,
  lai,
}: {
  h: HoaDon;
  o: RefObject<HTMLInputElement | null>;
  chon: (k: DongKhach) => void;
  bo: () => void;
  them: (ten: string) => void;
  thuNo: (k: Khach) => void;
  /** Vừa thu nợ, sửa phiếu của khách trong hộp mở từ tên khách: lấy lại số nợ. */
  lai: (k: Khach) => void;
}) {
  const co = useCo();
  const { no_canh_bao_ngay } = useToi().thiet_lap;
  const k = h.khach;
  if (!k)
    return h.doi ? (
      <p style={{ margin: 0 }}>
        <b>Khách lẻ</b> <span className="mo">theo hóa đơn cũ</span>
      </p>
    ) : (
      <GoiY<DongKhach>
        goiY="Khách lẻ. Tìm khách (F4)"
        o={o}
        url={(q) => `/api/doi-tac?${thamSo({ loai: 'khach', q, co: 10 })}`}
        chon={chon}
        ve={(r) => (
          <span>
            <b>{r.ten}</b>
            <br />
            <span className="mo nho">
              {r.sdt || 'Chưa có số điện thoại'}
              {r.no > 0 && ` · Nợ ${vnd(r.no)}`}
            </span>
          </span>
        )}
        them={co('khach.sua') ? them : undefined}
      />
    );
  return (
    <>
      <div className="hang-nut" style={{ flexWrap: 'nowrap' }}>
        <div>
          <LamMoiCtx.Provider value={() => lai(k)}>
            <b>
              <NoiKhachQuay id={k.id} ten={k.ten} />
            </b>
          </LamMoiCtx.Provider>
          <div className="mo nho">
            {k.sdt}
            {k.no !== 0 && (
              <>
                {k.sdt && ' · '}
                <span className={k.no > 0 ? 'am' : ''}>
                  {k.no > 0 ? 'Đang nợ' : 'Trả trước'} {vnd(Math.abs(k.no))}
                </span>
              </>
            )}
            {k.nhom && ` · ${k.nhom}`}
            {!!k.diem && ` · ${vnd(k.diem)} điểm`}
          </div>
        </div>
        <span className="day hang-nut" style={{ flexWrap: 'nowrap' }}>
          {k.no > 0 && co('khach.no') && !h.thayCho && !h.doi && (
            <button type="button" className="nut" onClick={() => thuNo(k)}>
              <HandCoins size={16} />
              Thu nợ
            </button>
          )}
          <button type="button" className="nut trong" aria-label="Bỏ chọn khách" disabled={!!h.don || !!h.doi} onClick={bo}>
            <X size={16} />
          </button>
        </span>
      </div>
      {no_canh_bao_ngay > 0 && k.no > 0 && <NoQuaHan key={`${k.id} ${k.no}`} id={k.id} />}
      {k.sdt && <DongYZalo key={`${k.id} ${k.sdt}`} id={k.id} gon />}
    </>
  );
}
