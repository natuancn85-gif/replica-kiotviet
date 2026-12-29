// Bảng giá: xem tối đa 5 bảng cạnh nhau, gõ giá từng ô, đổi giá hàng loạt theo công thức.
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { DongGia, MaTen, NhomHang } from '../../../shared/kieu.ts';
import { gui, soLe, sua, useDanhMuc, useTai, vnd } from '../api.ts';
import { Bang, BoLoc, bao, CauLoi, type Cot, Cuon, Hop, O, OSo, OTim, useCho, useCo, useLenh, viSaoMo } from '../ui.tsx';
import { LOAI } from './ChiTietPhieu.tsx';
import { DsPhieu } from './DsNoi.tsx';
import type { NhomKhachDong } from './NhomKhach.tsx';
import { LinkNoi, NoiHang, NutHop } from './Noi.tsx';

/** Số bảng giá xem cạnh nhau nhiều nhất, như máy chủ. */
const NHIEU_NHAT = 5;
type Loc = { q: string; nhom: string; ton: string; so_gia: string; so_phep: string; so_voi: string };
interface KqCongThuc {
  so_dong: number;
  bo_qua: number;
  dong: { ten: string; don_vi: string; cu: number; moi: number }[];
  da_ghi: boolean;
}

/** Bảng này đang áp cho nhóm khách nào, và đã bán những hóa đơn nào theo nó. */
function DungBang({ b }: { b: MaTen }) {
  const co = useCo();
  const nhom = useDanhMuc<NhomKhachDong[]>('/api/nhom-khach')?.filter((n) => n.bang_gia_id === b.id);
  return (
    <p className="mo" style={{ margin: 0 }}>
      {nhom && !nhom.length && 'Chưa nhóm khách nào theo bảng này, người bán tự chọn ở quầy. '}
      {!!nhom?.length && (
        <>
          Tự áp cho nhóm khách{' '}
          {nhom.map((n, i) => (
            <span key={n.id}>
              {i > 0 && ', '}
              {co('khach.sua', 'khach.no', 'ban.tao') ? <LinkNoi toi={`/doi-tac/khach?nhom=${encodeURIComponent(n.ten)}`}>{n.ten}</LinkNoi> : n.ten}
            </span>
          ))}
          .{' '}
        </>
      )}
      {co(...LOAI.HD!.quyen) && (
        <NutHop chu="Hóa đơn đã bán theo bảng này" ten={`Hóa đơn bán theo ${b.ten}`}>
          {() => <DsPhieu loai="HD" nguoi loc={{ bang_gia: b.id, trang_thai: 'hoan_thanh' }} />}
        </NutHop>
      )}
    </p>
  );
}

export function BangGia() {
  return <Trang key={useLocation().key} />;
}
function Trang() {
  const { data: ds, lai } = useTai<MaTen[]>('/api/bang-gia');
  const nhom = useDanhMuc<NhomHang[]>('/api/nhom-hang') ?? [];
  const [id, datId] = useState(useSearchParams()[0].get('bang') ?? '');
  const [canh, datCanh] = useState<string[]>([]);
  const [q, datQ] = useState('');
  const [loc, datLoc] = useState({ nhom: '', ton: '', so_gia: '', so_phep: 'nho', so_voi: 'von' });
  const [ten, datTen] = useState<string | null>(null);
  const [doi, datDoi] = useState(false);
  const [lan, datLan] = useState(0);
  const l = useLenh();
  const von = useCo()('gia_von.xem');
  const chinh = ds?.find((b) => b.id === id) ?? ds?.[0];
  const dang = chinh?.id;
  const cho = useCho(q);
  const xem = ds?.filter((b) => b.id === dang || canh.includes(b.id)).sort((a, b) => Number(b.id === dang) - Number(a.id === dang)) ?? [];
  const con = ds?.filter((b) => !xem.includes(b)) ?? [];
  const locDu: Loc = { ...loc, q: cho };
  const chon = (k: keyof typeof loc, nhan: string, o: [string, string][]) => (
    <O ten={nhan}>
      <select value={loc[k]} onChange={(e) => datLoc({ ...loc, [k]: e.target.value })}>
        {o.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </O>
  );
  const cot: Cot<DongGia>[] = [
    { ten: 'Mã hàng', ve: (r) => <NoiHang ma={r.ma} ten={r.ma} />, csv: (r) => r.ma },
    { ten: 'Tên hàng', ve: (r) => r.ten },
    { ten: 'Đơn vị', ve: (r) => r.don_vi },
    {
      ten: 'Tồn kho',
      so: true,
      ve: (r) => (r.loai === 'dich_vu' ? '' : soLe(Number(r.ton) / Number(r.quy_doi))),
      csv: (r) => Number(r.ton) / Number(r.quy_doi),
    },
    ...(von
      ? ([
          { ten: 'Giá vốn', so: true, ve: (r) => vnd(r.gia_von), csv: (r) => Number(r.gia_von) },
          {
            ten: 'Giá nhập cuối',
            so: true,
            ve: (r) => (r.gia_nhap_cuoi ? vnd(r.gia_nhap_cuoi) : ''),
            csv: (r) => (r.gia_nhap_cuoi ? Number(r.gia_nhap_cuoi) : null),
          },
        ] satisfies Cot<DongGia>[])
      : []),
    { ten: 'Giá chung', so: true, ve: (r) => vnd(r.gia_chung), csv: (r) => r.gia_chung },
    ...xem.map(
      (b): Cot<DongGia> => ({
        ten: b.ten,
        so: true,
        csv: (r) => r.gia[b.id],
        // Vừa đổi sang bảng khác thì dòng trên màn còn là của lượt tải trước, chưa có giá bảng này. Bày ô ra lúc đó thì số gõ vào mất khi giá về.
        ve: (r) =>
          !(b.id in r.gia) ? (
            <span className="mo">Đang tải</span>
          ) : (
            <OGia
              key={`${r.gia[b.id]}`}
              nhan={`Giá ${r.ten} ${r.don_vi}${xem.length > 1 ? `, ${b.ten}` : ''}`}
              cot={b.id}
              gia={r.gia[b.id] ?? null}
              luu={async (gia) => (
                await sua(`/api/bang-gia/${b.id}/gia`, { don_vi_id: r.don_vi_id, gia }), bao(`Đã lưu giá ${r.ten}`), datLan((n) => n + 1)
              )}
            />
          ),
      }),
    ),
  ];
  return (
    <main className="trang">
      <div className="tua">
        <h1>Bảng giá</h1>
        {!!ds?.length && (
          <select aria-label="Bảng giá" style={{ width: 'auto' }} value={dang} onChange={(e) => datId(e.target.value)}>
            {ds.map((b) => (
              <option key={b.id} value={b.id}>
                {b.ten}
              </option>
            ))}
          </select>
        )}
        <OTim gt={q} doi={datQ} goiY="Tìm hàng" />
        <span className="day hang-nut">
          {dang && (
            <button type="button" className="nut" onClick={() => datDoi(true)}>
              Đổi giá hàng loạt
            </button>
          )}
          <button type="button" className="nut chinh" onClick={() => datTen('')}>
            <Plus size={16} />
            Thêm bảng giá
          </button>
        </span>
      </div>
      {ds && !ds.length && <div className="khoi trong-rong">Chưa có bảng giá nào. Thêm bảng giá, ví dụ Giá sỉ, rồi nhập giá cho từng hàng.</div>}
      {chinh && <DungBang key={chinh.id} b={chinh} />}
      {dang && (
        <div className="co-loc">
          <BoLoc>
            {chon('nhom', 'Nhóm hàng', [['', 'Tất cả'], ...nhom.map((n): [string, string] => [n.id, n.duong])])}
            {chon('ton', 'Tồn kho', [
              ['', 'Tất cả'],
              ['con', 'Còn hàng'],
              ['het', 'Hết hàng'],
              ['duoi_min', 'Dưới mức báo'],
              ['vuot_max', 'Trên mức báo'],
            ])}
            {von && (
              <>
                {chon('so_gia', 'So giá bán', [['', 'Không so'], ['chung', 'Giá chung'], ...xem.map((b): [string, string] => [b.id, b.ten])])}
                {loc.so_gia && (
                  <>
                    {chon('so_phep', 'Đang', [
                      ['nho', 'Thấp hơn'],
                      ['nho_bang', 'Thấp hơn hoặc bằng'],
                      ['bang', 'Bằng'],
                      ['lon_bang', 'Cao hơn hoặc bằng'],
                      ['lon', 'Cao hơn'],
                    ])}
                    {chon('so_voi', 'So với', [
                      ['von', 'Giá vốn'],
                      ['nhap_cuoi', 'Giá nhập cuối'],
                    ])}
                  </>
                )}
              </>
            )}
          </BoLoc>
          <div className="cot">
            <div className="hang-nut">
              {xem.slice(1).map((b) => (
                <button
                  type="button"
                  className="nut"
                  key={b.id}
                  aria-label={`Thôi xem ${b.ten}`}
                  onClick={() => {
                    datCanh(canh.filter((x) => x !== b.id));
                    if (loc.so_gia === b.id) datLoc({ ...loc, so_gia: '' });
                  }}
                >
                  {b.ten}
                  <X size={14} />
                </button>
              ))}
              {con.length > 0 && xem.length < NHIEU_NHAT && (
                <select aria-label="Xem cạnh nhau" style={{ width: 'auto' }} value="" onChange={(e) => datCanh([...canh, e.target.value])}>
                  <option value="">Xem cạnh bảng khác</option>
                  {con.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.ten}
                    </option>
                  ))}
                </select>
              )}
              <span className="mo">Để trống thì hàng đó bán theo giá chung. Gõ giá rồi bấm Enter để lưu.</span>
            </div>
            <Bang<DongGia>
              khoa="don_vi_id"
              url="/api/bang-gia/gia"
              loc={{ ...locDu, bang: xem.map((b) => b.id).join() }}
              lamMoi={lan}
              file="bang-gia"
              rong="Không có hàng nào hợp điều kiện"
              cot={cot}
            />
          </div>
        </div>
      )}
      {doi && dang && (
        <DoiHangLoat bang={xem} dau={dang} loc={locDu} von={von} dong={() => datDoi(false)} xong={() => (datDoi(false), datLan((n) => n + 1))} />
      )}
      {ten !== null && (
        <Hop
          ten="Thêm bảng giá"
          dong={() => datTen(null)}
          duoi={
            <button type="submit" form="them-bang-gia" className="nut chinh" disabled={l.dang || !ten.trim()}>
              Lưu
            </button>
          }
        >
          <form
            id="them-bang-gia"
            onSubmit={(e) => {
              e.preventDefault();
              if (ten.trim())
                void l.chay(async () => {
                  const b = await gui<{ id: string }>('/api/bang-gia', { ten });
                  datTen(null);
                  datId(b.id);
                  datCanh([]);
                  lai();
                });
            }}
          >
            <O ten="Tên bảng giá" bat>
              <input value={ten} onChange={(e) => datTen(e.target.value)} placeholder="Giá sỉ" />
            </O>
          </form>
        </Hop>
      )}
    </main>
  );
}

/** Tính lại giá của một bảng cho mọi dòng đang lọc. Xem trước rồi mới ghi. */
function DoiHangLoat({
  bang,
  dau,
  loc,
  von,
  dong,
  xong,
}: {
  bang: MaTen[];
  dau: string;
  loc: Loc;
  von: boolean;
  dong: () => void;
  xong: () => void;
}) {
  const [b, dat] = useState({ bang: dau, goc: 'chung', chieu: 1, muc: 0, kieu: 'phan_tram', tron: 1 });
  const [kq, datKq] = useState<KqCongThuc | null>(null);
  const l = useLenh(true);
  const doi = (o: Partial<typeof b>) => (dat({ ...b, ...o }), datKq(null));
  const chay = (thu: boolean) =>
    l.chay(async () => {
      const r = await gui<KqCongThuc>(`/api/bang-gia/${b.bang}/cong-thuc`, {
        thu,
        goc: b.goc,
        kieu: b.kieu,
        muc: b.chieu * b.muc,
        tron: b.tron,
        loc,
      });
      if (thu) return datKq(r);
      bao(`Đã đổi giá ${vnd(r.so_dong)} dòng`);
      xong();
    });
  const tenBang = bang.find((x) => x.id === b.bang)?.ten;
  return (
    <Hop
      ten="Đổi giá hàng loạt"
      dong={dong}
      duoi={
        <>
          <button type="button" className="nut" disabled={l.dang} onClick={() => void chay(true)}>
            Xem trước
          </button>
          <button
            type="button"
            className="nut chinh"
            disabled={l.dang || !kq?.so_dong}
            data-thieu={viSaoMo(!l.dang && (kq ? 'Không có giá nào đổi theo mức này' : 'Bấm Xem trước để biết giá nào sẽ đổi'))}
            onClick={() => void chay(false)}
          >
            {kq?.so_dong ? `Ghi ${vnd(kq.so_dong)} giá mới` : 'Ghi giá mới'}
          </button>
        </>
      }
    >
      <p className="mo sat">Áp cho mọi hàng đang lọc ở màn này, không chỉ trang đang xem.</p>
      <div className="luoi2" style={{ marginTop: 10 }}>
        <O ten="Đổi giá của">
          <select value={b.bang} onChange={(e) => doi({ bang: e.target.value })}>
            {bang.map((x) => (
              <option key={x.id} value={x.id}>
                {x.ten}
              </option>
            ))}
          </select>
        </O>
        <O ten="Tính từ">
          <select value={b.goc} onChange={(e) => doi({ goc: e.target.value })}>
            <option value="chung">Giá chung</option>
            <option value="bang">Giá đang có của {tenBang}</option>
            {von && <option value="von">Giá vốn</option>}
            {von && <option value="nhap_cuoi">Giá nhập cuối</option>}
          </select>
        </O>
        <O ten="Tăng hay giảm">
          <select value={b.chieu} onChange={(e) => doi({ chieu: Number(e.target.value) })}>
            <option value={1}>Tăng thêm</option>
            <option value={-1}>Giảm bớt</option>
          </select>
        </O>
        <O ten="Mức">
          <OSo gt={b.muc} le={b.kieu === 'tien' ? 0 : 2} toiDa={b.kieu === 'tien' ? 1e9 : b.chieu < 0 ? 100 : 1000} doi={(muc) => doi({ muc })} />
        </O>
        <O ten="Tính theo">
          <select value={b.kieu} onChange={(e) => doi({ kieu: e.target.value, muc: 0 })}>
            <option value="phan_tram">Phần trăm</option>
            <option value="tien">Số tiền, đồng</option>
          </select>
        </O>
        <O ten="Làm tròn">
          <select value={b.tron} onChange={(e) => doi({ tron: Number(e.target.value) })}>
            <option value={1}>Đến đồng</option>
            <option value={100}>Đến 100 đ</option>
            <option value={500}>Đến 500 đ</option>
            <option value={1000}>Đến 1.000 đ</option>
          </select>
        </O>
      </div>
      <CauLoi cau={l.loi} />
      {kq && (
        <>
          <p>
            Sẽ đổi giá <b>{vnd(kq.so_dong)}</b> dòng.{kq.bo_qua > 0 && ` Bỏ qua ${vnd(kq.bo_qua)} dòng vì không có giá gốc hoặc giá mới bằng 0.`}
          </p>
          {kq.dong.length > 0 && (
            <Cuon style={{ maxHeight: '36vh' }}>
              <table>
                <thead>
                  <tr>
                    <th>Hàng</th>
                    <th className="so">Đang bán</th>
                    <th className="so">Giá mới</th>
                  </tr>
                </thead>
                <tbody>
                  {kq.dong.map((d, i) => (
                    <tr key={i}>
                      <td>
                        {d.ten} <span className="mo nho">{d.don_vi}</span>
                      </td>
                      <td className="so">{vnd(d.cu)}</td>
                      <td className="so dam">{vnd(d.moi)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Cuon>
          )}
          {kq.so_dong > kq.dong.length && <p className="mo nho">Đang xem {vnd(kq.dong.length)} dòng đầu.</p>}
        </>
      )}
    </Hop>
  );
}
function OGia({ nhan, cot, gia, luu }: { nhan: string; cot: string; gia: number | null; luu: (g: number | null) => Promise<unknown> }) {
  const [g, dat] = useState<number | null>(gia);
  // Mỗi ô một khóa riêng: gõ nhanh sang dòng dưới thì giá dòng trên đang lưu không chặn giá dòng sau.
  const l = useLenh();
  const ghi = () => g !== gia && void l.chay(() => luu(g || null));
  return (
    <OSo
      gt={g}
      aria-label={nhan}
      style={{ width: 130 }}
      doi={dat}
      data-gia={cot}
      // Enter thì sang dòng dưới của cùng bảng giá; rời ô là lưu, nên không gọi lưu hai lần.
      xong={() => {
        const ds = [...document.querySelectorAll<HTMLInputElement>(`[data-gia="${cot}"]`)];
        const ke = ds[ds.indexOf(document.activeElement as HTMLInputElement) + 1];
        if (ke) ke.focus();
        else ghi();
      }}
      onBlur={ghi}
    />
  );
}
