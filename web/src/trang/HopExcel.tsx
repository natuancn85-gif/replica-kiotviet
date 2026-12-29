import { Download } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { docExcel, taiExcel } from '../excel.ts';
import { CauMay, Cuon, Hop, useLenh, viSaoMo } from '../ui.tsx';

/** Kết quả đọc tệp: các dòng dùng được, và các dòng sai kèm lý do. */
export interface DocTep<T> {
  duoc: T[];
  loi: { so: number; ma: string; loi: string }[];
}

/** Hộp chọn tệp Excel, đọc thử, liệt kê dòng sai rồi mới đưa vào phiếu. */
export function HopExcel<T>({
  mau,
  mo,
  noi,
  doc,
  phu,
  dong,
  them,
}: {
  mau: { ten: string; cot: string[]; dong: (string | number)[][] };
  mo: string;
  /** Nơi nhận hàng: "phiếu", "giỏ". */
  noi: string;
  doc: (o: unknown[][]) => Promise<DocTep<T>>;
  phu?: (ds: T[]) => ReactNode;
  dong: () => void;
  them: (ds: T[]) => void;
}) {
  const [kq, dat] = useState<DocTep<T> | null>(null);
  const [ten, datTen] = useState('');
  const l = useLenh();
  const nhan = (f: File | undefined) =>
    f &&
    l.chay(async () => {
      dat(null);
      datTen(f.name);
      dat(await doc(await docExcel(f)));
    });
  return (
    <Hop
      rong
      ten="Thêm hàng từ Excel"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !kq?.duoc.length}
          data-thieu={viSaoMo(
            l.dang && 'Đang xử lý file, đợi một chút',
            !kq && 'Chọn file Excel trước',
            'File này không có mặt hàng nào đưa vào được',
          )}
          onClick={() => them(kq!.duoc)}
        >
          Đưa {kq?.duoc.length ?? 0} mặt hàng vào {noi}
        </button>
      }
    >
      <div className="hang-nut">
        <button type="button" className="nut" onClick={() => l.chay(() => taiExcel(mau.ten, mau.cot, mau.dong))}>
          <Download size={16} />
          Tải file mẫu
        </button>
        <label className="nut chinh" style={{ position: 'relative' }}>
          Chọn file Excel
          <input
            type="file"
            accept=".xlsx"
            aria-label="Chọn file Excel"
            style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
            onChange={(e) => {
              nhan(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {ten && <span className="mo">{ten}</span>}
      </div>
      <p className="mo">{mo}</p>
      {l.dang && <p>Đang đọc file</p>}
      {kq && (
        <p>
          <b className="duong">{kq.duoc.length} mặt hàng đọc được.</b>
          {phu?.(kq.duoc)}
        </p>
      )}
      {!!kq?.loi.length && (
        <>
          <p className="loi" role="alert">
            {kq.loi.length} dòng không đưa vào {noi} được:
          </p>
          <Cuon style={{ maxHeight: '40vh' }}>
            <table>
              <thead>
                <tr>
                  <th>Dòng</th>
                  <th>Mã</th>
                  <th>Lý do</th>
                </tr>
              </thead>
              <tbody>
                {kq.loi.map((x) => (
                  <tr key={x.so}>
                    <td>{x.so}</td>
                    <td>{x.ma}</td>
                    <td className="am">
                      <CauMay cau={x.loi} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Cuon>
        </>
      )}
    </Hop>
  );
}
