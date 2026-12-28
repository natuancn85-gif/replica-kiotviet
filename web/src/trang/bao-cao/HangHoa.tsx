// Báo cáo hàng hóa: giá trị kho, xuất nhập tồn theo loại phiếu, xuất hủy, và ai mua, ai bán, ai cung cấp từng hàng.
import { type ReactNode, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { type DongGiaTriKho, type DongKhoChiTiet, type DongXuatHuy, LOAI_NHAP, LOAI_XUAT } from '../../../../shared/kieu.ts';
import { ngayVN, soLe, vnd } from '../../api.ts';
import { Bang, type Cot, O, useCo } from '../../ui.tsx';
import { NoiNhomHang } from '../Noi.tsx';
import { type CoO, cotMaHang, cotTenHang, luong, type PKy, tien } from './chung.tsx';
import { LOC_HANG, type TenO, useLoc } from './LocBaoCao.tsx';
import { MoKho, MoPhieuKy } from './nguon.tsx';
import { HangBan, HangNhap } from './TheoNguoi.tsx';

type Loc = Record<string, unknown>;
type Xem = 'gia-tri' | 'chi-tiet' | 'xuat-huy' | 'nhan-vien' | 'khach' | 'ncc';
const XEM: [Xem, string][] = [
  ['gia-tri', 'Giá trị kho'],
  ['chi-tiet', 'Xuất nhập tồn chi tiết'],
  ['xuat-huy', 'Xuất hủy'],
  ['nhan-vien', 'Nhân viên theo hàng bán'],
  ['khach', 'Khách theo hàng bán'],
  ['ncc', 'Nhà cung cấp theo hàng nhập'],
];
/** Kho chỉ có hàng hóa, không có dịch vụ và combo, nên bỏ ô Loại hàng. */
const HANG_KHO = LOC_HANG.filter((o) => o !== 'loai_hang');
const LOC: Record<Xem, TenO[]> = {
  'gia-tri': [...HANG_KHO, 'bang_gia', 'gop'],
  'chi-tiet': [...HANG_KHO, 'gop'],
  'xuat-huy': ['loai_xuat', ...HANG_KHO, 'nguoi_tao', 'gop'],
  'nhan-vien': [...LOC_HANG, 'nguoi_ban', 'bang_gia', 'kieu_ban', 'kenh', 'gop'],
  khach: [...LOC_HANG, 'khach', 'nhom_khach', 'bang_gia', 'kieu_ban', 'kenh', 'gop'],
  ncc: [...HANG_KHO, 'nhom_ncc', 'q_dt', 'gop'],
};

export function HangHoa({ ky }: PKy) {
  const co = useCo();
  const san = useSearchParams()[0].get('xem');
  const [xem, dat] = useState<Xem>(XEM.find(([k]) => k === san)?.[0] ?? 'gia-tri');
  const { loc, khung } = useLoc({ o: LOC[xem], ky, chiLayGia: xem === 'gia-tri' });
  const l = { tu: ky[0], den: ky[1], ...loc };
  const ds = XEM.filter(([k]) => k !== 'ncc' || co('gia_von.xem', 'nhap.tao'));
  return (
    <>
      <div className="o-bao-cao khong-in">
        <O ten="Mối quan tâm">
          <select value={xem} onChange={(e) => dat(e.target.value as Xem)}>
            {ds.map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
      </div>
      {khung}
      {xem === 'gia-tri' ? (
        <GiaTriKho loc={loc} den={ky[1]} />
      ) : xem === 'chi-tiet' ? (
        <KhoChiTiet loc={l} />
      ) : xem === 'xuat-huy' ? (
        <XuatHuy loc={l} />
      ) : xem === 'ncc' ? (
        <HangNhap loc={l} />
      ) : (
        <HangBan theo={xem === 'khach' ? 'khach' : 'nhan_vien'} loc={l} />
      )}
    </>
  );
}

/** Số trong cơ sở dữ liệu có nhiều số lẻ; file xuất ra ghi số chứ không ghi chữ. */
const tienKho = <K extends string>(ten: string, k: K, o: Partial<Cot<CoO<K>>> = {}): Cot<CoO<K>> => ({
  ...tien(ten, k),
  csv: (r) => Number(r[k]),
  ...o,
});
const MA_TEN: Cot<{ ma: string; ten: string; don_vi: string }>[] = [cotMaHang(), cotTenHang({ sap: 'ten' }), { ten: 'Đơn vị', ve: (r) => r.don_vi }];

function GiaTriKho({ loc, den }: { loc: Loc; den: string }) {
  const von = useCo()('gia_von.xem');
  const hienTai = den >= ngayVN();
  return (
    <>
      <p className="mo">
        {hienTai ? 'Tồn kho lúc này. ' : `Tồn kho tới hết ngày ${den.split('-').reverse().join('/')}, tính lùi từ thẻ kho. `}
        Báo cáo này chỉ dùng ô Đến ngày. Giá bán luôn là giá hiện nay.
      </p>
      <Bang<DongGiaTriKho>
        url="/api/bao-cao/gia-tri-kho"
        loc={{ ...loc, den: hienTai ? '' : den }}
        file="gia-tri-kho"
        rong="Kho chưa có hàng nào"
        cot={[
          ...MA_TEN,
          { ten: 'Nhóm hàng', an: true, ve: (r) => <NoiNhomHang id={r.nhom_id} ten={r.nhom} />, csv: (r) => r.nhom },
          { ...luong('Tồn', 'so_luong'), sap: 'so_luong' },
          ...(von ? [{ ten: 'Giá vốn', so: true, ve: (r: DongGiaTriKho) => (r.gia_von ? vnd(r.gia_von) : ''), csv: (r: DongGiaTriKho) => Number(r.gia_von) }, tienKho('Giá trị kho', 'gt_kho', { sap: 'gt_kho' })] : []), // biome-ignore format: gọn
          { ten: 'Giá bán', so: true, ve: (r) => (r.gia_ban === null ? 'Nhiều giá' : vnd(r.gia_ban)), csv: (r) => r.gia_ban },
          tienKho('Giá trị theo giá bán', 'tien_ban', { sap: 'tien_ban' }),
        ]}
      />
    </>
  );
}

const TEN_KHO: Record<(typeof LOAI_NHAP | typeof LOAI_XUAT)[number], string> = {
  nhap: 'Nhập hàng',
  khach_tra: 'Khách trả',
  chuyen_den: 'Chuyển đến',
  kiem_thua: 'Kiểm kho thừa',
  san_xuat_vao: 'Sản xuất ra',
  huy_vao: 'Hủy phiếu, cộng lại',
  khai_dau: 'Khai tồn đầu',
  ban: 'Bán hàng',
  tra_nhap: 'Trả hàng nhập',
  chuyen_di: 'Chuyển đi',
  xuat_huy: 'Xuất hủy',
  xuat_dung: 'Xuất dùng nội bộ',
  kiem_thieu: 'Kiểm kho thiếu',
  san_xuat_ra: 'Đem sản xuất',
  huy_ra: 'Hủy phiếu, trừ lại',
};
/** Các ô hay dùng hiện sẵn, còn lại bật ở Chọn cột. File xuất ra có đủ. */
const HAY_DUNG = new Set<string>(['nhap', 'khach_tra', 'chuyen_den', 'ban', 'tra_nhap', 'chuyen_di', 'xuat_huy']);

function KhoChiTiet({ loc }: { loc: Loc }) {
  const von = useCo()('gia_von.xem');
  const mo = (o: (typeof LOAI_NHAP | typeof LOAI_XUAT)[number] | '', chu: ReactNode, co: boolean, r?: DongKhoChiTiet) => (
    <MoKho
      o={o}
      ra={LOAI_XUAT.some((k) => k === o)}
      chu={chu}
      co={co}
      mon={!!r && !loc.gop}
      ten={[o ? TEN_KHO[o] : 'Thẻ kho', r?.ten].filter(Boolean).join(' ')}
      loc={{ ...loc, ...(r && { hang: r.id }) }}
      tren={
        o || !r
          ? undefined
          : [
              ['Tồn đầu kỳ', soLe(r.dau)],
              ['Tồn cuối kỳ', soLe(r.cuoi)],
            ]
      }
    />
  );
  const o = (k: (typeof LOAI_NHAP | typeof LOAI_XUAT)[number], dau: string): Cot<DongKhoChiTiet>[] => [
    {
      ...luong(`${dau}${TEN_KHO[k]}`, k),
      sap: k,
      an: !HAY_DUNG.has(k),
      ve: (r) => mo(k, soLe(r[k]), !!Number(r[k]), r),
      tong: (t) => mo(k, soLe(t[k]), !!Number(t[k])),
    },
    ...(von ? [tienKho(`Giá trị ${TEN_KHO[k].toLowerCase()}`, `gt_${k}`, { an: true })] : []),
  ];
  return (
    <>
      <p className="mo">
        Tồn đầu cộng các cột có dấu + trừ các cột có dấu − thì ra tồn cuối. Còn các cột khác và cột giá trị ở Chọn cột, file xuất ra có đủ.
      </p>
      <Bang<DongKhoChiTiet>
        url="/api/bao-cao/kho-chi-tiet"
        loc={loc}
        file="xuat-nhap-ton-chi-tiet"
        rong="Không có số liệu trong kỳ"
        cot={[
          ...MA_TEN,
          { ...luong('Tồn đầu', 'dau'), sap: 'dau' },
          ...(von ? [tienKho('Giá trị đầu', 'gt_dau', { an: true })] : []),
          ...LOAI_NHAP.flatMap((k) => o(k, '+ ')),
          ...LOAI_XUAT.flatMap((k) => o(k, '− ')),
          ...(von ? [tienKho('Chênh giá vốn do bán lúc kho âm', 'gt_dieu_chinh', { an: true })] : []),
          {
            ...luong('Tồn cuối', 'cuoi'),
            sap: 'cuoi',
            ve: (r: DongKhoChiTiet) =>
              mo(
                '',
                soLe(r.cuoi),
                [...LOAI_NHAP, ...LOAI_XUAT].some((k) => Number(r[k])),
                r,
              ),
          },
          ...(von ? [tienKho('Giá trị cuối', 'gt_cuoi')] : []),
        ]}
      />
    </>
  );
}

function XuatHuy({ loc }: { loc: Loc }) {
  const von = useCo()('gia_von.xem');
  const rieng = loc.loai_xuat === 'noi_bo' ? 'XN' : loc.loai_xuat === 'huy' ? 'XH' : null;
  const mo = (loai: 'XH' | 'XN', r: DongXuatHuy, chu: ReactNode, so: number) => (
    <MoPhieuKy loai={loai} chu={chu} co={!!so} loc={{ ...loc, loai_xuat: '', hang: r.id }} them={`có ${r.ten}`} />
  );
  return (
    <Bang<DongXuatHuy>
      url="/api/bao-cao/xuat-huy"
      loc={loc}
      file="xuat-huy"
      rong="Không xuất hủy, xuất dùng hàng nào trong kỳ"
      cot={[
        ...MA_TEN,
        // Xuất hủy và xuất dùng là hai loại phiếu, nên chỉ mở danh sách khi đang xem riêng một loại; xem chung thì bấm ở hai cột số lượng.
        {
          ten: 'Số phiếu',
          so: true,
          ve: (r) => (rieng ? mo(rieng, r, r.so_phieu, r.so_phieu) : r.so_phieu),
          csv: (r) => r.so_phieu,
          tong: (t) => t.so_phieu,
        },
        ...(loc.loai_xuat === 'noi_bo'
          ? []
          : [{ ...luong('Xuất hủy', 'huy'), sap: 'huy', ve: (r: DongXuatHuy) => mo('XH', r, soLe(r.huy), Number(r.huy)) }]),
        ...(von && loc.loai_xuat !== 'noi_bo' ? [tienKho('Giá trị hủy', 'gt_huy', { sap: 'gt_huy' })] : []),
        ...(loc.loai_xuat === 'huy'
          ? []
          : [{ ...luong('Xuất dùng nội bộ', 'dung'), sap: 'dung', ve: (r: DongXuatHuy) => mo('XN', r, soLe(r.dung), Number(r.dung)) }]),
        ...(von && loc.loai_xuat !== 'huy' ? [tienKho('Giá trị dùng', 'gt_dung', { sap: 'gt_dung' })] : []),
      ]}
    />
  );
}
