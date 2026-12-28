// Báo cáo bán hàng: doanh thu theo nhiều cách chia, giảm giá hóa đơn, trả hàng.
import { useState } from 'react';
import type { DongTong, PhieuBaoCao, SoBanKy } from '../../../../shared/kieu.ts';
import { phanTramCua } from '../../../../shared/tinh.ts';
import { soLe, thamSo, useTai, vnd } from '../../api.ts';
import { Bang, type Cot, O, useCo } from '../../ui.tsx';
import { BangTinh, CotDung, cotMaHang, cotNguoi, kyCua, lapMoc, luong, type PKy, TheSo, tien } from './chung.tsx';
import { LOC_HANG, type TenO, useLoc } from './LocBaoCao.tsx';
import { cotPhieu } from './phieu-ban.tsx';

/** Mã chỉ có khi xem theo hàng hóa, theo khách. */
interface DongBan extends SoBanKy {
  id?: string;
  ten: string;
  ma?: string;
  so_luong: string | null;
}
const XEM: Record<string, string> = {
  ngay: 'Ngày',
  thang: 'Tháng',
  hang: 'Hàng hóa',
  nhom: 'Nhóm hàng',
  nhan_vien: 'Nhân viên',
  khach: 'Khách hàng',
  kenh: 'Kênh bán',
  chi_nhanh: 'Chi nhánh',
  giam_gia: 'Giảm giá hóa đơn',
  tra_hang: 'Trả hàng',
};
/** Các ô lọc đi theo cả phiếu, dùng được cho mọi cách xem. */
const LOC_PHIEU: TenO[] = ['bang_gia', 'kieu_ban', 'kenh', 'nguoi_ban', 'nhom_khach'];

export function BanHang({ ky }: PKy) {
  const [theo, dat] = useState('ngay');
  const theoPhieu = theo === 'giam_gia' || theo === 'tra_hang';
  const { loc, khung } = useLoc({
    o: [...LOC_PHIEU, ...(theoPhieu ? [] : LOC_HANG), ...(theo === 'hang' ? (['gop'] as const) : [])],
    ky,
    chiBan: theo === 'giam_gia',
  });
  const l = { tu: ky[0], den: ky[1], ...loc };
  return (
    <>
      <div className="o-bao-cao khong-in">
        <O ten="Xem theo">
          <select value={theo} onChange={(e) => dat(e.target.value)}>
            {Object.entries(XEM).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
      </div>
      {khung}
      {theo === 'giam_gia' ? <GiamGia loc={l} /> : theo === 'tra_hang' ? <TraHang loc={l} /> : <DoanhThu theo={theo} loc={l} />}
    </>
  );
}

type Loc = Record<string, unknown>;
function DoanhThu({ theo, loc }: { theo: string; loc: Loc }) {
  const von = useCo()('gia_von.xem');
  const dai = theo === 'hang' || theo === 'khach';
  const goc = `/api/bao-cao/ban-hang?${thamSo({ ...loc, theo })}`;
  const { data, loi, cu, url } = useTai<{ dong: DongBan[]; tong: DongTong }>(dai ? null : goc);
  const thoi = theo === 'ngay' || theo === 'thang';
  const cot: Cot<DongBan>[] = [
    ...(theo === 'hang' ? [cotMaHang()] : []),
    theo === 'khach'
      ? cotNguoi(XEM.khach!, 'khach', (r) => r)
      : { ten: XEM[theo]!, ve: (r) => (thoi && r.ten ? r.ten.split('-').reverse().join('/') : r.ten) },
    ...(theo === 'khach' ? [{ ten: 'Mã khách', an: true, ve: (r: DongBan) => r.ma }] : []),
    ...(theo === 'hang' || theo === 'nhom' ? [luong('Số lượng', 'so_luong')] : []),
    { ten: 'Hóa đơn', so: true, ve: (r) => r.so_hoa_don, tong: (t) => t.so_hoa_don },
    tien('Tiền bán', 'tien_ban'),
    tien('Tiền trả lại', 'tien_tra'),
    tien('Doanh thu', 'doanh_thu'),
    ...(von ? [tien('Giá vốn', 'gia_von'), tien('Lợi nhuận', 'loi_nhuan')] : []),
  ];
  if (dai)
    return (
      // Có thể tới hàng nghìn dòng nên chia trang ở máy chủ.
      <Bang<DongBan>
        key={theo}
        url="/api/bao-cao/ban-hang"
        loc={{ ...loc, theo }}
        rong="Không có số liệu trong kỳ"
        file={`ban-hang-theo-${theo}`}
        cot={cot}
      />
    );
  const dung = url?.includes(`theo=${theo}`) ? data : undefined;
  return (
    <>
      {dung && thoi && dung.dong.length > 1 && (
        <section className={`khoi ${cu ? 'so-cu' : ''}`}>
          <h2>Doanh thu</h2>
          <CotDung
            ds={
              theo === 'ngay'
                ? lapMoc(
                    dung.dong.map((r) => ({ moc: r.ten, doanh_thu: r.doanh_thu })),
                    ...kyCua(url),
                  )
                : dung.dong.map((r) => ({ nhan: r.ten.split('-').reverse().join('/'), gt: r.doanh_thu }))
            }
          />
        </section>
      )}
      <BangTinh cot={cot} d={dung} loi={loi} cu={cu} file={`ban-hang-theo-${theo}`} />
    </>
  );
}

interface TongPhieu {
  so_phieu: number;
  tien_hang: number;
  giam_gia: number;
  phu_phi: number;
  thu_khac_hoan: number;
  tong: number;
}
const useTongPhieu = (loc: Loc) => {
  const r = useTai<{ tong: TongPhieu; tat_ca: TongPhieu }>(`/api/bao-cao/phieu-ban?${thamSo({ ...loc, co: 1 })}`);
  return r.cu ? undefined : r.data;
};

function GiamGia({ loc: goc }: { loc: Loc }) {
  const loc = { ...goc, loai: 'HD', giam: 1 };
  const d = useTongPhieu(loc);
  const tyLe = (t: TongPhieu) => `${soLe(phanTramCua(t.giam_gia, t.tien_hang, 1))}%`;
  return (
    <>
      {d && (
        <TheSo
          ds={[
            ['Hóa đơn có giảm giá', `${vnd(d.tong.so_phieu)} trong ${vnd(d.tat_ca.so_phieu)}`],
            ['Tổng giảm giá', vnd(d.tong.giam_gia)],
            ['Tỷ lệ giảm trên hóa đơn có giảm', tyLe(d.tong)],
            ['Tỷ lệ giảm trên mọi hóa đơn', tyLe(d.tat_ca)],
          ]}
        />
      )}
      <p className="mo">Tính phần giảm chung cho cả hóa đơn, gồm cả voucher và điểm. Giảm riêng ở từng dòng hàng có cột riêng trong Chọn cột.</p>
      <Bang<PhieuBaoCao>
        url="/api/bao-cao/phieu-ban"
        loc={loc}
        file="giam-gia-hoa-don"
        rong="Không có hóa đơn nào giảm giá trong kỳ"
        cot={cotPhieu('HD', true)}
      />
    </>
  );
}

function TraHang({ loc: goc }: { loc: Loc }) {
  const loc = { ...goc, loai: 'TH' };
  const d = useTongPhieu(loc);
  return (
    <>
      {d && (
        <TheSo
          ds={[
            ['Số phiếu trả', vnd(d.tong.so_phieu)],
            ['Tiền hàng trả', vnd(d.tong.tien_hang)],
            ['Phí trả hàng', vnd(d.tong.phu_phi + d.tong.thu_khac_hoan)],
            ...(d.tong.thu_khac_hoan ? [['Thu khác hoàn lại', vnd(d.tong.thu_khac_hoan)] as [string, string]] : []),
            ['Tổng tiền trả', vnd(d.tong.tong)],
          ]}
        />
      )}
      <p className="mo">Bảng giá, phương thức bán, kênh bán lấy theo hóa đơn gốc. Trả nhanh không có hóa đơn gốc nên nằm ở mục Không xác định.</p>
      <Bang<PhieuBaoCao> url="/api/bao-cao/phieu-ban" loc={loc} file="tra-hang" rong="Không có phiếu trả hàng nào trong kỳ" cot={cotPhieu('TH')} />
    </>
  );
}
