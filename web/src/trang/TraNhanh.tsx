// Khách trả hàng mà không còn hóa đơn.
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { DoiTac } from '../../../shared/kieu.ts';
import { tienDong } from '../../../shared/tinh.ts';
import { gui, thamSo, vnd } from '../api.ts';
import { khoaNgau } from '../khoa.ts';
import { bao, Cuon, chanBamDup, GoiY, type HangTim, Hop, O, OSo, useLenh, useToi, veHang, viSaoMo } from '../ui.tsx';
import { type DongPhieu, tuHang } from './dong-phieu.ts';
import { guiNhap, NutLo } from './Lo.tsx';
import { ONguoi } from './OChung.tsx';
import { useTraBang } from './TraBang.tsx';

export function TraNhanh({ dong, xong }: { dong: () => void; xong: () => void }) {
  const [khoa] = useState(() => khoaNgau());
  const [ds, dat] = useState<DongPhieu[]>([]);
  const [khach, datKhach] = useState<Pick<DoiTac, 'id' | 'ten' | 'sdt' | 'no'> | null>(null);
  const [phi, datPhi] = useState(0);
  const [nguoi, datNguoi] = useState('');
  const [ghi, datGhi] = useState('');
  const toi = useToi();
  const tra = useTraBang('tien_mat');
  const l = useLenh();
  const tien = ds.reduce((a, d) => a + tienDong(d.sl ?? 0, d.gia), 0);
  const sua = (i: number, o: Partial<DongPhieu>) => dat((x) => x.map((d, j) => (j === i ? { ...d, ...o } : d)));
  const truNo = khach ? Math.min(Math.max(khach.no, 0), Math.max(tien - phi, 0)) : 0;
  return (
    <Hop
      rong
      ten="Trả hàng không cần hóa đơn"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !ds.length || ds.some((d) => !d.sl) || phi > tien}
          data-thieu={viSaoMo(
            !ds.length && 'Tìm và chọn món khách trả',
            ds.some((d) => !d.sl) && 'Gõ số lượng trả của từng món',
            phi > tien && 'Phí trả hàng lớn hơn tiền trả khách',
          )}
          onClick={() =>
            l.chay(
              async () => (
                bao(
                  `Đã lập phiếu ${(await gui<{ ma: string }>('/api/tra-hang', { khoa_lap: khoa, khach_id: khach?.id ?? null, phi_tra: phi, nguoi_lam_id: nguoi || null, ghi_chu: ghi, ...tra.gui, dong: ds.map((d) => ({ don_vi_id: d.dv, so_luong: d.sl, don_gia: d.gia, lo_moi: d.lo?.length ? guiNhap(d.lo) : null })) })).ma}`,
                ),
                xong()
              ),
            )
          }
        >
          Nhận trả hàng
        </button>
      }
    >
      <GoiY<HangTim>
        goiY="Tìm hàng khách trả hoặc quét mã"
        nhanh
        url={(q) => `/api/hang-hoa/tim?${thamSo({ q, co: 12 })}`}
        ve={veHang}
        chon={(h) =>
          dat((x) =>
            x.some((d) => d.dv === h.don_vi_id)
              ? x.map((d) => (d.dv === h.don_vi_id ? { ...d, sl: (d.sl ?? 0) + 1 } : d))
              : [...x, { ...tuHang(h), gia: h.gia_ban }],
          )
        }
      />
      {!!ds.length && (
        <Cuon>
          <table className="the-dt the-lap">
            <thead>
              <tr>
                <th>Tên hàng</th>
                <th>Đơn vị</th>
                <th className="so">Số lượng</th>
                <th className="so">Giá trả</th>
                <th className="so">Thành tiền</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {ds.map((d, i) => (
                <tr key={d.dv}>
                  <td className="ca-dong">
                    <b>{d.ten}</b>
                    <NutLo
                      h={{ id: d.hang, ten: d.ten, theo_doi: d.theoDoi }}
                      cach="nhap"
                      can={(d.sl ?? 0) * d.quyDoi}
                      donVi={d.goc}
                      ds={d.lo}
                      doi={(lo, t) => sua(i, { lo, sl: t / d.quyDoi })}
                    />
                  </td>
                  <td className="an-dt">{d.donVi}</td>
                  <td className="so" data-ten={`Số lượng (${d.donVi})`}>
                    <OSo gt={d.sl} le={3} toiDa={1e6} doi={(sl) => sua(i, { sl })} aria-label={`Số lượng ${d.ten}`} className="o-hep" />
                  </td>
                  <td className="so" data-ten="Giá trả">
                    <OSo gt={d.gia} toiDa={1e10} doi={(gia) => sua(i, { gia })} aria-label={`Giá trả ${d.ten}`} className="o-hep" />
                  </td>
                  <td className="so" data-ten="Thành tiền">
                    {vnd(tienDong(d.sl ?? 0, d.gia))}
                  </td>
                  <td className="xoa-dt">
                    <button
                      type="button"
                      className="nut trong"
                      aria-label={`Bỏ ${d.ten}`}
                      onClick={() => (dat(ds.filter((_, j) => j !== i)), chanBamDup())}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cuon>
      )}
      {khach ? (
        <div className="hang-nut">
          <span>
            Khách: <b>{khach.ten}</b>
          </span>
          <button type="button" className="nut" onClick={() => datKhach(null)}>
            Đổi khách
          </button>
        </div>
      ) : (
        <GoiY<DoiTac>
          goiY="Khách lẻ. Tìm khách để trừ nợ"
          url={(q) => `/api/doi-tac?${thamSo({ loai: 'khach', q, co: 10 })}`}
          ve={(k) => (
            <span>
              <b>{k.ten}</b> {k.sdt}
            </span>
          )}
          chon={datKhach}
        />
      )}
      <div className="luoi2">
        <O ten="Phí trả hàng">
          <OSo gt={phi} toiDa={tien} doi={datPhi} />
        </O>
        {tra.o('Trả tiền khách bằng')}
        <ONguoi ten="Người nhận trả" gt={nguoi} doi={datNguoi} trong={`Tôi (${toi.ten})`} />
        <O ten="Ghi chú">
          <input value={ghi} maxLength={500} onChange={(e) => datGhi(e.target.value)} />
        </O>
      </div>
      <div className="cap">
        {truNo > 0 && (
          <>
            <span>Trừ vào nợ</span>
            <b>{vnd(truNo)}</b>
          </>
        )}
        <span>Tiền trả khách</span>
        <b style={{ fontSize: 18 }}>{vnd(tien - phi - truNo)}</b>
      </div>
    </Hop>
  );
}
