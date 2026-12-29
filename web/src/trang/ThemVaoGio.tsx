// Hai cách đưa hàng vào giỏ ngoài ô tìm: đọc từ tệp Excel, và thêm nhanh một mặt hàng chưa có trong danh mục.
import { useState } from 'react';
import type { HangTim, NhomHang } from '../../../shared/kieu.ts';
import { gui, useTai } from '../api.ts';
import { bao, Hop, O, OSo, useCo, useLenh } from '../ui.tsx';
import { COT_BAN, docBan, ghepBan, type MonVao } from './ban-excel.ts';
import { HopExcel } from './HopExcel.tsx';
import { TrungTenHang } from './OChung.tsx';

const traMa = (o: { ma?: string[]; hang?: string[] }, bangGia: string) =>
  gui<HangTim[]>('/api/ban-hang/tra-ma', { ...o, bang_gia_id: bangGia || null });

export function BanExcel({ bangGia, dong, them }: { bangGia: string; dong: () => void; them: (ds: MonVao[]) => void }) {
  const duocGiam = useCo()('ban.giam_gia');
  return (
    <HopExcel<MonVao>
      mau={{
        ten: 'mau-ban-hang',
        cot: COT_BAN,
        dong: [
          ['HH000001', '', 2, '', '', ''],
          ['', '8930000000012', 1.5, 25000, 1000, 'Giao trước'],
        ],
      }}
      mo="Mỗi dòng ghi mã hàng hoặc mã vạch và số lượng. Ghi mã hàng thì tính theo đơn vị cơ bản, ghi mã vạch thì tính theo đơn vị của mã đó. Đơn giá để trống thì lấy giá đang bán. Giảm giá là số tiền giảm của cả dòng."
      noi="giỏ"
      doc={async (o) => {
        const ds = docBan(o);
        const ma = [...new Set(ds.map((d) => (d.ma || d.vach).slice(0, 100)).filter(Boolean))];
        return ghepBan(ds, ma.length ? await traMa({ ma }, bangGia) : [], duocGiam);
      }}
      phu={(ds) => {
        const n = ds.filter((x) => x.r.theo_doi && x.r.theo_doi !== 'khong').length;
        return n > 0 && ` ${n} hàng theo lô, serial: chọn lô, serial ở từng dòng của giỏ.`;
      }}
      dong={dong}
      them={them}
    />
  );
}

/** Khách cần món chưa có trong danh mục: ghi vài ô cần nhất rồi bán luôn, thông tin khác bổ sung sau ở Hàng hóa. */
export function ThemNhanh({ ten, bangGia, dong, xong }: { ten: string; bangGia: string; dong: () => void; xong: (r: HangTim) => void }) {
  const co = useCo();
  const khaiTon = co('kho.kiem') || co('nhap.tao');
  const { data: nhom } = useTai<NhomHang[]>('/api/nhom-hang');
  const [b, dat] = useState({ ten, don_vi: 'cái', gia_ban: 0, nhom_id: '', ma_vach: '', ton_dau: 0, gia_von_dau: 0 });
  // Hàng đã ghi vào danh mục mà bước tra lại hỏng thì bấm lần nữa chỉ tra lại, không tạo hàng thứ hai.
  const [id, datId] = useState('');
  const l = useLenh();
  const thieuSl = b.gia_von_dau > 0 && !b.ton_dau;
  const luu = () =>
    l.chay(async () => {
      const hang = id || (await gui<{ id: string }>('/api/hang-hoa', { ...b, nhom_id: b.nhom_id || null })).id;
      datId(hang);
      const r = (await traMa({ hang: [hang] }, bangGia)).find((x) => x.la_goc);
      if (!r?.ban_duoc) throw new Error('Đã thêm hàng nhưng chưa đưa vào giỏ được. Hãy tìm lại hàng này ở ô tìm');
      bao(`Đã thêm ${b.ten.trim()} vào danh mục và giỏ hàng`);
      xong(r);
    });
  return (
    <Hop
      ten="Thêm nhanh hàng mới"
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={l.dang || !b.ten.trim() || !b.don_vi.trim() || thieuSl} onClick={luu}>
          Lưu và đưa vào giỏ
        </button>
      }
    >
      <O ten="Tên hàng" bat>
        <input value={b.ten} maxLength={300} onChange={(e) => dat({ ...b, ten: e.target.value })} />
      </O>
      {!id && <TrungTenHang ten={b.ten} />}
      <div className="luoi2">
        <O ten="Giá bán">
          <OSo gt={b.gia_ban} toiDa={1e10} doi={(gia_ban) => dat((x) => ({ ...x, gia_ban }))} />
        </O>
        <O ten="Đơn vị tính" bat>
          <input value={b.don_vi} maxLength={30} onChange={(e) => dat({ ...b, don_vi: e.target.value })} />
        </O>
        <O ten="Nhóm hàng">
          <select value={b.nhom_id} onChange={(e) => dat({ ...b, nhom_id: e.target.value })}>
            <option value="">Chưa có nhóm</option>
            {nhom?.map((n) => (
              <option key={n.id} value={n.id}>
                {n.duong}
              </option>
            ))}
          </select>
        </O>
        <O ten="Mã vạch">
          <input value={b.ma_vach} maxLength={60} placeholder="Đặt con trỏ ở đây rồi quét" onChange={(e) => dat({ ...b, ma_vach: e.target.value })} />
        </O>
        {khaiTon && (
          <>
            <O ten="Số lượng đang có">
              <OSo gt={b.ton_dau} le={3} toiDa={1e6} doi={(ton_dau) => dat((x) => ({ ...x, ton_dau }))} />
            </O>
            <O ten="Giá vốn">
              <OSo gt={b.gia_von_dau} toiDa={1e10} doi={(gia_von_dau) => dat((x) => ({ ...x, gia_von_dau }))} />
            </O>
          </>
        )}
      </div>
      {thieuSl && <p className="loi">Giá vốn chỉ ghi được cùng số lượng đang có. Hãy ghi số lượng, hoặc để giá vốn là 0.</p>}
    </Hop>
  );
}
