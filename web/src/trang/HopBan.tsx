// Lưới hàng và các hộp nhỏ của màn hình bán hàng.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { MaTen } from '../../../shared/kieu.ts';
import { giaMotDonVi, phanTram, tienDong } from '../../../shared/tinh.ts';
import { lay, PHUONG_THUC, soLe, thamSo, useTai, vnd } from '../api.ts';
import { type HangTim, Hop, O, OSo, useLenh } from '../ui.tsx';
import type { DongGio, Phieu } from './gio-hang.ts';

export function Luoi({ bangGia, chon }: { bangGia: string; chon: (r: HangTim) => void }) {
  const [trang, datTrang] = useState(1);
  const [nhom, datNhom] = useState('');
  const { data: ds } = useTai<MaTen[]>('/api/nhom-hang');
  const { data, loi } = useTai<(HangTim & { tong_so: number })[]>(`/api/hang-hoa/tim?${thamSo({ co: 24, trang, nhom, bang_gia: bangGia })}`);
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
      <div className="o-hang">
        {data?.map((r) => (
          <button type="button" key={r.don_vi_id} onClick={() => chon(r)}>
            {r.co_anh && (
              <img src={`/api/hang-hoa/${r.hang_hoa_id}/anh`} alt="" loading="lazy" style={{ width: '100%', height: 84, objectFit: 'contain' }} />
            )}
            <b>{r.ten}</b>
            <span>
              {vnd(r.gia_ban)} / {r.don_vi}
            </span>
            {r.loai !== 'dich_vu' && <span className={`nho ${Number(r.ton) <= 0 ? 'am' : 'mo'}`}>Tồn {soLe(Number(r.ton) / Number(r.quy_doi))}</span>}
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

export function HopGia({ d, dong, luu }: { d: DongGio; dong: () => void; luu: (gia: number, giam: number) => void }) {
  const [gia, datGia] = useState(d.gia);
  const [giam, datGiam] = useState(d.giam);
  const [pt, datPt] = useState(0);
  const tong = tienDong(d.sl, gia);
  const ban = d.sl ? giaMotDonVi(tong - giam, d.sl) : gia;
  const ok = giam <= tong;
  return (
    <Hop
      ten={d.ten}
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={!ok} onClick={() => luu(gia, giam)}>
          Áp dụng
        </button>
      }
    >
      <O ten="Đơn giá">
        <OSo gt={gia} toiDa={1e10} doi={datGia} xong={() => ok && luu(gia, giam)} />
      </O>
      <div className="luoi2">
        <O ten="Giảm cả dòng (đồng)">
          <OSo gt={giam} toiDa={tong} doi={(n) => (datGiam(n), datPt(0))} xong={() => ok && luu(gia, giam)} />
        </O>
        <O ten="Hoặc giảm (%)">
          <OSo gt={pt} le={2} toiDa={100} doi={(n) => (datPt(n), datGiam(phanTram(tong, n)))} xong={() => ok && luu(gia, giam)} />
        </O>
      </div>
      <O ten="Hoặc gõ thẳng giá bán sau giảm">
        <OSo gt={ban} toiDa={gia} doi={(n) => (datGiam(tong - tienDong(d.sl, n)), datPt(0))} xong={() => ok && luu(gia, giam)} />
      </O>
      <div className="cap">
        <span>
          {soLe(d.sl)} {d.donVi} × {vnd(gia)}
        </span>
        <b>{vnd(tong)}</b>
        <span>Thành tiền</span>
        <b>{vnd(tong - giam)}</b>
      </div>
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

export function HopVoucher({ dong, xong }: { dong: () => void; xong: (v: Phieu) => void }) {
  const [ma, dat] = useState('');
  const l = useLenh();
  const tra = () => l.chay(async () => xong(await lay<Phieu>(`/api/voucher/tra?${thamSo({ ma })}`)));
  return (
    <Hop
      ten="Dùng voucher"
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={l.dang || !ma.trim()} onClick={tra}>
          Dùng mã này
        </button>
      }
    >
      <O ten="Mã voucher">
        <input
          value={ma}
          autoCapitalize="characters"
          onChange={(e) => dat(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && ma.trim() && void tra()}
        />
      </O>
    </Hop>
  );
}

export function HopDat({
  tong,
  dong,
  luu,
}: {
  tong: number;
  dong: () => void;
  luu: (o: { coc: number; phuong_thuc: string; hen_ngay: string | null }) => Promise<void>;
}) {
  const [coc, datCoc] = useState(0);
  const [pt, datPt] = useState('tien_mat');
  const [hen, datHen] = useState('');
  const l = useLenh();
  return (
    <Hop
      ten="Lập đơn đặt hàng"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang}
          onClick={() => l.chay(() => luu({ coc, phuong_thuc: pt, hen_ngay: hen || null }))}
        >
          Lập đơn đặt hàng
        </button>
      }
    >
      <p className="mo">Đơn đặt chưa trừ tồn kho. Khi giao, mở đơn ở mục Đặt hàng rồi bấm Giao hàng, tiền cọc tự trừ. Khuyến mại tính lúc giao.</p>
      <div className="luoi2">
        <O ten="Tiền cọc">
          <OSo gt={coc} toiDa={tong} doi={datCoc} />
        </O>
        <O ten="Nhận cọc bằng">
          <select value={pt} onChange={(e) => datPt(e.target.value)}>
            {Object.entries(PHUONG_THUC).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
        <O ten="Hẹn giao ngày">
          <input type="date" value={hen} onChange={(e) => datHen(e.target.value)} />
        </O>
      </div>
      <div className="cap">
        <span>Giá trị đơn</span>
        <b>{vnd(tong)}</b>
        <span>Còn lại khi giao</span>
        <b>{vnd(tong - coc)}</b>
      </div>
    </Hop>
  );
}
