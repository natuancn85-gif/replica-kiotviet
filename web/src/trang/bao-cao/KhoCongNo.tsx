// Xuất nhập tồn gộp một cột nhập, một cột xuất; công nợ trong kỳ.
import { type ReactNode, useState } from 'react';
import type { DongTong } from '../../../../shared/kieu.ts';
import { soLe, vnd } from '../../api.ts';
import { Bang, type Cot, O, useCo } from '../../ui.tsx';
import { NoiDoiTac } from '../Noi.tsx';
import { type CoO, cotMaHang, cotNguoi, cotTenHang, luong, type PKy, tien } from './chung.tsx';
import { LOC_HANG, useLoc } from './LocBaoCao.tsx';
import { MoKho, MoNo } from './nguon.tsx';

interface DongKho {
  id: string;
  ma: string;
  ten: string;
  don_vi: string;
  dau: string;
  nhap: string;
  xuat: string;
  cuoi: string;
  gt_dau?: string;
  gt_nhap?: string;
  gt_xuat?: string;
  gt_cuoi?: string;
}
interface DongCongNo {
  id: string;
  ma: string;
  ten: string;
  dau: number;
  tang: number;
  giam: number;
  cuoi: number;
}

export function Kho({ ky }: PKy) {
  const von = useCo()('gia_von.xem');
  const { loc, khung } = useLoc({ o: [...LOC_HANG.filter((o) => o !== 'loai_hang'), 'gop'], ky });
  const c = <K extends string>(ten: string, k: K, sl = false): Cot<CoO<K>> => ({
    ...(sl ? luong(ten, k) : tien(ten, k)),
    csv: (r) => Number(r[k]),
  });
  const l = { tu: ky[0], den: ky[1], ...loc };
  const mo = (o: 'vao' | 'ra' | '', ten: string, chu: ReactNode, co: boolean, r?: DongKho) => (
    <MoKho
      o={o}
      ra={o === 'ra'}
      chu={chu}
      co={co}
      mon={!!r && !l.gop}
      ten={r ? `${ten} ${r.ten}` : ten}
      loc={{ ...l, ...(r && { hang: r.id }) }}
      tren={
        o || !r
          ? undefined
          : [
              ['Tồn đầu kỳ', soLe(r.dau)],
              ['Nhập', soLe(r.nhap)],
              ['Xuất', soLe(r.xuat)],
              ['Tồn cuối kỳ', soLe(r.cuoi)],
            ]
      }
    />
  );
  /** Bấm số nhập, số xuất thì thấy từng dòng thẻ kho của kỳ; bấm tồn cuối thì thấy mọi dòng, dòng trên cùng là tồn mới nhất. */
  const so = (ten: string, k: 'nhap' | 'xuat', o: 'vao' | 'ra'): Cot<DongKho> => ({
    ten,
    so: true,
    ve: (r) => mo(o, `${ten} kho`, soLe(r[k]), !!Number(r[k]), r),
    csv: (r) => Number(r[k]),
    tong: (t: DongTong) => mo(o, `${ten} kho`, soLe(t[k]), !!Number(t[k])),
  });
  return (
    <>
      {khung}
      <Bang<DongKho>
        url="/api/bao-cao/kho"
        loc={l}
        file="xuat-nhap-ton"
        rong="Không có số liệu trong kỳ"
        cot={[
          cotMaHang(),
          cotTenHang(),
          { ten: 'Đơn vị', ve: (r) => r.don_vi },
          c('Tồn đầu', 'dau', true),
          ...(von ? [c('Giá trị đầu', 'gt_dau')] : []),
          so('Nhập', 'nhap', 'vao'),
          ...(von ? [c('Giá trị nhập', 'gt_nhap')] : []),
          so('Xuất', 'xuat', 'ra'),
          ...(von ? [c('Giá trị xuất', 'gt_xuat')] : []),
          { ...c('Tồn cuối', 'cuoi', true), ve: (r) => mo('', 'Thẻ kho', soLe(r.cuoi), !!(Number(r.nhap) || Number(r.xuat)), r) },
          ...(von ? [c('Giá trị cuối', 'gt_cuoi')] : []),
        ]}
      />
    </>
  );
}
export function CongNo({ ky }: PKy) {
  const [loai, dat] = useState('khach');
  const { loc, khung } = useLoc({ o: loai === 'khach' ? ['nhom_khach', 'q_dt'] : loai === 'ncc' ? ['nhom_ncc', 'q_dt'] : ['q_dt'], ky });
  const c = <K extends string>(ten: string, k: K): Cot<CoO<K>> => ({ ...tien(ten, k), csv: (r) => Number(r[k]) });
  const l = { tu: ky[0], den: ky[1], ...loc };
  const mo = (phia: 'tang' | 'giam' | '', n: number, co: boolean, r?: DongCongNo) => (
    <MoNo
      phia={phia}
      cua={r?.ten}
      chu={vnd(n)}
      co={co}
      loc={{ ...l, doi_tuong: loai, ...(r && { khach: r.id }) }}
      tren={
        phia || !r
          ? undefined
          : [
              ['Nợ đầu kỳ', vnd(r.dau)],
              ['Nợ tăng', vnd(r.tang)],
              ['Nợ giảm', vnd(r.giam)],
              ['Nợ cuối kỳ', vnd(r.cuoi)],
            ]
      }
    />
  );
  const so = (ten: string, k: 'tang' | 'giam'): Cot<DongCongNo> => ({
    ten,
    so: true,
    ve: (r) => mo(k, r[k], !!r[k], r),
    csv: (r) => r[k],
    tong: (t: DongTong) => mo(k, Number(t[k]), !!t[k]),
  });
  return (
    <>
      <div className="o-bao-cao khong-in">
        <O ten="Công nợ của">
          <select value={loai} onChange={(e) => dat(e.target.value)}>
            <option value="khach">Khách hàng</option>
            <option value="ncc">Nhà cung cấp</option>
            <option value="giao_hang">Bên giao hàng</option>
          </select>
        </O>
      </div>
      {khung}
      <Bang<DongCongNo>
        key={loai}
        url="/api/bao-cao/cong-no"
        loc={{ ...l, loai }}
        rong="Không có số liệu trong kỳ"
        file={`cong-no-${loai}`}
        cot={[
          { ten: 'Mã', ve: (r) => <NoiDoiTac loai={loai} ma={r.ma} ten={r.ma} />, csv: (r) => r.ma },
          cotNguoi('Tên', loai, (r) => r),
          c('Nợ đầu kỳ', 'dau'),
          so('Nợ tăng', 'tang'),
          so('Nợ giảm', 'giam'),
          { ...c('Nợ cuối kỳ', 'cuoi'), ve: (r) => mo('', r.cuoi, !!(r.tang || r.giam), r) },
        ]}
      />
    </>
  );
}
