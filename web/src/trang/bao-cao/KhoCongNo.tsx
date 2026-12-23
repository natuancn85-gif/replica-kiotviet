// Xuất nhập tồn gộp một cột nhập, một cột xuất; công nợ trong kỳ.
import { useState } from 'react';
import { Bang, type Cot, O, useCo } from '../../ui.tsx';
import { type CoO, luong, type PKy, tien } from './chung.tsx';
import { LOC_HANG, useLoc } from './LocBaoCao.tsx';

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
  return (
    <>
      {khung}
      <Bang<DongKho>
        url="/api/bao-cao/kho"
        loc={{ tu: ky[0], den: ky[1], ...loc }}
        file="xuat-nhap-ton"
        rong="Không có số liệu trong kỳ"
        cot={[
          { ten: 'Mã hàng', ve: (r) => r.ma },
          { ten: 'Tên hàng', ve: (r) => r.ten },
          { ten: 'Đơn vị', ve: (r) => r.don_vi },
          c('Tồn đầu', 'dau', true),
          ...(von ? [c('Giá trị đầu', 'gt_dau')] : []),
          c('Nhập', 'nhap', true),
          ...(von ? [c('Giá trị nhập', 'gt_nhap')] : []),
          c('Xuất', 'xuat', true),
          ...(von ? [c('Giá trị xuất', 'gt_xuat')] : []),
          c('Tồn cuối', 'cuoi', true),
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
        loc={{ tu: ky[0], den: ky[1], loai, ...loc }}
        rong="Không có số liệu trong kỳ"
        file={`cong-no-${loai}`}
        cot={[
          { ten: 'Mã', ve: (r) => r.ma },
          { ten: 'Tên', ve: (r) => r.ten },
          c('Nợ đầu kỳ', 'dau'),
          c('Nợ tăng', 'tang'),
          c('Nợ giảm', 'giam'),
          c('Nợ cuối kỳ', 'cuoi'),
        ]}
      />
    </>
  );
}
