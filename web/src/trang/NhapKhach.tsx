import { Download } from 'lucide-react';
import { useState } from 'react';
import { type Dong, gui, vnd } from '../api.ts';
import { docExcel, taiExcel } from '../excel.ts';
import { bao, CauMay, Cuon, Hop, O, useLenh, viSaoMo } from '../ui.tsx';

type Loai = 'khach' | 'ncc';
const COT: [string, string, Loai?][] = [
  ['ma', 'Mã'],
  ['ten', 'Tên'],
  ['sdt', 'Điện thoại'],
  ['sdt2', 'Điện thoại 2'],
  ['dia_chi', 'Địa chỉ'],
  ['khu_vuc', 'Tỉnh, thành phố'],
  ['phuong_xa', 'Phường, xã'],
  ['nhom', 'Nhóm'],
  ['nhom_phu', 'Nhóm thêm', 'khach'],
  ['loai_khach', 'Loại khách', 'khach'],
  ['gioi_tinh', 'Giới tính', 'khach'],
  ['ngay_sinh', 'Ngày sinh', 'khach'],
  ['email', 'Email'],
  ['facebook', 'Facebook', 'khach'],
  ['ten_cong_ty', 'Tên công ty'],
  ['ma_so_thue', 'Mã số thuế'],
  ['cccd', 'Số căn cước'],
  ['ghi_chu', 'Ghi chú'],
];
const MAU: Record<string, string> = {
  ten: 'Nguyễn Văn Mẫu',
  sdt: '0901234567',
  dia_chi: 'Số 1, đường Mẫu',
  khu_vuc: 'Lâm Đồng',
  phuong_xa: 'Phường Mẫu',
  loai_khach: 'Cá nhân',
  gioi_tinh: 'Nam',
  ngay_sinh: '25/12/1990',
};
const gon = (s: unknown) =>
  String(s ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/\s*\*$/, '');
/** Ô kiểu ngày của Excel đọc ra là nửa đêm giờ quốc tế, nên lấy ngày theo giờ quốc tế. */
const oFile = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : (v ?? ''));

interface Kq {
  loi: { dong: number; loi: string }[];
  moi: number;
  sua: number;
  bo_qua: number;
  da_ghi: boolean;
}

function docDong(o: unknown[][], cot: [string, string, Loai?][]) {
  const dau = (o[0] ?? []).map(gon);
  const viTri = cot.map(([k, t]) => [k, dau.indexOf(gon(t))] as const).filter(([, j]) => j >= 0);
  if (!viTri.some(([k]) => k === 'ten')) throw new Error('Dòng đầu của file phải có cột "Tên". Hãy tải file mẫu về rồi điền vào');
  const r = o
    .slice(1)
    .map((d, i) => ({ so: i + 2, h: Object.fromEntries(viTri.map(([k, j]): [string, unknown] => [k, oFile(d[j])])) as Dong }))
    .filter((d) => Object.values(d.h).some((v) => String(v).trim()));
  if (!r.length) throw new Error('File không có dòng nào');
  return r;
}

function BangXem({ ds, kq, cot }: { ds: { so: number; h: Dong }[]; kq: Kq; cot: [string, string, Loai?][] }) {
  const loi = new Map(kq.loi.map((e) => [e.dong, e.loi]));
  const hien = ds
    .map((d, i) => ({ ...d, loi: loi.get(i) }))
    .sort((a, b) => Number(!!b.loi) - Number(!!a.loi))
    .slice(0, 100);
  const cotCo = cot.filter(([k]) => ds.some((d) => String(d.h[k] ?? '').trim()));
  return (
    <>
      <Cuon style={{ maxHeight: '40vh' }}>
        <table>
          <thead>
            <tr>
              <th>Dòng</th>
              {loi.size > 0 && <th>Lỗi</th>}
              {cotCo.map(([k, t]) => (
                <th key={k}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hien.map((d) => (
              <tr key={d.so}>
                <td>{d.so}</td>
                {loi.size > 0 && <td className="am">{d.loi && <CauMay cau={d.loi} />}</td>}
                {cotCo.map(([k]) => (
                  <td key={k}>{String(d.h[k] ?? '')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      {ds.length > 100 && <p className="mo">Đang xem 100 trong {vnd(ds.length)} dòng.</p>}
    </>
  );
}

export function NhapKhach({ loai, dong, xong }: { loai: Loai; dong: () => void; xong: () => void }) {
  const [ds, datDs] = useState<{ so: number; h: Dong }[]>([]);
  const [kq, datKq] = useState<Kq | null>(null);
  const [ten, datTen] = useState('');
  const [trung, datTrung] = useState<'cap_nhat' | 'bo_qua'>('cap_nhat');
  const l = useLenh();
  const cot = COT.filter(([, , rieng]) => !rieng || rieng === loai);
  const goi = loai === 'khach' ? 'khách' : 'nhà cung cấp';
  const chay = (thu: boolean, r = ds, khiTrung = trung) =>
    gui<Kq>('/api/doi-tac/nhap-file', { loai, thu, trung: khiTrung, dong: r.map((d) => ({ ...d.h, dong_file: d.so })) });
  const doc = (f: File | undefined) =>
    f &&
    l.chay(async () => {
      datKq(null);
      datTen(f.name);
      const r = docDong(await docExcel(f), cot);
      datDs(r);
      datKq(await chay(true, r));
    });
  const ghi = () =>
    l.chay(async () => {
      const r = await chay(false);
      if (!r.da_ghi) return datKq(r);
      bao(`Đã nhập file: thêm ${r.moi} ${goi}, sửa ${r.sua} ${goi}`);
      xong();
    });
  const doiTrung = (v: 'cap_nhat' | 'bo_qua') => {
    datTrung(v);
    if (ds.length) void l.chay(async () => datKq(await chay(true, ds, v)));
  };
  return (
    <Hop
      rong
      ten={`Nhập ${goi} từ Excel`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !kq || kq.loi.length > 0 || !(kq.moi + kq.sua)}
          data-thieu={viSaoMo(
            l.dang && 'Đang xử lý file, đợi một chút',
            !kq && 'Chọn file Excel trước',
            !!kq?.loi.length && 'Sửa các dòng báo lỗi trong file, rồi chọn lại file',
            'File này không có dòng nào để ghi',
          )}
          onClick={ghi}
        >
          Ghi vào danh sách
        </button>
      }
    >
      <div className="hang-nut" style={{ alignItems: 'center' }}>
        <button
          type="button"
          className="nut"
          onClick={() =>
            l.chay(() =>
              taiExcel(
                loai === 'khach' ? 'mau-nhap-khach' : 'mau-nhap-nha-cung-cap',
                cot.map(([, t]) => t),
                [cot.map(([k]) => MAU[k] ?? '')],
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
        Bước 1: tải file mẫu. Bước 2: mở bằng Excel, mỗi dòng một {goi}, chỉ bắt buộc cột Tên. Bước 3: chọn file đã điền. File không nhận số nợ
        {loai === 'khach' && ' và điểm'}. Muốn ghi nợ cũ thì mở từng hồ sơ, bấm Điều chỉnh nợ.
      </p>
      <O ten="Khi mã hoặc số điện thoại đã có">
        <select value={trung} onChange={(e) => doiTrung(e.target.value as 'cap_nhat')}>
          <option value="cap_nhat">Sửa hồ sơ đang có theo file, ô trống trong file thì giữ như cũ</option>
          <option value="bo_qua">Bỏ qua dòng đó, giữ hồ sơ đang có</option>
        </select>
      </O>
      {l.dang && <p>Đang đọc file</p>}
      {kq && (
        <>
          {kq.loi.length ? (
            <p className="loi" role="alert">
              Có {kq.loi.length} dòng lỗi, chưa ghi gì. Hãy sửa trong Excel, lưu lại rồi chọn lại file.
            </p>
          ) : (
            <p>
              <b className="duong">File đúng.</b> Sẽ thêm {vnd(kq.moi)} {goi} mới, sửa {vnd(kq.sua)} hồ sơ đã có
              {kq.bo_qua > 0 && `, bỏ qua ${vnd(kq.bo_qua)} dòng`}.
            </p>
          )}
          <BangXem ds={ds} kq={kq} cot={cot} />
        </>
      )}
    </Hop>
  );
}
