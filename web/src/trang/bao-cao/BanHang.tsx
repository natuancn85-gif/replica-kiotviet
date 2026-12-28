// Báo cáo bán hàng: doanh thu theo nhiều cách chia, giảm giá hóa đơn, trả hàng.
import { type ReactNode, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { DongTong, PhieuBaoCao, SoBanKy } from '../../../../shared/kieu.ts';
import { phanTramCua } from '../../../../shared/tinh.ts';
import { cuoiThang, soLe, thamSo, useTai, vnd } from '../../api.ts';
import { Bang, type Cot, LamMoiCtx, O, useCo } from '../../ui.tsx';
import { LinkNoi, NoiDoiTac, NoiHang, NoiNguoi, NoiNhomHang } from '../Noi.tsx';
import { BangTinh, CotDung, cotMaHang, kyCua, lapMoc, luong, type PKy, TheSo, tien } from './chung.tsx';
import { LOC_HANG, type TenO, useLoc } from './LocBaoCao.tsx';
import { MoPhieuBan } from './nguon.tsx';
import { cotPhieu } from './phieu-ban.tsx';

/** Mã người đọc được chỉ có khi xem theo hàng hóa, theo khách. Xem theo ngày, tháng, kênh thì không có `id`. */
interface DongBan extends SoBanKy {
  id?: string | null;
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
  const san = useSearchParams()[0].get('theo') ?? '';
  const [theo, dat] = useState(Object.hasOwn(XEM, san) ? san : 'ngay');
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
/** Ô lọc để ra đúng các phiếu của một dòng. Dòng chi nhánh thì không có, vì phiếu của chi nhánh khác phải sang chi nhánh đó mới mở được. */
const LOC_DONG: Record<string, (r: DongBan, l: Loc) => Loc> = {
  ngay: (r) => ({ tu: r.ten, den: r.ten }),
  // Tháng đầu, tháng cuối của kỳ có thể chỉ tính một phần.
  thang: (r, l) => ({ tu: [`${r.ten}-01`, String(l.tu)].sort()[1], den: [cuoiThang(r.ten), String(l.den)].sort()[0] }),
  hang: (r) => ({ hang: r.id }),
  nhom: (r) => ({ nhom_dung: r.id ?? 'trong' }),
  nhan_vien: (r) => ({ nguoi_ban: r.id }),
  khach: (r) => ({ khach: r.id }),
  kenh: (r) => ({ kenh: r.ten === 'Chưa ghi kênh' ? ':trong' : r.ten }),
};
const ngayViet = (s: string) => s.split('-').reverse().join('/');
/** Tên ở cột đầu: người, hàng, nhóm thì mở hồ sơ; ngày thì mở báo cáo cuối ngày, tháng thì mở từng ngày của tháng. */
const TEN_DONG: Record<string, (r: DongBan, l: Loc) => ReactNode> = {
  ngay: (r) => <LinkNoi toi={`/bao-cao/cuoi-ngay?${thamSo({ tu: r.ten, den: r.ten })}`}>{ngayViet(r.ten)}</LinkNoi>,
  thang: (r, l) => <LinkNoi toi={`/bao-cao/ban-hang?${thamSo({ theo: 'ngay', ...LOC_DONG.thang!(r, l) })}`}>{ngayViet(r.ten)}</LinkNoi>,
  hang: (r) => <NoiHang ma={r.ma} ten={r.ten} />,
  nhom: (r) => <NoiNhomHang id={r.id} ten={r.ten} />,
  nhan_vien: (r) => <NoiNguoi ten={r.ten} />,
  khach: (r) => <NoiDoiTac loai="khach" ma={r.ma} ten={r.ten} />,
};
/** Mở từ dòng nào thì hộp ghi tên dòng đó; ngày và tháng đã có trong khoảng ngày của hộp. */
const CUA_DONG: Record<string, string> = { hang: 'có bán', nhom: 'có hàng nhóm', nhan_vien: 'của', khach: 'của', kenh: 'kênh' };

function DoanhThu({ theo, loc }: { theo: string; loc: Loc }) {
  const von = useCo()('gia_von.xem');
  const dai = theo === 'hang' || theo === 'khach';
  const goc = `/api/bao-cao/ban-hang?${thamSo({ ...loc, theo })}`;
  const { data, loi, cu, url, lai } = useTai<{ dong: DongBan[]; tong: DongTong }>(dai ? null : goc);
  const thoi = theo === 'ngay' || theo === 'thang';
  const phieu = (loai: 'HD' | 'TH', r: DongBan, chu: ReactNode, so: number) =>
    LOC_DONG[theo] ? (
      <MoPhieuBan loai={loai} chu={chu} co={!!so} loc={{ ...loc, ...LOC_DONG[theo](r, loc) }} them={CUA_DONG[theo] && `${CUA_DONG[theo]} ${r.ten}`} />
    ) : (
      chu
    );
  const caKy = (loai: 'HD' | 'TH', chu: ReactNode, so: unknown) =>
    theo === 'chi_nhanh' ? chu : <MoPhieuBan loai={loai} chu={chu} co={!!so} loc={loc} />;
  const cot: Cot<DongBan>[] = [
    ...(theo === 'hang' ? [cotMaHang()] : []),
    { ten: XEM[theo]!, ve: (r) => TEN_DONG[theo]?.(r, loc) ?? r.ten, csv: (r) => (thoi ? ngayViet(r.ten) : r.ten) },
    ...(theo === 'khach' ? [{ ten: 'Mã khách', an: true, ve: (r: DongBan) => r.ma }] : []),
    ...(theo === 'hang' || theo === 'nhom' ? [luong('Số lượng', 'so_luong')] : []),
    {
      ten: 'Hóa đơn',
      so: true,
      ve: (r) => phieu('HD', r, r.so_hoa_don, r.so_hoa_don || r.tien_ban),
      csv: (r) => r.so_hoa_don,
      tong: (t) => caKy('HD', t.so_hoa_don, t.so_hoa_don),
    },
    tien('Tiền bán', 'tien_ban'),
    {
      ...tien('Tiền trả lại', 'tien_tra'),
      ve: (r) => phieu('TH', r, vnd(r.tien_tra), r.tien_tra),
      tong: (t) => caKy('TH', vnd(t.tien_tra), t.tien_tra),
    },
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
    <LamMoiCtx.Provider value={lai}>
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
    </LamMoiCtx.Provider>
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
