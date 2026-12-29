// Các hộp mở ra từ một phiếu: trả hàng, nhận hàng chuyển, kết thúc đơn, sửa ghi chú.
import { useEffect, useState } from 'react';
import type { AnTien, DongPhieu, PhieuDayDu } from '../../../shared/kieu.ts';
import { tienTraDong } from '../../../shared/tinh.ts';
import { gui, soLe, sua, vnd } from '../api.ts';
import { khoaNgau } from '../khoa.ts';
import { bao, baoLoi, Cuon, Hop, O, OSo, useLenh, useToi, viSaoMo } from '../ui.tsx';
import { guiChon, type LoDong, NutLo } from './Lo.tsx';
import { ONguoi } from './OChung.tsx';
import { useTraBang } from './TraBang.tsx';

export type PhieuXem = AnTien<PhieuDayDu>;
interface Hop1 {
  p: PhieuXem;
  dong: () => void;
  xong: () => void;
}
const nguonLo = (ds: DongPhieu['lo']): LoDong[] =>
  (ds ?? []).map((x) => ({ id: x.id, so_lo: x.so_lo, han_dung: x.han_dung, so_luong: Number(x.so_luong) }));
export const Lech = ({ n }: { n: number }) => (
  <b className={n < 0 ? 'am' : n > 0 ? 'duong' : ''}>
    {n > 0 && '+'}
    {soLe(n)}
  </b>
);

/** Kết thúc đơn đặt: tiền cọc trả lại bằng đúng cách khách đã đặt, trừ khi người dùng chọn khác. */
export function HopKetThuc({ p, dong, xong }: Hop1) {
  const coc = p.quy.find((q) => q.chieu === 'thu' && !q.da_huy);
  const tra = useTraBang(coc?.phuong_thuc ?? 'tien_mat', coc?.tai_khoan_id);
  const l = useLenh();
  return (
    <Hop
      ten={`Kết thúc ${p.ma}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut nguy"
          disabled={l.dang}
          onClick={() =>
            l.chay(async () => (await gui(`/api/chung-tu/${p.id}/ket-thuc`, p.coc_con ? tra.gui : {}), bao(`Đã kết thúc ${p.ma}`), xong()))
          }
        >
          Kết thúc đơn
        </button>
      }
    >
      <p>Đơn sẽ đóng lại, không giao phần còn thiếu.</p>
      {!!p.coc_con && (
        <>
          <p>
            Trả lại khách <b>{vnd(p.coc_con)} đ</b> tiền cọc. Hãy chọn đúng nơi tiền đi ra.
          </p>
          <div className="luoi2">{tra.o('Trả tiền cọc bằng')}</div>
        </>
      )}
    </Hop>
  );
}

/** Trả hàng mua mà vẫn giữ quà thì cửa hàng thiệt, nên nhắc người nhận trả hỏi lại món tặng. */
export function NhacQua({ dong, tang }: { dong: { ten: string; qua: boolean }[]; tang: PhieuXem['voucher_tang'] }) {
  const qua = dong.filter((d) => d.qua);
  const chua = tang.filter((v) => !v.da_dung && v.hoat_dong && !v.het_vi_tra);
  const da = tang.filter((v) => v.da_dung);
  const cau = [
    qua.length &&
      `Hóa đơn này có hàng tặng: ${qua.map((d) => d.ten).join(', ')}. Khách trả hàng đã mua thì hỏi nhận lại món tặng, món tặng trả lại tính 0 đ.`,
    chua.length &&
      `Khách được tặng voucher ${chua.map((v) => v.ma).join(', ')} kèm hóa đơn này. Hàng còn lại không đủ mức được tặng thì voucher không dùng được nữa, nhớ báo cho khách.`,
    da.length &&
      `Khách đã dùng voucher tặng kèm hóa đơn này: ${da.map((v) => `${v.ma}${v.dung_o ? ` ở ${v.dung_o}` : ''}`).join(', ')}. Hãy xem lại trước khi trả đủ tiền.`,
  ].filter((x) => typeof x === 'string');
  return cau.map((c) => (
    <p key={c} className="the vang" style={{ whiteSpace: 'normal' }}>
      {c}
    </p>
  ));
}

/** Tiền thu khác của hóa đơn còn có thể hoàn lại khách. */
export const conHoan = (p: Pick<PhieuDayDu, 'phu_phi' | 'tra'>) =>
  p.phu_phi - p.tra.filter((t) => t.loai === 'TH' && t.trang_thai !== 'huy').reduce((a, t) => a + t.thu_khac_hoan, 0);

/** Trả theo hóa đơn bán (HD) hoặc theo phiếu nhập (PN). */
export function HopTra({ p, dong, xong }: Hop1) {
  const ban = p.loai === 'HD';
  const [khoa] = useState(() => khoaNgau());
  const [sl, datSl] = useState<Record<string, number>>({});
  const [lo, datLo] = useState<Record<string, LoDong[]>>({});
  const [phi, datPhi] = useState(0);
  const [hoan, datHoan] = useState(0);
  const conThuKhac = ban ? conHoan(p) : 0;
  const tra = useTraBang('tien_mat');
  const [ghi, datGhi] = useState('');
  const [nguoi, datNguoi] = useState('');
  const l = useLenh();
  const toi = useToi();
  const choAm = toi.thiet_lap.cho_ban_am;
  const [kho, datKho] = useState<Record<string, number>>({});
  // Trả nhà cung cấp: hàng đã bán bớt thì chỉ trả được phần còn trong kho.
  // biome-ignore lint/correctness/useExhaustiveDependencies: tra tồn một lần lúc mở hộp
  useEffect(() => {
    if (!ban && !choAm)
      gui<{ don_vi_id: string; ton: string }[]>('/api/hang-hoa/don-vi', { hang: [...new Set(p.dong.map((d) => d.hang_hoa_id))] }).then(
        (r) => datKho(Object.fromEntries(r.map((v) => [v.don_vi_id, Number(v.ton)]))),
        baoLoi,
      );
  }, []);
  const chuaTra = (d: DongPhieu) => Number(d.so_luong) - Number(d.so_da_tra);
  const con = (d: DongPhieu) =>
    kho[d.don_vi_id] === undefined
      ? chuaTra(d)
      : Math.min(chuaTra(d), Math.max(0, Math.floor((kho[d.don_vi_id]! / Number(d.quy_doi)) * 1000 + 1e-6) / 1000));
  const tienTra = (d: DongPhieu) => {
    return tienTraDong({ thu: d.thanh_tien - d.giam_phan_bo, daTra: d.tien_da_tra, mua: d.so_luong, con: chuaTra(d) }, sl[d.id] ?? 0);
  };
  const hang = p.dong.filter((d) => chuaTra(d) > 0);
  const chon = hang.filter((d) => sl[d.id]);
  const tien = chon.reduce((a, d) => a + tienTra(d), 0);
  const tong = tien + hoan - phi;
  const truNo = p.doi_tac_id ? Math.min(Math.max(p.doi_tac_no ?? 0, 0), Math.max(tong, 0)) : 0;
  return (
    <Hop
      rong
      ten={`${ban ? 'Trả hàng' : 'Trả hàng nhập'} theo ${p.ma}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !chon.length || tong < 0}
          data-thieu={viSaoMo(
            !hang.length && 'Phiếu này đã trả hết hàng',
            !chon.length && 'Gõ số lượng trả ở ít nhất một món',
            tong < 0 && 'Phí trả hàng lớn hơn tiền trả khách',
          )}
          onClick={() =>
            l.chay(async () => {
              const chung = {
                khoa_lap: khoa,
                ...tra.gui,
                ghi_chu: ghi,
                nguoi_lam_id: nguoi || null,
                dong: chon.map((d) => ({ dong_goc_id: d.id, so_luong: sl[d.id], lo: guiChon(lo[d.id]) })),
              };
              const r = await gui<{ ma: string }>(
                ban ? '/api/tra-hang' : '/api/tra-nhap',
                ban ? { ...chung, hoa_don_id: p.id, phi_tra: phi, thu_khac_hoan: hoan } : { ...chung, phieu_nhap_id: p.id },
              );
              bao(`Đã lập phiếu ${r.ma}`);
              xong();
            })
          }
        >
          {ban ? 'Nhận trả hàng' : 'Trả nhà cung cấp'}
        </button>
      }
    >
      {!hang.length ? (
        <p>Phiếu này đã trả hết hàng.</p>
      ) : (
        <>
          <div className="hang-nut">
            <p className="mo" style={{ margin: 0 }}>
              Gõ số lượng trả ở từng dòng.
            </p>
            <button type="button" className="nut day" onClick={() => datSl(Object.fromEntries(hang.map((d) => [d.id, con(d)])))}>
              Trả tất cả
            </button>
          </div>
          <NhacQua dong={hang.map((d) => ({ ten: d.ten, qua: !!d.qua_km_id }))} tang={p.voucher_tang} />
          <Cuon>
            <table className="the-dt the-lap">
              <thead>
                <tr>
                  <th>Tên hàng</th>
                  <th>Đơn vị</th>
                  <th className="so">Còn trả được</th>
                  <th className="so">Số lượng trả</th>
                  <th className="so">Giá trả</th>
                  <th className="so">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {hang.map((d) => (
                  <tr key={d.id}>
                    <td className="ca-dong">
                      {d.ten}
                      {d.lo && !!sl[d.id] && (
                        <div>
                          <NutLo
                            h={{ id: d.hang_hoa_id, ten: d.ten, theo_doi: d.theo_doi }}
                            cach="chon"
                            tuyChon
                            can={sl[d.id]! * Number(d.quy_doi)}
                            donVi={d.don_vi_goc}
                            ds={lo[d.id]}
                            nguon={nguonLo(d.lo_con)}
                            doi={(x, t) => (
                              datLo({ ...lo, [d.id]: x }), x.length && datSl({ ...sl, [d.id]: Math.min(con(d), t / Number(d.quy_doi)) })
                            )}
                          />
                        </div>
                      )}
                    </td>
                    <td className="an-dt">{d.ten_don_vi}</td>
                    <td className="so" data-ten="Còn trả được">
                      {soLe(con(d))}
                      {con(d) < chuaTra(d) && <div className="mo nho">nhập {soLe(d.so_luong)}, kho chỉ còn vậy</div>}
                    </td>
                    <td className="so nhap-dt" data-ten={`Số lượng trả (${d.ten_don_vi})`}>
                      <OSo
                        gt={sl[d.id] ?? 0}
                        le={3}
                        toiDa={con(d)}
                        doi={(n) => datSl((x) => ({ ...x, [d.id]: n }))}
                        aria-label={`Số lượng trả ${d.ten}`}
                        className="o-hep"
                      />
                    </td>
                    <td className="so" data-ten="Giá trả">
                      {vnd((d.thanh_tien - d.giam_phan_bo) / Number(d.so_luong))}
                    </td>
                    <td className="so" data-ten="Thành tiền">
                      {vnd(sl[d.id] ? tienTra(d) : 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Cuon>
          <div className="luoi2">
            {conThuKhac > 0 && (
              <O ten={`Thu khác hoàn lại, còn hoàn được ${vnd(conThuKhac)} đ`}>
                <OSo gt={hoan} toiDa={conThuKhac} doi={datHoan} />
              </O>
            )}
            {ban && (
              <O ten="Phí trả hàng, trừ vào tiền trả khách">
                <OSo gt={phi} toiDa={tien + hoan} doi={datPhi} />
              </O>
            )}
            {tra.o(ban ? 'Trả tiền khách bằng' : 'Nhận tiền bằng')}
            <ONguoi ten={ban ? 'Người nhận trả' : 'Người trả'} gt={nguoi} doi={datNguoi} trong={`Tôi (${toi.ten})`} />
            <O ten="Ghi chú">
              <input value={ghi} onChange={(e) => datGhi(e.target.value)} />
            </O>
          </div>
          <div className="cap">
            <span>Tiền hàng trả</span>
            <b>{vnd(tien)}</b>
            {hoan > 0 && (
              <>
                <span>Thu khác hoàn lại</span>
                <b>{vnd(hoan)}</b>
              </>
            )}
            {truNo > 0 && (
              <>
                <span>Trừ vào nợ</span>
                <b>{vnd(truNo)}</b>
              </>
            )}
            <span>{ban ? 'Tiền trả khách' : 'Nhà cung cấp trả lại'}</span>
            <b style={{ fontSize: 18 }}>{vnd(tong - truNo)}</b>
          </div>
        </>
      )}
    </Hop>
  );
}

/** Nhận hàng chuyển đến. Nhận thiếu thì phần thiếu về lại kho gửi. */
export function HopNhan({ p, dong, xong }: Hop1) {
  const [nhan, datNhan] = useState<Record<string, number>>({});
  const [lo, datLo] = useState<Record<string, LoDong[]>>({});
  const l = useLenh();
  const slNhan = (d: DongPhieu) => nhan[d.id] ?? Number(d.so_luong);
  const thieu = p.dong.filter((d) => slNhan(d) < Number(d.so_luong));
  // Thiếu hàng có từ hai lô thì máy không đoán được lô nào chưa tới.
  const hoiLo = (d: DongPhieu) => slNhan(d) > 0 && slNhan(d) < Number(d.so_luong) && (d.lo?.length ?? 0) > 1;
  const canLo = thieu.filter((d) => hoiLo(d) && !lo[d.id]?.length);
  return (
    <Hop
      rong
      ten={`Nhận hàng của ${p.ma}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || canLo.length > 0}
          data-thieu={viSaoMo(canLo.length > 0 && `Chọn lô thực nhận của ${canLo.map((d) => d.ten).join(', ')}`)}
          onClick={() =>
            l.chay(async () => {
              await gui(`/api/chuyen-hang/${p.id}/nhan`, {
                dong: thieu.map((d) => ({ id: d.id, sl_nhan: slNhan(d), lo: hoiLo(d) ? guiChon(lo[d.id]) : null })),
              });
              bao(thieu.length ? `Đã nhận ${p.ma}, ${thieu.length} mặt hàng nhận thiếu` : `Đã nhận ${p.ma}`);
              xong();
            })
          }
        >
          Nhận hàng
        </button>
      }
    >
      <p className="mo" style={{ margin: 0 }}>
        Đếm hàng rồi sửa số ở dòng nào nhận thiếu. Phần thiếu tự trở lại kho {p.chi_nhanh}.
      </p>
      <Cuon>
        <table className="the-dt the-lap">
          <thead>
            <tr>
              <th>Tên hàng</th>
              <th>Đơn vị</th>
              <th className="so">Số gửi</th>
              <th className="so">Số thực nhận</th>
              <th className="so">Số lệch</th>
            </tr>
          </thead>
          <tbody>
            {p.dong.map((d) => (
              <tr key={d.id}>
                <td className="ca-dong">
                  {d.ten}
                  {hoiLo(d) && (
                    <div>
                      <NutLo
                        h={{ id: d.hang_hoa_id, ten: d.ten, theo_doi: d.theo_doi }}
                        cach="chon"
                        can={slNhan(d) * Number(d.quy_doi)}
                        donVi={d.don_vi_goc}
                        ds={lo[d.id]}
                        nguon={nguonLo(d.lo)}
                        doi={(x, t) => (
                          datLo({ ...lo, [d.id]: x }), datNhan({ ...nhan, [d.id]: Math.min(Number(d.so_luong), t / Number(d.quy_doi)) })
                        )}
                      />
                    </div>
                  )}
                </td>
                <td className="an-dt">{d.ten_don_vi}</td>
                <td className="so" data-ten="Số gửi">
                  {soLe(d.so_luong)}
                </td>
                <td className="so nhap-dt" data-ten={`Số thực nhận (${d.ten_don_vi})`}>
                  <OSo
                    gt={slNhan(d)}
                    le={3}
                    toiDa={Number(d.so_luong)}
                    doi={(n) => datNhan({ ...nhan, [d.id]: n })}
                    aria-label={`Số thực nhận ${d.ten}`}
                    className="o-hep"
                  />
                </td>
                <td className="so" data-ten="Số lệch">
                  <Lech n={slNhan(d) - Number(d.so_luong)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      {canLo.length > 0 && <p className="con-thieu">Hãy chọn lô, serial đã tới của {canLo.map((d) => d.ten).join(', ')}.</p>}
    </Hop>
  );
}

/** Sửa phần không động tới tiền và kho của hóa đơn đã bán. */
export function HopGhiChu({ p, dong, xong }: Hop1) {
  const [ghi, datGhi] = useState(p.ghi_chu);
  const [ban, datBan] = useState('');
  const l = useLenh();
  return (
    <Hop
      ten={`Sửa ghi chú, người bán của ${p.ma}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang}
          onClick={() =>
            l.chay(async () => {
              await sua(`/api/chung-tu/${p.id}/ghi-chu`, { ghi_chu: ghi, nguoi_ban_id: ban || (p.nguoi_ban_id ?? p.nguoi_tao_id) });
              bao(`Đã sửa ${p.ma}`);
              xong();
            })
          }
        >
          Lưu
        </button>
      }
    >
      <ONguoi ten="Người bán" gt={ban} doi={datBan} trong={`Giữ nguyên ${p.nguoi_ban ?? p.nguoi_tao}`} />
      <O ten="Ghi chú">
        <textarea value={ghi} maxLength={500} onChange={(e) => datGhi(e.target.value)} />
      </O>
      <p className="mo" style={{ margin: 0 }}>
        Tiền, hàng và công nợ của hóa đơn không đổi. Doanh số, hoa hồng chuyển theo người bán mới.
      </p>
    </Hop>
  );
}
