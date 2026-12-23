import type { HangCuaPhieu } from '../../../shared/kieu.ts';
import { gui } from '../api.ts';
import { coTheoDoi, type DongPhieu } from './dong-phieu.ts';
import { HopExcel } from './HopExcel.tsx';
import { COT_KIEM, docDong, ghepHang } from './kiem-excel.ts';

export function KiemExcel({ dong, them }: { dong: () => void; them: (ds: DongPhieu[]) => void }) {
  return (
    <HopExcel<DongPhieu>
      mau={{
        ten: 'mau-kiem-kho',
        cot: COT_KIEM,
        dong: [
          ['HH000001', '', 120],
          ['', '8930000000012', 24.5],
        ],
      }}
      mo="Mỗi dòng ghi mã hàng hoặc mã vạch và số đếm được. Ghi mã hàng thì đếm theo đơn vị cơ bản, ghi mã vạch thì đếm theo đơn vị của mã đó. Hàng đã có trong phiếu sẽ lấy số trong file."
      noi="phiếu"
      doc={async (o) => {
        const ds = docDong(o);
        const ma = [...new Set(ds.map((d) => (d.ma || d.vach).slice(0, 100)).filter(Boolean))];
        return ghepHang(ds, ma.length ? await gui<HangCuaPhieu[]>('/api/phieu/hang', { ma }) : []);
      }}
      phu={(ds) => {
        const n = ds.filter(coTheoDoi).length;
        return n > 0 && ` ${n} hàng theo lô, serial: mở nút lô ở từng dòng của phiếu để ghi rõ từng lô.`;
      }}
      dong={dong}
      them={them}
    />
  );
}
