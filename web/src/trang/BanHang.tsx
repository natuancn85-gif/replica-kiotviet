import { Banknote, ChevronLeft, ChevronRight, Keyboard, LayoutGrid, LogOut, Menu, NotebookPen, Plus, Printer, Settings2, Trash2, Wallet, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { phanTram, tienDong, tinhHoaDon, tinhThanhToan } from '../../../shared/tinh.ts';
import { doiChiNhanh, gui, lay, layChiNhanh, LoiApi, PHUONG_THUC, soLe, thamSo, useTai, vnd, type Dong } from '../api.ts';
import { inPhieu, mauIn } from '../in.ts';
import { bao, baoLoi, GoiY, Hop, O, OSo, Tich, useCo, useLenh, useToi, veHang, XacNhan, type HangTim } from '../ui.tsx';
import { FormDoiTac } from './DoiTac.tsx';
import { HopCa } from './Ca.tsx';

interface DongGio { k: string; hang: string; dv: string; ma: string; ten: string; donVi: string; sl: number; gia: number; giam: number; suaGia?: boolean; ghiChu: string }
interface Khach { id: string; ten: string; sdt: string; no: number }
interface Tra { phuong_thuc: string; tai_khoan_id: string | null; so_tien: number }
interface HoaDon {
  khoa: string; so: number; dong: DongGio[]; khach: Khach | null; giam: number; giamPt: number | null; thuKhac: number; tra: Tra[]; tuNhap: boolean; ghiChu: string; bangGia: string; nguoiBan: string;
  thayCho?: { id: string; ma: string };
}
type DonVi = { don_vi_id: string; hang_hoa_id: string; don_vi: string; quy_doi: string; gia_ban: number; ton: string };

const moi = (so: number): HoaDon => ({ khoa: crypto.randomUUID(), so, dong: [], khach: null, giam: 0, giamPt: null, thuKhac: 0, tra: [{ phuong_thuc: 'tien_mat', tai_khoan_id: null, so_tien: 0 }], tuNhap: false, ghiChu: '', bangGia: '', nguoiBan: '' });
const khoaMoi = () => crypto.randomUUID().slice(0, 8);

function tinh(h: HoaDon) {
  try {
    const dong = h.dong.map((d) => ({ soLuong: d.sl, donGia: d.gia, giamGia: d.giam }));
    const hang = tinhHoaDon(dong).tienHang;
    const giam = h.giamPt !== null ? phanTram(hang, h.giamPt) : h.giam;
    return { ...tinhHoaDon(dong, giam, h.thuKhac), giam, loi: '' };
  } catch (e) {
    const tienHang = h.dong.reduce((a, d) => a + Math.max(0, tienDong(d.sl, d.gia) - d.giam), 0);
    return { dong: h.dong.map((d) => ({ thanhTien: tienDong(d.sl, d.gia) - d.giam, giamPhanBo: 0 })), tienHang, tong: 0, giam: h.giam, loi: (e as Error).message };
  }
}

/** Các mệnh giá khách hay đưa: đúng số, rồi làm tròn lên từng nấc. */
const menhGia = (tong: number) => [...new Set([tong, ...[1000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].map((m) => Math.ceil(tong / m) * m)])].filter((x) => x > 0).slice(0, 6);

export default function BanHang() {
  const toi = useToi();
  const co = useCo();
  const di = useNavigate();
  const kho = `sq.nhap.${toi.id}.${layChiNhanh()}`;
  const [ds, datDs] = useState<HoaDon[]>(() => {
    try {
      const x = JSON.parse(localStorage.getItem(kho) ?? '[]') as HoaDon[];
      if (x.length) return x;
    } catch { /* nháp hỏng thì bắt đầu lại */ }
    return [moi(1)];
  });
  const [dang, datDang] = useState(ds[0]!.khoa);
  const h = ds.find((x) => x.khoa === dang) ?? ds[0]!;
  const doi = (f: (x: HoaDon) => HoaDon, khoa = h.khoa) => datDs((a) => a.map((x) => (x.khoa === khoa ? f(x) : x)));
  useEffect(() => localStorage.setItem(kho, JSON.stringify(ds)), [ds, kho]);

  const oTim = useRef<HTMLInputElement>(null);
  const oKhach = useRef<HTMLInputElement>(null);
  const [luoi, datLuoi] = useState(() => localStorage.getItem('sq.luoi') === '1');
  const [tuIn, datTuIn] = useState(() => (localStorage.getItem('sq.tu_in') ?? (toi.thiet_lap.in_tu_dong ? '1' : '0')) === '1');
  const [menu, datMenu] = useState(false);
  const [hop, datHop] = useState<null | 'phim' | 'giam' | 'ca' | 'khach' | { loai: 'gia' | 'ghi'; k: string } | { loai: 'dong'; khoa: string }>(null);
  const [tenKhach, datTenKhach] = useState('');
  const lenh = useLenh();
  const { data: bangGia } = useTai<{ id: string; ten: string }[]>('/api/bang-gia');
  const { data: nguoi } = useTai<{ id: string; ten: string }[]>('/api/nguoi-dung/ten');
  const { data: taiKhoan } = useTai<Dong[]>('/api/tai-khoan-quy');

  // Đơn vị, giá, tồn hiện hành của hàng trong giỏ.
  const [donVi, datDonVi] = useState<DonVi[]>([]);
  const hangTrongGio = [...new Set(h.dong.map((d) => d.hang))].sort().join();
  const napDonVi = async (bg = h.bangGia, khoa = h.khoa, apGia = false) => {
    if (!hangTrongGio) return datDonVi([]);
    try {
      const r = await gui<DonVi[]>('/api/hang-hoa/don-vi', { hang: hangTrongGio.split(','), bang_gia_id: bg || null });
      datDonVi(r);
      if (apGia) doi((x) => ({ ...x, dong: x.dong.map((d) => (d.suaGia ? d : { ...d, gia: r.find((v) => v.don_vi_id === d.dv)?.gia_ban ?? d.gia })) }), khoa);
    } catch (e) {
      baoLoi(e);
    }
  };
  useEffect(() => void napDonVi(), [hangTrongGio, h.bangGia, h.khoa]);

  // Mở hóa đơn cũ để sửa hoặc sao chép: /ban-hang?sua=id | ?chep=id
  const [ts, datTs] = useSearchParams();
  useEffect(() => {
    const id = ts.get('sua') ?? ts.get('chep');
    if (!id) return;
    const laSua = !!ts.get('sua');
    datTs({}, { replace: true });
    lay(`/api/chung-tu/${id}`).then((c) => {
      const x: HoaDon = {
        ...moi(0), dong: c.dong.map((d: Dong) => ({ k: khoaMoi(), hang: d.hang_hoa_id, dv: d.don_vi_id, ma: d.ma, ten: d.ten, donVi: d.ten_don_vi, sl: Number(d.so_luong), gia: d.don_gia, giam: d.giam_gia, suaGia: true, ghiChu: d.ghi_chu })),
        khach: c.doi_tac_id ? { id: c.doi_tac_id, ten: c.doi_tac, sdt: c.doi_tac_sdt, no: c.doi_tac_no } : null, giam: c.giam_gia, thuKhac: c.phu_phi, ghiChu: c.ghi_chu, bangGia: c.bang_gia_id ?? '', nguoiBan: laSua ? c.nguoi_ban_id : '',
        ...(laSua ? { thayCho: { id: c.id, ma: c.ma }, tuNhap: true, tra: c.quy.filter((q: Dong) => q.chieu === 'thu').map((q: Dong) => ({ phuong_thuc: q.phuong_thuc, tai_khoan_id: q.tai_khoan_id, so_tien: q.so_tien })) } : {}),
      };
      if (!x.tra.length) x.tra = moi(0).tra;
      datDs((a) => {
        const con = a.filter((y) => y.dong.length || y.khach);
        return [...con, { ...x, so: Math.max(0, ...con.map((y) => y.so)) + 1 }];
      });
      datDang(x.khoa);
    }).catch(baoLoi);
  }, [ts]);

  const kq = useMemo(() => tinh(h), [h]);
  const mot = h.tra.length === 1;
  // Chưa gõ tay thì coi như khách trả đúng số.
  const tra = h.tuNhap || !mot ? h.tra : [{ ...h.tra[0]!, so_tien: kq.tong }];
  let tt = { khachDua: tra.reduce((a, t) => a + t.so_tien, 0), thua: 0, daTra: 0 };
  let loiTra = '';
  try {
    tt = tinhThanhToan(kq.tong, tra.map((t) => ({ phuongThuc: t.phuong_thuc, soTien: t.so_tien })));
  } catch (e) {
    loiTra = (e as Error).message;
  }
  const no = kq.tong - tt.daTra;

  const themHang = (r: HangTim) => {
    doi((x) => {
      const cu = x.dong.findIndex((d) => d.dv === r.don_vi_id && !d.suaGia && !d.giam && !d.ghiChu);
      if (cu >= 0) return { ...x, dong: x.dong.map((d, i) => (i === cu ? { ...d, sl: d.sl + 1 } : d)) };
      return { ...x, dong: [...x.dong, { k: khoaMoi(), hang: r.hang_hoa_id, dv: r.don_vi_id, ma: r.ma, ten: r.ten, donVi: r.don_vi, sl: 1, gia: r.gia_ban, giam: 0, ghiChu: '' }] };
    });
    oTim.current?.focus();
  };
  const suaDong = (k: string, o: Partial<DongGio>) => doi((x) => ({ ...x, dong: x.dong.map((d) => (d.k === k ? { ...d, ...o } : d)) }));
  const themTab = () => {
    const x = moi(Math.max(0, ...ds.map((y) => y.so)) + 1);
    datDs([...ds, x]);
    datDang(x.khoa);
    setTimeout(() => oTim.current?.focus());
  };
  const dongTab = (khoa: string) => {
    const con = ds.filter((x) => x.khoa !== khoa);
    const sau = con.length ? con : [moi(1)];
    datDs(sau);
    if (khoa === h.khoa) datDang(sau[sau.length - 1]!.khoa);
  };

  const phieuTam = () => ({
    loai: 'HD', ma: 'Tạm tính', doi_tac: h.khach?.ten, doi_tac_sdt: h.khach?.sdt, nguoi_tao: toi.ten, tien_hang: kq.tienHang, giam_gia: kq.giam, phu_phi: h.thuKhac, tong: kq.tong, ghi_chu: h.ghiChu,
    dong: h.dong.map((d, i) => ({ ten: d.ten, ten_don_vi: d.donVi, so_luong: d.sl, don_gia: d.gia, giam_gia: d.giam, thanh_tien: kq.dong[i]?.thanhTien, ghi_chu: d.ghiChu })),
  });

  const thanhToan = () => lenh.chay(async () => {
    if (!h.dong.length) throw new Error('Chưa có hàng nào trong hóa đơn');
    if (h.dong.some((d) => !d.sl)) throw new Error('Có dòng số lượng bằng 0');
    if (kq.loi || loiTra) throw new Error(kq.loi || loiTra);
    if (no > 0 && !h.khach) throw new Error('Khách lẻ phải trả đủ tiền. Muốn ghi nợ thì chọn khách hàng');
    const r = await gui('/api/ban-hang', {
      khoa_lap: h.khoa, khach_id: h.khach?.id ?? null, nguoi_ban_id: h.nguoiBan || null, bang_gia_id: h.bangGia || null, giam_gia: kq.giam, thu_khac: h.thuKhac, ghi_chu: h.ghiChu, thay_cho_id: h.thayCho?.id ?? null,
      thanh_toan: tra.filter((t) => t.so_tien > 0), dong: h.dong.map((d) => ({ don_vi_id: d.dv, so_luong: d.sl, don_gia: d.gia, giam_gia: d.giam, ghi_chu: d.ghiChu })),
    }).catch((e: LoiApi) => {
      if (e.ma === 0) throw new Error('Mất kết nối. Hóa đơn vẫn còn trên máy, có mạng lại thì bấm Thanh toán lần nữa, không bị ghi hai lần');
      throw e;
    });
    if (r.da_co) baoLoi(new Error(`Hóa đơn này đã được ghi từ lần bấm trước, mã ${r.ma}. Nếu bạn vừa sửa giỏ hàng, hãy mở ${r.ma} để chỉnh lại`));
    else bao(`Đã bán ${r.ma}, ${vnd(kq.tong)} đ${tt.thua ? `. Tiền thừa ${vnd(tt.thua)} đ` : ''}${no ? `. Còn nợ ${vnd(no)} đ` : ''}`);
    if (ds.length === 1) {
      const x = moi(1);
      datDs([x]);
      datDang(x.khoa);
    } else dongTab(h.khoa);
    datNapLuoi((n) => n + 1);
    if (tuIn) await inPhieu(mauIn(await lay(`/api/chung-tu/${r.id}`), toi.thiet_lap)).catch(baoLoi);
    oTim.current?.focus();
  });

  const [napLuoi, datNapLuoi] = useState(0);
  const phim = useRef<(e: KeyboardEvent) => void>(() => undefined);
  phim.current = (e) => {
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.altKey || e.metaKey) return;
    const viec: Record<string, () => void> = {
      F1: themTab, F2: () => (datTuIn(!tuIn), localStorage.setItem('sq.tu_in', tuIn ? '0' : '1'), bao(tuIn ? 'Đã tắt in tự động' : 'Đã bật in tự động')), F3: () => oTim.current?.focus(),
      F4: () => (h.khach ? doi((x) => ({ ...x, khach: null })) : undefined, setTimeout(() => oKhach.current?.focus())), F6: () => co('ban.giam_gia') && datHop('giam'),
      F8: () => document.getElementById('khach-dua')?.focus(), F9: () => void thanhToan(),
      F11: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
    };
    if (viec[e.key]) (e.preventDefault(), viec[e.key]!());
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => phim.current(e);
    window.addEventListener('keydown', f);
    oTim.current?.focus();
    return () => window.removeEventListener('keydown', f);
  }, []);

  const doiTra = (o: Partial<Tra>, i = 0) => doi((x) => ({ ...x, tuNhap: x.tuNhap || o.so_tien !== undefined, tra: x.tra.map((t, j) => (j === i ? { ...t, ...o } : t)) }));
  const dongDang = typeof hop === 'object' && hop && 'k' in hop ? h.dong.find((d) => d.k === hop.k) : undefined;

  return (
    <div className="quay">
      <header className="dau">
        <GoiY<HangTim> goiY="Tìm hàng hoặc quét mã (F3)" o={oTim} nhanh url={(q) => `/api/hang-hoa/tim?${thamSo({ q, bang_gia: h.bangGia, co: 12 })}`} ve={veHang} chon={themHang} />
        <div className="tab-hd" role="tablist" aria-label="Hóa đơn đang mở">
          {ds.map((x) => (
            <div key={x.khoa} className={x.khoa === h.khoa ? 'dang' : ''}>
              <button role="tab" aria-selected={x.khoa === h.khoa} onClick={() => datDang(x.khoa)}>{x.thayCho ? `Sửa ${x.thayCho.ma}` : `Hóa đơn ${x.so}`}</button>
              <button aria-label={`Đóng hóa đơn ${x.so}`} onClick={() => (x.dong.length ? datHop({ loai: 'dong', khoa: x.khoa }) : dongTab(x.khoa))}><X size={14} /></button>
            </div>
          ))}
          <button onClick={themTab} aria-label="Hóa đơn mới (F1)" title="Hóa đơn mới (F1)"><Plus size={18} /></button>
        </div>
        <span className="day" />
        {toi.chi_nhanh.length > 1 && <select aria-label="Chi nhánh" value={layChiNhanh()} onChange={(e) => (doiChiNhanh(e.target.value), location.reload())}>{toi.chi_nhanh.map((c) => <option key={c.id} value={c.id}>{c.ten}</option>)}</select>}
        <div className="muc">
          <button onClick={() => datMenu(!menu)} aria-expanded={menu} aria-label="Mở menu"><Menu size={20} /></button>
          {menu && (
            <div className="tha phai" onClick={() => datMenu(false)}>
              <Link to="/"><Settings2 size={16} />Trang quản lý</Link>
              <Link to="/bao-cao/cuoi-ngay"><Banknote size={16} />Báo cáo cuối ngày</Link>
              <Link to="/phieu/TH"><NotebookPen size={16} />Trả hàng</Link>
              <button onClick={() => datHop('ca')}><Wallet size={16} />Ca làm việc</button>
              <button onClick={() => datHop('phim')}><Keyboard size={16} />Phím tắt</button>
              <button onClick={() => void gui('/api/dang-xuat').then(() => (di('/dang-nhap'), location.reload()), baoLoi)}><LogOut size={16} />Đăng xuất</button>
            </div>
          )}
        </div>
      </header>

      <main className="san">
        <div className={`gio ${luoi ? 'co-luoi' : ''}`}>
          <section className="khoi ds-dong" aria-label="Giỏ hàng">
            {!h.dong.length && <div className="trong-rong"><p><b>Giỏ hàng trống</b></p>Gõ tên hàng ở ô trên cùng, hoặc quét mã vạch để bắt đầu bán.</div>}
            {h.dong.map((d, i) => {
              const dv = donVi.filter((x) => x.hang_hoa_id === d.hang);
              const u = dv.find((x) => x.don_vi_id === d.dv);
              const con = u ? Number(u.ton) / Number(u.quy_doi) : null;
              return (
                <div className="dong" key={d.k}>
                  <span className="stt mo">{i + 1}</span>
                  <div className="ten-h"><b>{d.ten}</b><div className="mo nho">{d.ma}{con !== null && <span className={con < d.sl ? 'am' : ''}> · Tồn {soLe(con)}</span>}
                    <button className="nut trong nho" style={{ minHeight: 24, padding: '0 6px' }} onClick={() => datHop({ loai: 'ghi', k: d.k })}>{d.ghiChu || 'Ghi chú'}</button></div></div>
                  <select className="dv" aria-label={`Đơn vị của ${d.ten}`} value={d.dv} onChange={(e) => {
                    const x = dv.find((y) => y.don_vi_id === e.target.value)!;
                    suaDong(d.k, { dv: x.don_vi_id, donVi: x.don_vi, gia: x.gia_ban, giam: 0, suaGia: false });
                  }}>{dv.length ? dv.map((x) => <option key={x.don_vi_id} value={x.don_vi_id}>{x.don_vi}</option>) : <option value={d.dv}>{d.donVi}</option>}</select>
                  <div className="sl">
                    <button aria-label={`Bớt ${d.ten}`} onClick={() => suaDong(d.k, { sl: Math.max(1, d.sl - 1) })}>−</button>
                    <OSo gt={d.sl} le={3} toiDa={1_000_000} doi={(sl) => suaDong(d.k, { sl })} aria-label={`Số lượng ${d.ten}`} xong={() => oTim.current?.focus()}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowUp') (e.preventDefault(), e.currentTarget.blur(), suaDong(d.k, { sl: d.sl + 1 }));
                        if (e.key === 'ArrowDown') (e.preventDefault(), e.currentTarget.blur(), suaDong(d.k, { sl: Math.max(1, d.sl - 1) }));
                      }} />
                    <button aria-label={`Thêm ${d.ten}`} onClick={() => suaDong(d.k, { sl: d.sl + 1 })}>+</button>
                  </div>
                  <button className="nut trong gia" disabled={!co('ban.giam_gia')} onClick={() => datHop({ loai: 'gia', k: d.k })} aria-label={`Giá ${d.ten}: ${vnd(d.gia)}`}>
                    <span className="so">{vnd(d.gia)}{d.giam > 0 && <><br /><span className="nho am">−{vnd(d.giam)}</span></>}</span></button>
                  <b className="so tt">{vnd(kq.dong[i]?.thanhTien)}</b>
                  <button className="nut trong xoa" aria-label={`Xóa ${d.ten}`} onClick={() => doi((x) => ({ ...x, dong: x.dong.filter((y) => y.k !== d.k) }))}><Trash2 size={16} /></button>
                </div>
              );
            })}
          </section>
          {luoi && <Luoi key={napLuoi} bangGia={h.bangGia} chon={themHang} />}
          <div className="hang-nut">
            <button className={`nut ${luoi ? 'chon' : ''}`} aria-pressed={luoi} onClick={() => (datLuoi(!luoi), localStorage.setItem('sq.luoi', luoi ? '0' : '1'))}><LayoutGrid size={16} />Lưới hàng</button>
            <Tich ten="In sau khi bán (F2)" co={tuIn} doi={(v) => (datTuIn(v), localStorage.setItem('sq.tu_in', v ? '1' : '0'))} />
            <input style={{ flex: '1 1 160px', width: 'auto' }} placeholder="Ghi chú hóa đơn" aria-label="Ghi chú hóa đơn" value={h.ghiChu} onChange={(e) => doi((x) => ({ ...x, ghiChu: e.target.value }))} />
          </div>
        </div>

        <aside className="khoi tra-tien" aria-label="Thanh toán">
          {h.khach ? (
            <div className="hang-nut" style={{ flexWrap: 'nowrap' }}><div><b>{h.khach.ten}</b><div className="mo nho">{h.khach.sdt}{h.khach.no !== 0 && <> · <span className={h.khach.no > 0 ? 'am' : ''}>{h.khach.no > 0 ? 'Đang nợ' : 'Trả trước'} {vnd(Math.abs(h.khach.no))}</span></>}</div></div>
              <button className="nut trong day" aria-label="Bỏ chọn khách" onClick={() => doi((x) => ({ ...x, khach: null }))}><X size={16} /></button></div>
          ) : (
            <GoiY<Khach> goiY="Khách lẻ. Tìm khách (F4)" o={oKhach} url={(q) => `/api/doi-tac?${thamSo({ loai: 'khach', q, co: 10 })}`} chon={(k) => (doi((x) => ({ ...x, khach: { id: k.id, ten: k.ten, sdt: k.sdt, no: k.no } })), oTim.current?.focus())}
              ve={(k) => <span><b>{k.ten}</b><br /><span className="mo nho">{k.sdt || 'Chưa có số điện thoại'}{k.no > 0 && ` · Nợ ${vnd(k.no)}`}</span></span>} them={co('khach.sua') ? (q) => (datTenKhach(q), datHop('khach')) : undefined} />
          )}
          <div className="luoi2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <O ten="Người bán"><select value={h.nguoiBan} onChange={(e) => doi((x) => ({ ...x, nguoiBan: e.target.value }))}><option value="">{toi.ten}</option>{nguoi?.filter((n) => n.id !== toi.id).map((n) => <option key={n.id} value={n.id}>{n.ten}</option>)}</select></O>
            <O ten="Bảng giá"><select value={h.bangGia} onChange={(e) => (doi((x) => ({ ...x, bangGia: e.target.value })), void napDonVi(e.target.value, h.khoa, true))}><option value="">Giá chung</option>{bangGia?.map((b) => <option key={b.id} value={b.id}>{b.ten}</option>)}</select></O>
          </div>
          <div className="cap">
            <span>Tiền hàng <span className="mo">({soLe(h.dong.reduce((a, d) => a + d.sl, 0))})</span></span><b>{vnd(kq.tienHang)}</b>
            <span>Giảm giá</span><button className="nut" disabled={!co('ban.giam_gia')} onClick={() => datHop('giam')} style={{ width: 140, justifyContent: 'flex-end' }}>{h.giamPt !== null && <span className="mo">{soLe(h.giamPt)}%</span>}{vnd(kq.giam)}</button>
            <span>Thu khác</span><OSo gt={h.thuKhac} toiDa={1e11} doi={(n) => doi((x) => ({ ...x, thuKhac: n }))} aria-label="Thu khác" />
            <b>Khách phải trả</b><span className="tong-lon" data-tong>{vnd(kq.tong)}</span>
          </div>
          {h.tra.map((t, i) => {
            const tk = taiKhoan?.filter((k) => k.loai === ({ tien_mat: 'tien_mat', chuyen_khoan: 'ngan_hang', the: 'ngan_hang', vi: 'vi' } as Dong)[t.phuong_thuc]) ?? [];
            return (
              <div key={i} className="cot" style={{ gap: 8, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <div className="pt" role="group" aria-label="Phương thức thanh toán">{Object.entries(PHUONG_THUC).map(([k, ten]) => <button key={k} className={`nut ${t.phuong_thuc === k ? 'chon' : ''}`} aria-pressed={t.phuong_thuc === k} onClick={() => doiTra({ phuong_thuc: k, tai_khoan_id: null }, i)}>{ten}</button>)}</div>
                {tk.length > 1 && <select aria-label="Tài khoản nhận" value={t.tai_khoan_id ?? ''} onChange={(e) => doiTra({ tai_khoan_id: e.target.value || null }, i)}><option value="">Tài khoản mặc định</option>{tk.map((k) => <option key={k.id} value={k.id}>{k.ten} {k.so_tai_khoan}</option>)}</select>}
                <div className="cap"><label htmlFor={i ? undefined : 'khach-dua'}>Khách đưa{!i && ' (F8)'}</label>
                  <span className="hang-nut" style={{ flexWrap: 'nowrap' }}><OSo id={i ? undefined : 'khach-dua'} aria-label="Khách đưa" gt={tra[i]!.so_tien} toiDa={1e12} doi={(n) => doiTra({ so_tien: n }, i)} />
                    {i > 0 && <button className="nut trong" aria-label="Bỏ phương thức này" onClick={() => doi((x) => ({ ...x, tra: x.tra.filter((_, j) => j !== i) }))}><X size={16} /></button>}</span></div>
              </div>
            );
          })}
          {mot && h.tra[0]!.phuong_thuc === 'tien_mat' && kq.tong > 0 && <div className="menh">{menhGia(kq.tong).map((n) => <button key={n} className="nut" onClick={() => doiTra({ so_tien: n })}>{vnd(n)}</button>)}</div>}
          <button className="nut trong" style={{ justifySelf: 'start' }} disabled={h.tra.length >= 4} onClick={() => doi((x) => ({ ...x, tuNhap: true, tra: [...tra, { phuong_thuc: x.tra.some((t) => t.phuong_thuc === 'chuyen_khoan') ? 'tien_mat' : 'chuyen_khoan', tai_khoan_id: null, so_tien: Math.max(0, no) }] }))}><Plus size={16} />Chia nhiều phương thức</button>
          <div className="cap"><b>{no > 0 ? 'Còn nợ' : 'Tiền thừa'}</b><b className={no > 0 ? 'am' : ''} data-thua>{vnd(no > 0 ? no : tt.thua)}</b></div>
          {(kq.loi || loiTra) && <p className="loi">{kq.loi || loiTra}</p>}
          {h.thayCho && <p className="the vang" style={{ whiteSpace: 'normal' }}>Đang sửa {h.thayCho.ma}. Khi thanh toán, hóa đơn cũ bị hủy và thay bằng hóa đơn này.</p>}
          <button className="nut tra" disabled={lenh.dang || !h.dong.length} onClick={thanhToan}>{lenh.dang ? 'Đang ghi hóa đơn' : 'Thanh toán (F9)'}</button>
          <button className="nut" disabled={!h.dong.length} onClick={() => void inPhieu(mauIn(phieuTam(), toi.thiet_lap, true))}><Printer size={16} />In tạm tính</button>
        </aside>
      </main>

      {hop === 'phim' && <Hop ten="Phím tắt" dong={() => datHop(null)}><table><tbody>{[['F1', 'Hóa đơn mới'], ['F2', 'Bật, tắt in sau khi bán'], ['F3', 'Tìm hàng'], ['F4', 'Tìm khách'], ['F6', 'Giảm giá hóa đơn'], ['F8', 'Nhập tiền khách đưa'], ['F9', 'Thanh toán'], ['F11', 'Toàn màn hình'], ['↑ ↓', 'Tăng, giảm số lượng ở ô số lượng'], ['Enter', 'Chọn hàng, hoặc quay về ô tìm hàng']].map(([p, v]) => <tr key={p}><td><b>{p}</b></td><td>{v}</td></tr>)}</tbody></table></Hop>}
      {hop === 'giam' && <HopGiam tien={kq.tienHang} giam={kq.giam} pt={h.giamPt} dong={() => datHop(null)} luu={(giam, giamPt) => (doi((x) => ({ ...x, giam, giamPt })), datHop(null))} />}
      {hop === 'ca' && <HopCa dong={() => datHop(null)} />}
      {hop === 'khach' && <FormDoiTac loai="khach" tenSan={tenKhach} dong={() => datHop(null)} xong={(k) => (doi((x) => ({ ...x, khach: { id: k.id, ten: k.ten, sdt: k.sdt, no: k.no } })), datHop(null))} />}
      {dongDang && typeof hop === 'object' && hop!.loai === 'gia' && <HopGia d={dongDang} dong={() => datHop(null)} luu={(gia, giam) => (suaDong(dongDang.k, { gia, giam, suaGia: true }), datHop(null))} />}
      {dongDang && typeof hop === 'object' && hop!.loai === 'ghi' && <HopGhi chu={dongDang.ghiChu} dong={() => datHop(null)} luu={(ghiChu) => (suaDong(dongDang.k, { ghiChu }), datHop(null))} themDong={() => (doi((x) => ({ ...x, dong: [...x.dong, { ...dongDang, k: khoaMoi(), sl: 1, giam: 0, ghiChu: '' }] })), datHop(null))} />}
      {typeof hop === 'object' && hop?.loai === 'dong' && <XacNhan cau="Hóa đơn này đang có hàng. Đóng lại thì mất phần đang nhập." nut="Đóng hóa đơn" dong={() => datHop(null)} lam={async () => dongTab((hop as { khoa: string }).khoa)} />}
    </div>
  );
}

function Luoi({ bangGia, chon }: { bangGia: string; chon: (r: HangTim) => void }) {
  const [trang, datTrang] = useState(1);
  const [nhom, datNhom] = useState('');
  const { data: ds } = useTai<Dong[]>('/api/nhom-hang');
  const { data, loi } = useTai<(HangTim & { tong_so: number })[]>(`/api/hang-hoa/tim?${thamSo({ co: 24, trang, nhom, bang_gia: bangGia })}`);
  const cuoi = Math.max(1, Math.ceil((data?.[0]?.tong_so ?? 0) / 24));
  return (
    <section className="khoi luoi" aria-label="Lưới hàng">
      <div className="hang-nut" style={{ marginBottom: 10 }}>
        <select aria-label="Nhóm hàng" style={{ width: 200 }} value={nhom} onChange={(e) => (datNhom(e.target.value), datTrang(1))}><option value="">Mọi nhóm hàng</option>{ds?.map((n) => <option key={n.id} value={n.id}>{n.ten}</option>)}</select>
        <span className="day hang-nut"><button className="nut" aria-label="Trang trước" disabled={trang <= 1} onClick={() => datTrang(trang - 1)}><ChevronLeft size={16} /></button>{trang}/{cuoi}<button className="nut" aria-label="Trang sau" disabled={trang >= cuoi} onClick={() => datTrang(trang + 1)}><ChevronRight size={16} /></button></span>
      </div>
      {loi && <p className="loi">{loi}</p>}
      <div className="o-hang">{data?.map((r) => <button key={r.don_vi_id} onClick={() => chon(r)}><b>{r.ten}</b><span>{vnd(r.gia_ban)} / {r.don_vi}</span>{r.loai === 'hang' && <span className={`nho ${Number(r.ton) <= 0 ? 'am' : 'mo'}`}>Tồn {soLe(Number(r.ton) / Number(r.quy_doi))}</span>}</button>)}</div>
      {data && !data.length && <div className="trong-rong">Nhóm này chưa có hàng</div>}
    </section>
  );
}

function HopGiam({ tien, giam, pt, dong, luu }: { tien: number; giam: number; pt: number | null; dong: () => void; luu: (g: number, pt: number | null) => void }) {
  const [laPt, datLaPt] = useState(pt !== null);
  const [so, dat] = useState(pt ?? giam);
  const thanh = laPt ? phanTram(tien, so) : so;
  return (
    <Hop ten="Giảm giá hóa đơn" dong={dong} duoi={<button className="nut chinh" onClick={() => luu(thanh, laPt ? so : null)}>Áp dụng</button>}>
      <div className="hang-nut" role="group" aria-label="Kiểu giảm"><button className={`nut ${laPt ? '' : 'chon'}`} aria-pressed={!laPt} onClick={() => (datLaPt(false), dat(0))}>Số tiền</button><button className={`nut ${laPt ? 'chon' : ''}`} aria-pressed={laPt} onClick={() => (datLaPt(true), dat(0))}>Phần trăm</button></div>
      <O ten={laPt ? 'Giảm (%)' : 'Giảm (đồng)'}><OSo gt={so} le={laPt ? 2 : 0} toiDa={laPt ? 100 : tien} doi={dat} xong={() => luu(thanh, laPt ? so : null)} /></O>
      <div className="cap"><span>Tiền hàng</span><b>{vnd(tien)}</b><span>Giảm</span><b>−{vnd(thanh)}</b><span>Còn lại</span><b>{vnd(tien - thanh)}</b></div>
    </Hop>
  );
}

function HopGia({ d, dong, luu }: { d: DongGio; dong: () => void; luu: (gia: number, giam: number) => void }) {
  const [gia, datGia] = useState(d.gia);
  const [giam, datGiam] = useState(d.giam);
  const [pt, datPt] = useState(0);
  const tong = tienDong(d.sl, gia);
  const ban = d.sl ? Math.round((tong - giam) / d.sl) : gia;
  const ok = giam <= tong;
  return (
    <Hop ten={d.ten} dong={dong} duoi={<button className="nut chinh" disabled={!ok} onClick={() => luu(gia, giam)}>Áp dụng</button>}>
      <O ten="Đơn giá"><OSo gt={gia} toiDa={1e10} doi={datGia} xong={() => ok && luu(gia, giam)} /></O>
      <div className="luoi2"><O ten="Giảm cả dòng (đồng)"><OSo gt={giam} toiDa={tong} doi={(n) => (datGiam(n), datPt(0))} xong={() => ok && luu(gia, giam)} /></O><O ten="Hoặc giảm (%)"><OSo gt={pt} le={2} toiDa={100} doi={(n) => (datPt(n), datGiam(phanTram(tong, n)))} xong={() => ok && luu(gia, giam)} /></O></div>
      <O ten="Hoặc gõ thẳng giá bán sau giảm"><OSo gt={ban} toiDa={gia} doi={(n) => (datGiam(tong - tienDong(d.sl, n)), datPt(0))} xong={() => ok && luu(gia, giam)} /></O>
      <div className="cap"><span>{soLe(d.sl)} {d.donVi} × {vnd(gia)}</span><b>{vnd(tong)}</b><span>Thành tiền</span><b>{vnd(tong - giam)}</b></div>
      {!ok && <p className="loi">Giảm giá lớn hơn thành tiền</p>}
    </Hop>
  );
}

function HopGhi({ chu, dong, luu, themDong }: { chu: string; dong: () => void; luu: (s: string) => void; themDong: () => void }) {
  const [s, dat] = useState(chu);
  return (
    <Hop ten="Ghi chú dòng hàng" dong={dong} duoi={<><button className="nut" onClick={themDong} style={{ marginRight: 'auto' }}>Thêm dòng cùng hàng</button><button className="nut chinh" onClick={() => luu(s.trim())}>Lưu ghi chú</button></>}>
      <O ten="Ghi chú, in ra hóa đơn"><input value={s} maxLength={500} onChange={(e) => dat(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && luu(s.trim())} /></O>
    </Hop>
  );
}
