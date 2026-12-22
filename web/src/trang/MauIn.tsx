import { Plus } from 'lucide-react';
import { useState } from 'react';
import { HIEN, type Hien, LOAI_MAU, type MauIn, mauMacDinh, TEN_LOAI_MAU } from '../../../shared/mau-in.ts';
import { XemGiay } from '../anh-svg.tsx';
import { goi, gui, sua, useTai } from '../api.ts';
import { inPhieu, type MauCo, mauIn, type PhieuIn } from '../in.ts';
import { bao, Cuon, Hop, O, Tich, the, useLenh, useToi, XacNhan } from '../ui.tsx';

const CO: Record<string, string> = { K80: 'Giấy cuộn 80 mm', K58: 'Giấy cuộn 58 mm', A5: 'Giấy A5', A4: 'Giấy A4' };
/** Phiếu ví dụ để xem trước, không lấy từ sổ thật. */
const viDu = (loai: string): PhieuIn => ({
  loai,
  ma: `${loai}000123`,
  trang_thai: 'hoan_thanh',
  thoi_gian: '2026-01-15T02:30:00Z',
  nguoi_tao: 'Người bán hàng',
  doi_tac: ['PN', 'TN', 'DN'].includes(loai) ? 'Nhà cung cấp ví dụ' : ['KK', 'CH', 'XH', 'SX'].includes(loai) ? null : 'Khách ví dụ',
  doi_tac_dia_chi: 'Xã Ví Dụ',
  doi_tac_no: 250000,
  doi_tac_diem: 36,
  chi_nhanh: 'Chi nhánh 1',
  chi_nhanh_den: loai === 'CH' ? 'Chi nhánh 2' : null,
  tien_hang: 420000,
  giam_gia: 20000,
  phu_phi: 0,
  tong: 400000,
  khach_dua: 500000,
  da_tra: loai === 'DH' ? 100000 : 400000,
  tru_no: 0,
  tru_coc: 0,
  ghi_chu: 'Giao buổi sáng',
  quy: [],
  dong: [
    {
      ma: 'SP001',
      ten: 'Mặt hàng thứ nhất',
      ten_don_vi: 'bao',
      so_luong: 1,
      quy_doi: 1,
      don_gia: 300000,
      giam_gia: 0,
      thanh_tien: 300000,
      ghi_chu: 'Hàng dễ vỡ',
      ton_luc_dem: loai === 'KK' ? 2 : null,
    },
    {
      ma: 'SP002',
      ten: 'Mặt hàng thứ hai',
      ten_don_vi: 'chai',
      so_luong: 2,
      quy_doi: 1,
      don_gia: 65000,
      giam_gia: 10000,
      thanh_tien: 120000,
      ghi_chu: '',
      ton_luc_dem: loai === 'KK' ? 2 : null,
    },
  ],
});

export function MauInTrang() {
  const { data, loi, lai } = useTai<MauCo[]>('/api/mau-in');
  const [mo, datMo] = useState<Partial<MauCo> | null>(null);
  const [xoa, datXoa] = useState<MauCo | null>(null);
  return (
    <div className="cot">
      <div className="hang-nut">
        <p className="mo" style={{ margin: 0, flex: '1 1 260px' }}>
          Chưa tạo mẫu nào thì app in bằng mẫu có sẵn. Mỗi loại phiếu có thể có nhiều mẫu, mẫu mặc định được dùng khi bấm In.
        </p>
        <button type="button" className="nut chinh day" onClick={() => datMo({})}>
          <Plus size={16} />
          Thêm mẫu in
        </button>
      </div>
      {loi && <p className="loi">{loi}</p>}
      <Cuon className="khoi" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Loại phiếu</th>
              <th>Tên mẫu</th>
              <th>Khổ giấy</th>
              <th />
              <th />
            </tr>
          </thead>
          <tbody>
            {data?.map((m) => (
              <tr key={m.id}>
                <td>{TEN_LOAI_MAU[m.loai]}</td>
                <td>
                  <b>{m.ten}</b>
                </td>
                <td>{CO[m.cau_hinh.kho]}</td>
                <td>{m.mac_dinh && the(['Mặc định', 'xanh'])}</td>
                <td className="so">
                  <button type="button" className="nut" onClick={() => datMo(m)}>
                    Sửa
                  </button>{' '}
                  <button type="button" className="nut nguy" onClick={() => datXoa(m)}>
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <div className="trong-rong">Chưa có mẫu in riêng</div>}
      </Cuon>
      {mo && <FormMau m={mo} dong={() => datMo(null)} xong={() => (datMo(null), lai())} />}
      {xoa && (
        <XacNhan
          cau={`Xóa mẫu in ${xoa.ten}?`}
          nut="Xóa mẫu"
          dong={() => datXoa(null)}
          lam={async () => (await goi('DELETE', `/api/mau-in/${xoa.id}`), bao('Đã xóa mẫu in'), lai())}
        />
      )}
    </div>
  );
}

function FormMau({ m, dong, xong }: { m: Partial<MauCo>; dong: () => void; xong: () => void }) {
  const tl = useToi().thiet_lap;
  const [loai, datLoai] = useState(m.loai ?? 'HD');
  const [ten, datTen] = useState(m.ten ?? '');
  const [md, datMd] = useState(m.mac_dinh ?? true);
  const [b, dat] = useState<MauIn>(m.cau_hinh ?? mauMacDinh(tl.kho_in));
  const l = useLenh();
  const html = mauIn(viDu(loai), tl, { mau: b });
  return (
    <Hop
      rong
      ten={m.id ? 'Sửa mẫu in' : 'Thêm mẫu in'}
      dong={dong}
      duoi={
        <>
          <button type="button" className="nut" onClick={() => void inPhieu(html)}>
            In thử
          </button>
          <button
            type="button"
            className="nut chinh"
            disabled={l.dang || !ten.trim()}
            onClick={() =>
              l.chay(async () => {
                const gt = { loai, ten, mac_dinh: md, cau_hinh: b };
                await (m.id ? sua(`/api/mau-in/${m.id}`, gt) : gui('/api/mau-in', gt));
                bao('Đã lưu mẫu in');
                xong();
              })
            }
          >
            Lưu
          </button>
        </>
      }
    >
      <div className="luoi2" style={{ alignItems: 'start' }}>
        <div className="cot">
          <O ten="Tên mẫu" bat>
            <input value={ten} onChange={(e) => datTen(e.target.value)} />
          </O>
          <O ten="Loại phiếu">
            <select value={loai} disabled={!!m.id} onChange={(e) => datLoai(e.target.value)}>
              {LOAI_MAU.map((k) => (
                <option key={k} value={k}>
                  {TEN_LOAI_MAU[k]}
                </option>
              ))}
            </select>
          </O>
          <div className="luoi2" style={{ gridTemplateColumns: '1fr 90px' }}>
            <O ten="Khổ giấy">
              <select value={b.kho} onChange={(e) => dat({ ...b, kho: e.target.value as MauIn['kho'] })}>
                {Object.entries(CO).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </O>
            <O ten="Cỡ chữ">
              <select value={b.co_chu} onChange={(e) => dat({ ...b, co_chu: Number(e.target.value) })}>
                {[9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </O>
          </div>
          <O ten="Tiêu đề phiếu">
            <input
              value={b.tieu_de}
              maxLength={100}
              placeholder="Để trống thì dùng tên có sẵn"
              onChange={(e) => dat({ ...b, tieu_de: e.target.value })}
            />
          </O>
          <O ten="Dòng chữ dưới tên cửa hàng">
            <textarea value={b.dau} maxLength={600} onChange={(e) => dat({ ...b, dau: e.target.value })} />
          </O>
          <O ten="Dòng chữ cuối phiếu">
            <textarea
              value={b.cuoi}
              maxLength={600}
              placeholder="Để trống thì dùng lời cảm ơn"
              onChange={(e) => dat({ ...b, cuoi: e.target.value })}
            />
          </O>
          <div className="luoi2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
            {(Object.entries(HIEN) as [Hien, string][]).map(([k, t]) => (
              <Tich key={k} ten={t} co={b.hien.includes(k)} doi={(c) => dat({ ...b, hien: c ? [...b.hien, k] : b.hien.filter((h) => h !== k) })} />
            ))}
          </div>
          <Tich ten="Dùng làm mẫu mặc định của loại phiếu này" co={md} doi={datMd} />
        </div>
        <div>
          <p className="mo">Xem trước với số liệu ví dụ</p>
          <XemGiay
            title="Xem trước mẫu in"
            html={html}
            style={{
              width: { K80: '80mm', K58: '58mm', A5: '100%', A4: '100%' }[b.kho],
              maxWidth: '100%',
              height: 520,
              border: '1px solid var(--border)',
              background: '#fff',
            }}
          />
        </div>
      </div>
    </Hop>
  );
}
