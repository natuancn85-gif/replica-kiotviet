// Chi tiết một phiếu thu, phiếu chi, hiện ở trang Sổ quỹ và ở hộp mở từ khách, nhà cung cấp, hóa đơn, nhân viên.
import { Printer } from 'lucide-react';
import { Fragment, type ReactNode, useState } from 'react';
import type { PhieuQuyDayDu, PhieuQuyXem } from '../../../shared/kieu.ts';
import { DOI_TUONG, gio, gui, LOAI_QUY, ngayCua, PHUONG_THUC, thamSo, useTai, vnd } from '../api.ts';
import { inPhieuQuy } from '../in-quy.ts';
import { bao, type Cot, Hop, LamMoiCtx, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { chuLech } from './Ca.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { DaVe, NoiPhieu } from './ChiTietPhieu.tsx';
import { LinkNoi, NoiLoaiQuy, NoiNguoi, NoiNguoiQuy, NoiQuy, NoiSua, NoiTkQuy, NoiVoucher } from './Noi.tsx';

/** Tên loại hiện ra: phiếu lập tay lấy tên loại tự đặt, phiếu máy ghi thì thêm loại chi nếu có. */
export const tenLoai = (r: PhieuQuyXem) =>
  r.loai === 'khac' ? (r.loai_thu_chi ?? LOAI_QUY.khac) : [LOAI_QUY[r.loai] ?? r.loai, r.loai_thu_chi].filter(Boolean).join(': ');

/** Như `tenLoai`, bấm vào thấy mọi phiếu cùng loại. Phiếu máy ghi có thêm loại chi thì mỗi tên một chỗ bấm. */
export function NoiTenLoai({ r }: { r: Pick<PhieuQuyXem, 'loai' | 'loai_thu_chi' | 'loai_thu_chi_id'> }) {
  const tu = r.loai_thu_chi && r.loai_thu_chi_id && <NoiLoaiQuy loai={`tu:${r.loai_thu_chi_id}`} ten={r.loai_thu_chi} />;
  if (r.loai === 'khac') return tu || <NoiLoaiQuy loai="khac" ten={LOAI_QUY.khac} />;
  return (
    <>
      <NoiLoaiQuy loai={r.loai} ten={LOAI_QUY[r.loai] ?? r.loai} />
      {tu && <>: {tu}</>}
    </>
  );
}
export const NguoiNopNhan = ({ r, ten = r.nguoi }: { r: Pick<PhieuQuyXem, 'nguoi' | 'nhom_nguoi' | 'ma_nguoi' | 'nguoi_nop_id'>; ten?: string }) =>
  ten && <NoiNguoiQuy loai={r.nhom_nguoi} ma={r.ma_nguoi} nop={r.nguoi_nop_id} ten={ten} />;

/**
 * Các cột đầu của bảng phiếu thu chi, dùng cho mọi nơi có danh sách phiếu. `noi`: bảng con, mã, người, loại, tài khoản là ô bấm; ở trang Sổ quỹ
 * thì bấm vào đâu trên dòng cũng là mở phiếu.
 */
export const cotQuy = (noi = false): Cot<PhieuQuyXem>[] => [
  {
    ten: 'Mã phiếu',
    sap: 'ma',
    ve: (r) => (
      <>
        {noi ? <NoiQuy id={r.id} ma={r.ma} /> : r.ma} {r.da_huy && <span className="the do">Đã hủy</span>}
        {r.dao_cua_id && <span className="the vang">Phiếu hủy</span>}
      </>
    ),
    csv: (r) => r.ma,
  },
  { ten: 'Thời gian', sap: 'thoi_gian', ve: (r) => gio(r.thoi_gian) },
  { ten: 'Loại thu chi', ve: (r) => (noi ? <NoiTenLoai r={r} /> : tenLoai(r)), csv: tenLoai },
  { ten: 'Người nộp, nhận', an: noi, ve: (r) => (noi ? <NguoiNopNhan r={r} /> : r.nguoi), csv: (r) => r.nguoi },
  { ten: 'Nội dung', ve: (r) => (noi ? <CauCoMa cau={r.dien_giai} /> : r.dien_giai), csv: (r) => r.dien_giai },
  { ten: 'Tên tài khoản', ve: (r) => (noi ? <NoiTkQuy id={r.tai_khoan_id} ten={r.tai_khoan} /> : r.tai_khoan), csv: (r) => r.tai_khoan },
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
];

export function HopQuy({ id, ma, dong, daDoi }: { id: string; ma: string; dong: () => void; daDoi: () => void }) {
  return (
    <Hop rong ten={`Phiếu thu chi ${ma}`} dong={dong}>
      <ChiTietQuy id={id} lai={daDoi} />
    </Hop>
  );
}

/** Phiếu máy ghi theo việc khác thì hủy ở nơi sinh ra nó. */
const NOI_HUY: Record<string, string> = {
  sua_chua: 'Muốn hủy phiếu này thì mở phiếu sửa chữa ở trên rồi bấm Mở lại phiếu.',
  ban_voucher: 'Muốn hủy phiếu này thì mở màn Voucher và hủy voucher đã bán.',
};
const cauHuy = (p: PhieuQuyDayDu) =>
  [
    `Hủy phiếu ${p.ma}, ${vnd(p.so_tien)} đ? Hệ thống ghi một phiếu ngược lại vào hôm nay.`,
    ['thu_no', 'tra_no'].includes(p.loai) && 'Công nợ trở lại như trước, kể cả phần chiết khấu đi cùng phiếu.',
    p.loai === 'chuyen_quy' && 'Phiếu kia của lần chuyển quỹ này cũng bị hủy theo.',
    p.loai === 'lech_ca' && 'Ca đó lại hiện là lệch mà chưa ghi sổ.',
  ]
    .filter(Boolean)
    .join(' ');

/** Màn Kết ca, đúng người giữ ca và đúng ngày kết. Ca chưa kết thì ở các ca đang mở. */
const duongCa = (a: { nguoi_dung_id: string; ket_luc: string | null }) =>
  `/ket-ca?${thamSo({ nguoi: a.nguoi_dung_id, ...(a.ket_luc ? { ngay: ngayCua(a.ket_luc) } : { trang_thai: 'dang_mo' }) })}`;
/** Phiếu này sinh ra từ việc gì, và nối với phiếu nào. */
function noiCua(p: PhieuQuyDayDu, xemLuong: boolean): [string, ReactNode][] {
  const { sua_chua: s, bang_luong: b, ca, trong_ca: trong, huy_cua: cua, huy_boi: boi } = p.noi;
  const [thang, nam] = b?.ky.split('/') ?? [];
  return [
    ['Chứng từ', p.ma_chung_tu && p.chung_tu_id && <NoiPhieu id={p.chung_tu_id} ma={p.ma_chung_tu} />],
    ['Phiếu sửa chữa', s && <NoiSua id={s.id} ma={s.ma} />],
    ['Bảng lương', b && (xemLuong ? <LinkNoi toi={`/nhan-vien/luong?thang=${nam}-${thang}`}>Tháng {b.ky}</LinkNoi> : `Tháng ${b.ky}`)],
    [
      'Voucher đã bán',
      p.noi.voucher.length > 0 &&
        p.noi.voucher.map((v, i) => (
          <Fragment key={v.ma}>
            {i > 0 && ', '}
            <NoiVoucher ma={v.ma} />
          </Fragment>
        )),
    ],
    [
      'Tiền về ngân hàng',
      p.noi.da_ve !== null && (
        <>
          <DaVe q={{ so_tien: p.so_tien, da_ve: p.noi.da_ve }} />
          {p.noi.tien_ve.map((v) => (
            <div key={v.id}>
              <LinkNoi toi={`/tien-chuyen-khoan/tien-ve?q=${v.so_tien}`}>
                {vnd(v.so_tien)} đ, {gio(v.luc)}
              </LinkNoi>
            </div>
          ))}
        </>
      ),
    ],
    [
      'Kết ca',
      ca && (
        <LinkNoi toi={duongCa(ca)}>
          Ca của {ca.nguoi}, kết lúc {gio(ca.ket_luc)}, {chuLech(ca.lech ?? 0).toLowerCase()} đ
        </LinkNoi>
      ),
    ],
    [
      'Tiền nằm trong ca',
      trong && (
        <LinkNoi toi={duongCa(trong)}>
          Ca của {trong.nguoi}, mở lúc {gio(trong.mo_luc)}, {trong.ket_luc ? `kết lúc ${gio(trong.ket_luc)}` : 'chưa kết'}
        </LinkNoi>
      ),
    ],
    [
      'Phiếu kia của lần chuyển',
      p.cap && (
        <>
          <NoiQuy id={p.cap.id} ma={p.cap.ma} />, <NoiTkQuy id={p.cap.tai_khoan_id} ten={p.cap.tai_khoan} />
        </>
      ),
    ],
    ['Phiếu này hủy', cua && <NoiQuy id={cua.id} ma={cua.ma} />],
    ['Đã bị hủy ở', boi && <NoiQuy id={boi.id} ma={boi.ma} />],
  ];
}

export function ChiTietQuy({ id, lai }: { id: string; lai: () => void }) {
  const co = useCo();
  const toi = useToi();
  const l = useLenh();
  const [hoi, datHoi] = useState(false);
  // Chi tiết đọc riêng từng phiếu, vì số điện thoại khách chỉ hiện đủ khi mở từng người.
  const { data: p, loi, lai: nap } = useTai<PhieuQuyDayDu>(`/api/so-quy/${id}`);
  if (loi) return <p className="loi">{loi}</p>;
  if (!p) return <p className="mo">Đang tải</p>;
  const thu = p.chieu === 'thu';
  const nguoi = [p.ma_nguoi, p.nguoi].filter(Boolean).join(' ');
  const o: [string, ReactNode][] = [
    ['Số tiền', `${thu ? 'Thu' : 'Chi'} ${vnd(p.so_tien)} đ`],
    ['Nội dung', p.dien_giai && <CauCoMa cau={p.dien_giai} />],
    ['Người tạo', <NoiNguoi key="tao" ten={p.nguoi_tao} />],
    [thu ? 'Nhân viên thu' : 'Nhân viên chi', <NoiNguoi key="lam" ten={p.nguoi_lam} />],
    ['Phương thức', PHUONG_THUC[p.phuong_thuc]],
    ['Tài khoản', <NoiTkQuy key="tk" id={p.tai_khoan_id} ten={[p.tai_khoan, p.so_tai_khoan].filter(Boolean).join(' ')} />],
    ['Loại thu chi', <NoiTenLoai key="loai" r={p} />],
    ['Tính vào kết quả kinh doanh', p.hach_toan ? 'Có' : 'Không'],
    ['Đối tượng', DOI_TUONG[p.nhom_nguoi]],
    [thu ? 'Người nộp' : 'Người nhận', nguoi && <NguoiNopNhan r={p} ten={nguoi} />],
    ['Điện thoại', p.sdt_nguoi],
    ['Địa chỉ', p.dia_chi_nguoi],
    ...noiCua(p, co('luong.xem')),
    ['Ghi chú', p.ghi_chu && <CauCoMa cau={p.ghi_chu} />],
  ];
  const conHuy = co('quy.lap') && !p.chung_tu_id && !p.da_huy && !p.dao_cua_id;
  return (
    <LamMoiCtx.Provider value={() => (nap(), lai())}>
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
      {conHuy && NOI_HUY[p.loai] && (
        <p className="mo" style={{ margin: '10px 0 0' }}>
          {NOI_HUY[p.loai]}
        </p>
      )}
      <div className="hang-nut" style={{ marginTop: 12 }}>
        <button type="button" className="nut" disabled={l.dang} onClick={() => l.chay(() => inPhieuQuy(p.id, toi.thiet_lap))}>
          <Printer size={16} />
          In
        </button>
        {conHuy && p.duoc_huy && !NOI_HUY[p.loai] && (
          <button type="button" className="nut nguy" onClick={() => datHoi(true)}>
            Hủy phiếu
          </button>
        )}
      </div>
      {hoi && (
        <XacNhan
          cau={cauHuy(p)}
          nut="Hủy phiếu"
          dong={() => datHoi(false)}
          lam={async () => (await gui(`/api/so-quy/${p.id}/huy`), bao('Đã hủy phiếu'), nap(), lai())}
        />
      )}
    </LamMoiCtx.Provider>
  );
}
