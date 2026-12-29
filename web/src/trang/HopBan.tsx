// Lưới hàng và các hộp nhỏ của màn hình bán hàng.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { DoiTac, GiaoDat, HangTim, KhoanPhuPhieu, MaTen } from '../../../shared/kieu.ts';
import { giaMotDonVi, phanTram, tienDong } from '../../../shared/tinh.ts';
import { soLe, thamSo, useDanhMuc, useTai, vnd } from '../api.ts';
import { GIAO_TRONG, type Giao, guiGiaoDat } from '../giao.ts';
import { Hop, O, OSo, useLenh, useToi } from '../ui.tsx';
import { ChonNoiNhan } from './ChonNoiNhan.tsx';
import { type KhoanChon, tinhKhoan } from './dong-phieu.ts';
import { type DongGio, type DonVi, giamDongTay, type Khach, quaConDat } from './gio-hang.ts';
import { OKhoanPhu } from './KhoanPhu.tsx';
import { OKhuVuc } from './OChung.tsx';
import { OGoiHang } from './OGiao.tsx';
import { type CachTra, useTraBang } from './TraBang.tsx';
import { datCua, thuocTinhCua } from './VeHangBan.tsx';

export function Luoi({ bangGia, chon }: { bangGia: string; chon: (r: HangTim) => void }) {
  const [trang, datTrang] = useState(1);
  const [nhom, datNhom] = useState('');
  const ds = useDanhMuc<MaTen[]>('/api/nhom-hang');
  const { data, loi, cu } = useTai<(HangTim & { tong_so: number; anh_ban: number })[]>(
    `/api/hang-hoa/tim?${thamSo({ ban: 1, co: 24, trang, nhom, bang_gia: bangGia })}`,
  );
  const cuoi = Math.max(1, Math.ceil((data?.[0]?.tong_so ?? 0) / 24));
  return (
    <section className="khoi luoi" aria-label="Lưới hàng">
      <div className="hang-nut" style={{ marginBottom: 10 }}>
        <select aria-label="Nhóm hàng" style={{ width: 200 }} value={nhom} onChange={(e) => (datNhom(e.target.value), datTrang(1))}>
          <option value="">Mọi nhóm hàng</option>
          {ds?.map((n) => (
            <option key={n.id} value={n.id}>
              {n.ten}
            </option>
          ))}
        </select>
        <span className="day hang-nut">
          <button type="button" className="nut" aria-label="Trang trước" disabled={trang <= 1} onClick={() => datTrang(trang - 1)}>
            <ChevronLeft size={16} />
          </button>
          {trang}/{cuoi}
          <button type="button" className="nut" aria-label="Trang sau" disabled={trang >= cuoi} onClick={() => datTrang(trang + 1)}>
            <ChevronRight size={16} />
          </button>
        </span>
      </div>
      {loi && <p className="loi">{loi}</p>}
      {/* Vừa đổi bảng giá mà mạng chậm thì giá trên lưới còn là giá của bảng trước: chờ giá mới rồi mới cho bấm. */}
      <div className={`o-hang ${cu ? 'so-cu' : ''}`}>
        {data?.map((r) => (
          <button type="button" key={r.don_vi_id} disabled={cu} onClick={() => chon(r)}>
            {r.co_anh && (
              <img
                src={`/api/hang-hoa/${r.hang_hoa_id}/anh?v=${r.anh_ban}`}
                alt=""
                loading="lazy"
                style={{ width: '100%', height: 84, objectFit: 'contain' }}
              />
            )}
            <b>{r.ten}</b>
            {thuocTinhCua(r) && <span className="nho">{thuocTinhCua(r)}</span>}
            <span>
              {vnd(r.gia_ban)} / {r.don_vi}
            </span>
            {r.loai !== 'dich_vu' && <span className={`nho ${Number(r.ton) <= 0 ? 'am' : 'mo'}`}>Tồn {soLe(Number(r.ton) / Number(r.quy_doi))}</span>}
            {datCua(r).length > 0 && <span className="nho mo">{datCua(r).join(', ')}</span>}
          </button>
        ))}
      </div>
      {data && !data.length && <div className="trong-rong">Nhóm này chưa có hàng</div>}
    </section>
  );
}

export function HopGiam({
  tien,
  giam,
  pt,
  dong,
  luu,
}: {
  tien: number;
  giam: number;
  pt: number | null;
  dong: () => void;
  luu: (g: number, pt: number | null) => void;
}) {
  const [laPt, datLaPt] = useState(pt !== null);
  const [so, dat] = useState(pt ?? giam);
  const thanh = laPt ? phanTram(tien, so) : so;
  return (
    <Hop
      ten="Giảm giá hóa đơn"
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" onClick={() => luu(thanh, laPt ? so : null)}>
          Áp dụng
        </button>
      }
    >
      <div className="hang-nut" role="group" aria-label="Kiểu giảm">
        <button type="button" className={`nut ${laPt ? '' : 'chon'}`} aria-pressed={!laPt} onClick={() => (datLaPt(false), dat(0))}>
          Số tiền
        </button>
        <button type="button" className={`nut ${laPt ? 'chon' : ''}`} aria-pressed={laPt} onClick={() => (datLaPt(true), dat(0))}>
          Phần trăm
        </button>
      </div>
      <O ten={laPt ? 'Giảm (%)' : 'Giảm (đồng)'}>
        <OSo gt={so} le={laPt ? 2 : 0} toiDa={laPt ? 100 : tien} doi={dat} xong={() => luu(thanh, laPt ? so : null)} />
      </O>
      <div className="cap">
        <span>Tiền hàng</span>
        <b>{vnd(tien)}</b>
        <span>Giảm</span>
        <b>−{vnd(thanh)}</b>
        <span>Còn lại</span>
        <b>{vnd(tien - thanh)}</b>
      </div>
    </Hop>
  );
}

/** Người bán giảm theo cách nào thì nhớ đúng cách đó: phần trăm và giá bán đi theo số lượng, số tiền cả dòng thì đứng yên. */
export type GiamDong = Pick<DongGio, 'gia' | 'giam' | 'giamPt' | 'giaBan'>;
export function HopGia({ d, dong, luu }: { d: DongGio; dong: () => void; luu: (o: GiamDong) => void }) {
  const [o, dat] = useState<GiamDong>({ gia: d.gia, giam: d.giam, giamPt: d.giamPt, giaBan: d.giaBan });
  const { gia } = o;
  const tong = tienDong(d.sl, gia);
  const giam = giamDongTay({ ...o, sl: d.sl });
  const ban = Math.min(gia, o.giaBan ?? (d.sl ? giaMotDonVi(tong - giam, d.sl) : gia));
  const ok = giam <= tong;
  const xong = () => ok && luu({ ...o, giam });
  return (
    <Hop
      ten={d.ten}
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={!ok} onClick={xong}>
          Áp dụng
        </button>
      }
    >
      <O ten="Đơn giá">
        <OSo gt={gia} toiDa={1e10} doi={(n) => dat({ ...o, gia: n })} xong={xong} />
      </O>
      <div className="luoi2">
        <O ten="Giảm cả dòng (đồng)">
          <OSo gt={giam} toiDa={tong} doi={(n) => dat({ gia, giam: n })} xong={xong} />
        </O>
        <O ten="Hoặc giảm (%)">
          <OSo gt={o.giamPt ?? 0} le={2} toiDa={100} doi={(n) => dat({ gia, giam: 0, ...(n ? { giamPt: n } : {}) })} xong={xong} />
        </O>
      </div>
      <O ten="Hoặc gõ thẳng giá bán sau giảm">
        <OSo gt={ban} toiDa={gia} doi={(n) => dat({ gia, giam: 0, giaBan: n })} xong={xong} />
      </O>
      <div className="cap">
        <span>
          {soLe(d.sl)} {d.donVi} × {vnd(gia)}
        </span>
        <b>{vnd(tong)}</b>
        <span>Thành tiền</span>
        <b>{vnd(tong - giam)}</b>
      </div>
      <p className="mo nho" style={{ margin: 0 }}>
        Giảm theo phần trăm hoặc gõ giá bán thì đổi số lượng, tiền giảm tự tính lại. Giảm cả dòng thì giữ đúng số tiền đã gõ.
      </p>
      {!ok && <p className="loi">Giảm giá lớn hơn thành tiền</p>}
    </Hop>
  );
}

export function HopGhi({ chu, dong, luu, themDong }: { chu: string; dong: () => void; luu: (s: string) => void; themDong: () => void }) {
  const [s, dat] = useState(chu);
  return (
    <Hop
      ten="Ghi chú dòng hàng"
      dong={dong}
      duoi={
        <>
          <button type="button" className="nut" onClick={themDong} style={{ marginRight: 'auto' }}>
            Thêm dòng cùng hàng
          </button>
          <button type="button" className="nut chinh" onClick={() => luu(s.trim())}>
            Lưu ghi chú
          </button>
        </>
      }
    >
      <O ten="Ghi chú, in ra hóa đơn">
        <input value={s} maxLength={500} onChange={(e) => dat(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && luu(s.trim())} />
      </O>
    </Hop>
  );
}

/** Tách ô Thu khác thành từng khoản có tên. Chưa tách thì vẫn gõ thẳng một số như ngoài màn chính. */
export function HopThuKhac({
  goc,
  so: so0,
  ds: ds0,
  dong,
  luu,
}: {
  /** Tiền hàng sau giảm giá, để tính khoản phần trăm. */
  goc: number;
  so: number;
  ds: KhoanChon[];
  dong: () => void;
  luu: (o: { thuKhac: number; khoan: KhoanChon[] }) => void;
}) {
  const [so, datSo] = useState(so0);
  const [ds, dat] = useState(ds0);
  const tien: KhoanPhuPhieu[] = tinhKhoan(ds, goc);
  const thieuTen = ds.some((k) => !k.ten.trim());
  return (
    <Hop
      ten="Thu khác"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={thieuTen || ds.length > 20}
          onClick={() => luu({ thuKhac: ds.length ? 0 : so, khoan: ds })}
        >
          Áp dụng
        </button>
      }
    >
      <p className="mo" style={{ margin: 0 }}>
        Tiền khách trả thêm ngoài tiền hàng, như phí giao, phí bốc vác. Tên từng khoản được in trên hóa đơn.
      </p>
      <OKhoanPhu ten="Thu thêm của khách" loai="thu_khac" tien={tien} so={so} doiSo={datSo} ds={ds} doi={dat} />
      {thieuTen && <p className="loi">Ghi tên cho từng khoản</p>}
      {ds.length > 20 && <p className="loi">Một hóa đơn nhận nhiều nhất 20 khoản</p>}
    </Hop>
  );
}

export interface GuiDat extends CachTra {
  coc: number;
  hen_ngay: string | null;
  kenh: string;
  giao_dat: GiaoDat | null;
}
export function HopDat({
  tong,
  khach,
  kenh: kenh0,
  giao,
  nang,
  hang,
  donVi,
  dong,
  luu,
}: {
  tong: number;
  khach: Khach;
  kenh: string;
  /** Hộp Giao hàng của hóa đơn này đã điền thì đơn đặt lấy luôn. */
  giao?: Giao;
  /** Cân nặng của hàng trong giỏ, gam. */
  nang: number;
  hang: DongGio[];
  donVi: DonVi[];
  dong: () => void;
  luu: (o: GuiDat) => Promise<void>;
}) {
  const tl = useToi().thiet_lap;
  const [coc, datCoc] = useState(0);
  const tra = useTraBang('tien_mat');
  const [hen, datHen] = useState('');
  const [kenh, datKenh] = useState(kenh0);
  const [noi, datNoi] = useState<Giao>({ ...GIAO_TRONG, ...giao });
  const benGiao = useTai<{ dong: DoiTac[] }>('/api/doi-tac?loai=giao_hang&co=200').data?.dong;
  const l = useLenh();
  const qua = tl.dat_het_ton ? [] : quaConDat(hang, donVi);
  const o = (k: 'nguoi_nhan' | 'sdt' | 'dia_chi' | 'ma_van_don', ten: string, dai: number) => (
    <O ten={ten}>
      <input value={noi[k]} maxLength={dai} onChange={(e) => datNoi({ ...noi, [k]: e.target.value })} />
    </O>
  );
  return (
    <Hop
      ten="Lập đơn đặt hàng"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || qua.length > 0}
          onClick={() => l.chay(() => luu({ coc, ...tra.gui, hen_ngay: hen || null, kenh, giao_dat: guiGiaoDat(noi) }))}
        >
          Lập đơn đặt hàng
        </button>
      }
    >
      <p className="mo">Đơn đặt chưa trừ tồn kho. Khi giao, mở đơn ở mục Đặt hàng rồi bấm Giao hàng, tiền cọc tự trừ. Khuyến mại tính lúc giao.</p>
      {qua.length > 0 && (
        <div className="loi" role="alert">
          Cửa hàng đang tắt Đặt hàng khi hết tồn. Hãy bớt số lượng:
          {qua.map((q) => (
            <div key={q.ten}>
              {q.ten} chỉ còn đặt được {soLe(q.con)} {q.goc}
            </div>
          ))}
        </div>
      )}
      <div className="luoi2">
        <O ten="Tiền cọc">
          <OSo gt={coc} toiDa={tong} doi={datCoc} />
        </O>
        {tra.o('Nhận cọc bằng')}
        <O ten="Hẹn giao ngày">
          <input type="date" value={hen} onChange={(e) => datHen(e.target.value)} />
        </O>
        {tl.kenh_ban.length > 1 && (
          <O ten="Kênh bán">
            <select value={kenh} onChange={(e) => datKenh(e.target.value)}>
              {[...new Set([...tl.kenh_ban, kenh])].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </O>
        )}
      </div>
      <details className="o-nhom" open={!!giao}>
        <summary>Nơi giao, bên giao, gói hàng ghi trên đơn</summary>
        <div className="cot">
          <button
            type="button"
            className="nut"
            style={{ justifySelf: 'start' }}
            onClick={() =>
              datNoi({
                ...noi,
                nguoi_nhan: khach.ten,
                sdt: /^\d+$/.test(khach.sdt) ? khach.sdt : '',
                dia_chi: khach.diaChi ?? '',
                khu_vuc: khach.khuVuc ?? '',
                phuong_xa: khach.phuongXa ?? '',
              })
            }
          >
            Lấy từ hồ sơ khách
          </button>
          <ChonNoiNhan
            khachId={khach.id}
            chon={(n) =>
              datNoi((x) => ({
                ...x,
                nguoi_nhan: n.ten || x.nguoi_nhan || khach.ten,
                sdt: /^\d+$/.test(n.sdt) ? n.sdt : x.sdt,
                dia_chi: n.dia_chi,
                khu_vuc: n.khu_vuc,
                phuong_xa: n.phuong_xa,
              }))
            }
          />
          <div className="luoi2">
            {o('nguoi_nhan', 'Người nhận', 200)}
            {o('sdt', 'Điện thoại người nhận', 20)}
          </div>
          {o('dia_chi', 'Địa chỉ giao', 500)}
          <div className="luoi2">
            <OKhuVuc gt={noi} doi={datNoi} />
            <O ten="Bên giao hàng">
              <select value={noi.doi_tac_id} onChange={(e) => datNoi({ ...noi, doi_tac_id: e.target.value, ...(e.target.value ? {} : { phi: 0 }) })}>
                <option value="">Cửa hàng tự giao</option>
                {benGiao?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.ten}
                  </option>
                ))}
              </select>
            </O>
            {noi.doi_tac_id && (
              <>
                <O ten="Phí cửa hàng trả bên giao">
                  <OSo gt={noi.phi} toiDa={1e9} doi={(phi) => datNoi({ ...noi, phi })} />
                </O>
                {o('ma_van_don', 'Mã vận đơn', 60)}
              </>
            )}
          </div>
          <OGoiHang gt={noi} nang={nang} doi={(x) => datNoi((y) => ({ ...y, ...x }))} />
        </div>
      </details>
      <div className="cap">
        <span>Giá trị đơn</span>
        <b>{vnd(tong)}</b>
        <span>Còn lại khi giao</span>
        <b>{vnd(tong - coc)}</b>
      </div>
    </Hop>
  );
}
