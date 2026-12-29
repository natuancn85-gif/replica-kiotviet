import { Download } from 'lucide-react';
import { useState } from 'react';
import { type Dong, gui, vnd } from '../api.ts';
import { docExcel, taiExcel } from '../excel.ts';
import { bao, CauMay, Cuon, Hop, useLenh, viSaoMo } from '../ui.tsx';

const COT: [string, string][] = [
  ['ma', 'Mã hàng'],
  ['ten', 'Tên hàng'],
  ['nhom', 'Nhóm hàng'],
  ['don_vi', 'Đơn vị'],
  ['gia_ban', 'Giá bán'],
  ['gia_von', 'Giá vốn'],
  ['ton', 'Tồn kho'],
  ['ma_vach', 'Mã vạch'],
  ['thuong_hieu', 'Thương hiệu'],
  ['vi_tri', 'Vị trí'],
  ['loai', 'Loại hàng'],
  ['ton_min', 'Định mức tồn ít nhất'],
  ['ton_max', 'Định mức tồn nhiều nhất'],
  ['trong_luong', 'Trọng lượng'],
  ['thuoc_tinh', 'Thuộc tính'],
  ['ban_truc_tiep', 'Bán trực tiếp'],
  ['tich_diem', 'Tích điểm'],
  ['chi_nhanh', 'Chi nhánh kinh doanh'],
  ['mau_ghi_chu', 'Mẫu ghi chú'],
  ['mo_ta', 'Mô tả'],
];
/** File xuất từ danh sách hàng ghi tên cột ngắn hơn. */
const TEN_KHAC: Record<string, string> = { nhom: 'Nhóm' };
const gon = (s: unknown) =>
  String(s ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/\s*\*$/, '');

interface Kq {
  loi: { dong: number; loi: string }[];
  moi: number;
  sua: number;
  da_ghi: boolean;
}

export function NhapFile({ dong, xong }: { dong: () => void; xong: () => void }) {
  const [ds, datDs] = useState<{ so: number; h: Dong }[]>([]);
  const [kq, datKq] = useState<Kq | null>(null);
  const [ten, datTen] = useState('');
  const l = useLenh();
  const doc = (f: File | undefined) =>
    f &&
    l.chay(async () => {
      datKq(null);
      datTen(f.name);
      const o = await docExcel(f);
      const dau = (o[0] ?? []).map(gon);
      const viTri = COT.map(([k, t]) => [k, dau.findIndex((d) => d === gon(t) || (!!d && d === gon(TEN_KHAC[k])))] as const);
      if (viTri.find(([k]) => k === 'ten')![1] < 0) throw new Error('Dòng đầu của file phải có cột "Tên hàng". Hãy tải file mẫu về rồi điền vào');
      const r = o
        .slice(1)
        .map((d, i) => ({
          so: i + 2,
          h: Object.fromEntries(
            viTri.filter(([, j]) => j >= 0).map(([k, j]): [string, unknown] => [k, d[j] instanceof Date ? 'ngày tháng' : (d[j] ?? '')]),
          ),
        }))
        .filter((d) => Object.values(d.h).some((v) => String(v).trim()));
      if (!r.length) throw new Error('File không có dòng hàng nào');
      datDs(r);
      datKq(await gui('/api/hang-hoa/nhap-file', { thu: true, dong: r.map((d) => ({ ...d.h, dong_file: d.so })) }));
    });
  const loiDong = new Map<number, string>();
  for (const e of kq?.loi ?? []) loiDong.set(e.dong, [loiDong.get(e.dong), e.loi].filter(Boolean).join('; '));
  const hien = [...ds.map((d, i) => ({ ...d, loi: loiDong.get(i) }))].sort((a, b) => Number(!!b.loi) - Number(!!a.loi)).slice(0, 100);
  return (
    <Hop
      rong
      ten="Nhập hàng hóa từ Excel"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !kq || kq.loi.length > 0}
          data-thieu={viSaoMo(
            l.dang && 'Đang xử lý file, đợi một chút',
            !kq && 'Chọn file Excel trước',
            !!kq?.loi.length && 'Sửa các dòng báo lỗi trong file, rồi chọn lại file',
          )}
          onClick={() =>
            l.chay(async () => {
              const r = await gui<Kq>('/api/hang-hoa/nhap-file', { thu: false, dong: ds.map((d) => ({ ...d.h, dong_file: d.so })) });
              if (!r.da_ghi) return datKq(r);
              bao(`Đã nhập file: thêm ${r.moi} hàng, sửa ${r.sua} hàng`);
              xong();
            })
          }
        >
          Ghi vào danh mục
        </button>
      }
    >
      <div className="hang-nut">
        <button
          type="button"
          className="nut"
          onClick={() =>
            l.chay(() =>
              taiExcel(
                'mau-nhap-hang',
                COT.map(([, t]) => t),
                [
                  [
                    '',
                    'Phân NPK 20-20-15',
                    'Phân bón',
                    'kg',
                    15600,
                    13800,
                    200,
                    '',
                    '',
                    'Kệ A1',
                    'Hàng hóa',
                    50,
                    '',
                    1000,
                    'Dạng: Hạt; Màu: Nâu',
                    'Có',
                    'Có',
                    'Tất cả',
                    '',
                    '',
                  ],
                ],
              ),
            )
          }
        >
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
              doc(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {ten && <span className="mo">{ten}</span>}
      </div>
      <p className="mo">
        Bước 1: tải file mẫu. Bước 2: mở bằng Excel, mỗi dòng một mặt hàng, chỉ bắt buộc cột Tên hàng. Bước 3: chọn file đã điền. Mã hàng đã có thì
        chỉ sửa những ô có ghi trong file; loại hàng, tồn kho và giá vốn giữ nguyên.
      </p>
      <details>
        <summary>Cách ghi các cột ít dùng</summary>
        <ul className="mo">
          <li>Thuộc tính: tên và giá trị cách nhau bằng dấu hai chấm, nhiều thuộc tính thì thêm dấu chấm phẩy. Ví dụ Màu: Đỏ; Cỡ: XL.</li>
          <li>Bán trực tiếp, Tích điểm: ghi Có hoặc Không. Để trống khi thêm mới là Có.</li>
          <li>
            Chi nhánh kinh doanh: tên các chi nhánh, cách nhau bằng dấu chấm phẩy. Để trống khi thêm mới, hoặc ghi Tất cả, là bán ở mọi chi nhánh.
          </li>
          <li>Loại hàng: Hàng hóa hoặc Dịch vụ. Combo và hàng sản xuất phải thêm trên màn hình. Trọng lượng tính bằng gam.</li>
        </ul>
      </details>
      {l.dang && <p>Đang đọc file</p>}
      {kq && (
        <>
          {kq.loi.length ? (
            <p className="loi" role="alert">
              Có {loiDong.size} dòng lỗi, chưa ghi gì. Hãy sửa trong Excel, lưu lại rồi chọn lại file.
            </p>
          ) : (
            <p>
              <b className="duong">File đúng.</b> Sẽ thêm {vnd(kq.moi)} hàng mới, sửa {vnd(kq.sua)} hàng đã có.
            </p>
          )}
          <Cuon style={{ maxHeight: '40vh' }}>
            <table>
              <thead>
                <tr>
                  <th>Dòng</th>
                  {kq.loi.length > 0 && <th>Lỗi</th>}
                  {COT.slice(0, 8).map(([k, t]) => (
                    <th key={k}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hien.map((d) => (
                  <tr key={d.so}>
                    <td>{d.so}</td>
                    {kq.loi.length > 0 && <td className="am">{d.loi && <CauMay cau={d.loi} />}</td>}
                    {COT.slice(0, 8).map(([k]) => (
                      <td key={k}>{typeof d.h[k] === 'number' ? vnd(d.h[k]) : String(d.h[k] ?? '')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Cuon>
          {ds.length > 100 && <p className="mo">Đang xem 100 trong {vnd(ds.length)} dòng.</p>}
        </>
      )}
    </Hop>
  );
}
