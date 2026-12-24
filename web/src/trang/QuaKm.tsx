// Phần khuyến mại của màn hình bán: chương trình nào đang áp được, gợi ý hàng tặng, hàng mua kèm, voucher khách đưa.
import { Gift, Ticket, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type BacKM, duocMuaKem, duocTang, gioVN, type KhuyenMai, locKm } from '../../../shared/khuyen-mai.ts';
import type { HangTim, MonKm } from '../../../shared/kieu.ts';
import { laBanLuu, lay, soLe, thamSo, useTai, vnd } from '../api.ts';
import { Hop, O, useLenh } from '../ui.tsx';
import { type DongGio, type DonVi, dsVoucher, gioKm, type HoaDon, khoaMoi, type Phieu, type tinh } from './gio-hang.ts';

type KmQuay = KhuyenMai & { mon?: MonKm[]; dot?: { id: string; ten: string }[] };
export interface KmCuaHoaDon {
  /** Mọi chương trình áp được: đang chạy, cộng các chương trình đã áp trên hóa đơn cũ đang sửa. */
  kms: KmQuay[];
  /** Chưa biết hết các chương trình của hóa đơn này nên tiền trên màn chưa phải số cuối. `loi`: đang sửa hóa đơn cũ mà không hỏi được. */
  cho: '' | 'dang_tai' | 'loi';
  taiLai: () => void;
  /** Không hỏi được máy chủ khách này có được hưởng hay không. */
  chuaHoi: string[];
  /** Không tải được danh sách chương trình nào cả. */
  chuaTai: boolean;
}
const KHONG: KmQuay[] = [];
/** Quầy mở cả ngày: chừng này thời gian lại hỏi chủ vừa bật hay tắt chương trình nào. */
const TAI_LAI = 10 * 60_000;

/**
 * Danh sách chương trình ở quầy. Giờ xem lại mỗi nửa phút để khung giờ, ngày bắt đầu và ngày kết thúc có hiệu lực đúng lúc.
 * Sang ngày mới, để máy ngủ rồi mở lại, hay lần tải trước bị lỗi, phải dùng bản lưu trên máy thì tải lại ngay.
 */
function useDangChay() {
  const { data: vuaTai, loi, lai } = useTai<KmQuay[]>('/api/khuyen-mai/dang-chay');
  // Lần tải lại bị lỗi thì vẫn dùng danh sách của lần trước.
  const [truoc, datTruoc] = useState<KmQuay[]>();
  if (vuaTai && vuaTai !== truoc) datTruoc(vuaTai);
  const [luc, datLuc] = useState(() => Date.now());
  const lucTai = useRef(luc);
  useEffect(() => {
    const xem = () => {
      const nay = Date.now();
      datLuc(nay);
      if (!loi && !laBanLuu(vuaTai) && gioVN(nay).ngay === gioVN(lucTai.current).ngay && nay - lucTai.current < TAI_LAI) return;
      lucTai.current = nay;
      lai();
    };
    const t = setInterval(xem, 30_000);
    document.addEventListener('visibilitychange', xem);
    return () => (clearInterval(t), document.removeEventListener('visibilitychange', xem));
  }, [loi, lai, vuaTai]);
  return { data: vuaTai ?? truoc, luc, loi, lai };
}

/** Chương trình áp được cho hóa đơn đang mở. */
export function useKm(h: HoaDon, toiId: string): KmCuaHoaDon {
  const { data, luc, loi: loiChay, lai } = useDangChay();
  const rieng = data?.some((k) => k.can_khach);
  const khach = rieng ? h.khach?.id : undefined;
  const sua = h.thayCho?.id;
  const hoi = !!khach || !!sua;
  const r = useTai<{ duoc: string[]; giu: KmQuay[] }>(hoi ? `/api/khuyen-mai/cua-khach?${thamSo({ khach, sua })}` : null);
  const tra = hoi && !r.cu ? r.data : undefined;
  const doiKhach = !!h.thayCho && (h.khach?.id ?? null) !== (h.thayCho.khach ?? null);
  const nguoiBan = h.nguoiBan || toiId;
  return useMemo(() => {
    const kms = locKm(data ?? KHONG, { luc, nguoiBan, duoc: new Set(tra?.duoc) });
    // Cùng thứ tự với máy chủ: chương trình đang chạy trước, chương trình của hóa đơn cũ sau.
    const giu = doiKhach ? KHONG : (tra?.giu ?? KHONG).filter((g) => !kms.some((k) => k.id === g.id));
    const loi = r.loi || (!data && loiChay);
    const du = data && (tra || !hoi);
    return {
      kms: giu.length ? [...kms, ...giu] : kms,
      taiLai: () => (loiChay && lai(), r.loi && r.lai()),
      // Bán mới mà không hỏi được thì vẫn cho bán, có dòng báo ở dưới giỏ hàng. Sửa hóa đơn cũ thì không, vì sẽ mất phần giảm khách đã được.
      cho: du ? '' : !loi ? 'dang_tai' : sua ? 'loi' : '',
      chuaHoi: khach && r.loi ? (data ?? KHONG).filter((k) => k.can_khach).map((k) => k.ten) : [],
      chuaTai: !data && !!loiChay,
    };
  }, [data, luc, nguoiBan, tra, doiKhach, hoi, khach, r.loi, r.lai, sua, loiChay, lai]);
}

/** Thêm vào câu báo sau khi bán: khách vừa được tặng voucher nào, đợt nào đã hết mã. */
export const cauTang = (r: { voucher_tang?: { ma: string }[]; dot_het?: string[] }) =>
  `${r.voucher_tang?.length ? `. Tặng khách voucher ${r.voucher_tang.map((v) => v.ma).join(', ')}` : ''}${r.dot_het?.length ? `. Đợt ${r.dot_het.join(', ')} đã hết mã nên chưa tặng được` : ''}`;

const tenMon = (m: MonKm) => `${m.ten} (${m.don_vi})`;
function ChonMon({ mon, nhan, chon, khoa }: { mon: MonKm[]; nhan: string; chon: (m: MonKm) => void; khoa: boolean }) {
  if (mon.length <= 3)
    return mon.map((m) => (
      <button type="button" key={m.don_vi_id} className="nut" disabled={khoa} onClick={() => chon(m)}>
        {nhan} {tenMon(m)}
      </button>
    ));
  return (
    <select
      aria-label={`${nhan}: chọn món`}
      style={{ width: 'auto', maxWidth: '100%' }}
      disabled={khoa}
      value=""
      onChange={(e) => {
        const m = mon.find((x) => x.don_vi_id === e.target.value);
        if (m) chon(m);
      }}
    >
      <option value="">{nhan}: chọn món</option>
      {mon.map((m) => (
        <option key={m.don_vi_id} value={m.don_vi_id}>
          {tenMon(m)}
        </option>
      ))}
    </select>
  );
}

const cua = (km: KmQuay, bac: BacKM) => (km.mon ?? []).filter((m) => m.con_ban && bac.qua?.includes(m.don_vi_id));

/** Gợi ý dưới giỏ hàng: được tặng gì, được mua thêm gì với giá giảm, sẽ được tặng voucher nào. */
export function GoiYKm({
  h,
  km,
  donVi,
  tienHang,
  doi,
  them,
}: {
  h: HoaDon;
  km: KmCuaHoaDon;
  donVi: DonVi[];
  tienHang: number;
  doi: (f: (x: HoaDon) => HoaDon) => void;
  them: (r: HangTim) => void;
}) {
  const l = useLenh(true);
  if (!h.dong.length) return null;
  const gio = gioKm(h, donVi);
  const tang = duocTang('tang_hang', km.kms, gio, tienHang);
  const daLay = (id: string) => h.dong.filter((d) => d.quaKm?.id === id);
  const soLay = (id: string) => Math.round(daLay(id).reduce((a, d) => a + d.sl, 0) * 1000) / 1000;
  // Giỏ hàng vừa đổi nên quà đã lấy không còn đúng: máy chủ sẽ từ chối, phải báo trước.
  const thua = h.dong.filter((d) => {
    const t = d.quaKm && tang.find((x) => x.km.id === d.quaKm!.id);
    return d.quaKm && (!t?.bac.qua?.includes(d.dv) || soLay(d.quaKm.id) > t.so);
  });
  const tim = async (m: MonKm) => {
    const r = (await lay<HangTim[]>(`/api/hang-hoa/tim?${thamSo({ q: m.ma, bang_gia: h.bangGia, co: 50 })}`)).find(
      (x) => x.don_vi_id === m.don_vi_id,
    );
    if (!r) throw new Error(`${m.ten} không còn bán ở chi nhánh này`);
    return r;
  };
  const layQua = (k: KmQuay, m: MonKm, sl: number) =>
    l.chay(async () => {
      const r = await tim(m);
      doi((x) => {
        const cu = x.dong.find((d) => d.quaKm?.id === k.id && d.dv === m.don_vi_id && !d.lo?.length);
        if (cu) return { ...x, dong: x.dong.map((d) => (d === cu ? { ...d, sl: d.sl + sl } : d)) };
        const dong: DongGio = {
          k: khoaMoi(),
          hang: r.hang_hoa_id,
          dv: r.don_vi_id,
          ma: r.ma,
          ten: r.ten,
          donVi: r.don_vi,
          sl,
          gia: r.gia_ban,
          giam: 0,
          ghiChu: '',
          theoDoi: r.theo_doi,
          quyDoi: Number(r.quy_doi),
          goc: r.don_vi_goc,
          quaKm: { id: k.id, ten: k.ten },
        };
        return { ...x, dong: [...x.dong, dong] };
      });
    });
  const voucher = h.thayCho ? [] : duocTang('tang_voucher', km.kms, gio, tienHang);
  const conTang = tang
    .map((t) => ({ ...t, con: Math.round((t.so - soLay(t.km.id)) * 1000) / 1000, mon: cua(t.km, t.bac) }))
    .filter((t) => t.con > 0 && t.mon.length);
  const kem = duocMuaKem(km.kms, gio)
    .map((t) => ({ ...t, mon: cua(t.km, t.bac) }))
    .filter((t) => t.mon.length);
  if (!thua.length && !conTang.length && !kem.length && !voucher.length && !km.chuaHoi.length && !km.chuaTai) return null;
  return (
    <section className="goi-y-km" aria-label="Khuyến mại của hóa đơn">
      {conTang.map((t) => (
        <div key={t.km.id} className="hang-nut">
          <span>
            <Gift size={16} /> <b>Được tặng {soLe(t.con)} món</b> <span className="mo">{t.km.ten}</span>
          </span>
          <ChonMon mon={t.mon} nhan="Tặng" khoa={l.dang} chon={(m) => void layQua(t.km, m, t.con)} />
        </div>
      ))}
      {kem.map((t) => (
        <div key={t.km.id} className="hang-nut">
          <span>
            <Gift size={16} /> <b>Mua thêm được giảm {t.bac.kieu === 'phan_tram' ? `${soLe(t.bac.muc)}%` : `${vnd(t.bac.muc)} đ`}</b>{' '}
            <span className="mo">{t.km.ten}</span>
          </span>
          <ChonMon mon={t.mon} nhan="Thêm" khoa={l.dang} chon={(m) => void l.chay(async () => them(await tim(m)))} />
        </div>
      ))}
      {voucher.map((t) => (
        <p key={t.km.id}>
          <Ticket size={16} /> {h.khach ? 'Bán xong khách được tặng voucher' : 'Chọn khách hàng thì hóa đơn này được tặng voucher'}{' '}
          {t.km.dot?.find((d) => d.id === t.bac.dot_id)?.ten}
        </p>
      ))}
      {km.chuaTai && (
        <div className="hang-nut">
          <span className="loi">Chưa tải được danh sách khuyến mại nên hóa đơn này chưa được giảm gì.</span>
          <button type="button" className="nut" onClick={km.taiLai}>
            Tải lại
          </button>
        </div>
      )}
      {km.chuaHoi.length > 0 && (
        <p>
          Chưa kết nối được máy chủ nên chưa áp chương trình dành riêng cho một số khách: {km.chuaHoi.join(', ')}. Có mạng lại thì chọn lại khách.
        </p>
      )}
      {thua.length > 0 && (
        <div className="hang-nut">
          <span className="loi">Hóa đơn không còn đủ điều kiện nhận: {[...new Set(thua.map((d) => d.ten))].join(', ')}</span>
          <button type="button" className="nut" onClick={() => doi((x) => ({ ...x, dong: x.dong.filter((d) => !thua.some((t) => t.k === d.k)) }))}>
            Bỏ hàng tặng này
          </button>
        </div>
      )}
      {l.loi && <p className="loi">{l.loi}</p>}
    </section>
  );
}

// ---------------------------------------------------------------- voucher

/** Các voucher đã nhập, nằm trong khung tính tiền. */
export function OVoucher({ h, kq, doi, mo }: { h: HoaDon; kq: ReturnType<typeof tinh>; doi: (f: (x: HoaDon) => HoaDon) => void; mo: () => void }) {
  const ds = dsVoucher(h);
  const boMa = (ma: string) =>
    doi((x) => {
      const [voucher, ...voucherThem] = dsVoucher(x).filter((v) => v.ma !== ma);
      return { ...x, voucher, voucherThem };
    });
  return (
    <>
      <span>Voucher</span>
      {ds.length ? (
        <span className="ds-voucher">
          {kq.voucher.map((v, i) => (
            <span key={v.ma} className="hang-nut" style={{ justifyContent: 'flex-end' }}>
              <span className={`the ${v.vuong ? 'vang' : 'xanh'}`}>
                {v.ma}
                {v.vuong ? `, ${v.vuong}${ds[i]?.don_tu ? `, dùng cho hóa đơn từ ${vnd(ds[i].don_tu)}` : ''}` : `, giảm ${vnd(v.giam)}`}
              </span>
              <button type="button" className="nut trong" aria-label={ds.length > 1 ? `Bỏ voucher ${v.ma}` : 'Bỏ voucher'} onClick={() => boMa(v.ma)}>
                <X size={14} />
              </button>
            </span>
          ))}
          {ds.every((v) => v.gop) && (
            <button type="button" className="nut trong" onClick={mo}>
              Thêm voucher khác
            </button>
          )}
        </span>
      ) : (
        <button type="button" className="nut" style={{ width: 140 }} onClick={mo}>
          <Ticket size={16} />
          Nhập mã
        </button>
      )}
    </>
  );
}

export function HopVoucher({ co, khach, dong, xong }: { co: Phieu[]; khach?: string; dong: () => void; xong: (v: Phieu) => void }) {
  const [ma, dat] = useState('');
  const l = useLenh();
  const tra = () =>
    l.chay(async () => {
      const v = await lay<Phieu>(`/api/voucher/tra?${thamSo({ ma, khach })}`);
      if (co.some((x) => x.ma === v.ma)) throw new Error('Voucher này đã nhập rồi');
      if (co.length && !v.gop) throw new Error(`Voucher ${v.ma} không dùng chung với voucher khác`);
      xong(v);
    });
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
