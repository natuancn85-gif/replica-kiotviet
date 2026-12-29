// Đặt mức lương cho từng người và các mẫu lương dùng chung.
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { MucLuong } from '../../../shared/cong.ts';
import type { MaTen, MauLuong, MucCuaNguoi, NhanVien } from '../../../shared/kieu.ts';
import { bo, goi, gui, soLe, sua, useTai, vnd } from '../api.ts';
import { bao, Cuon, Hop, O, OSo, useLenh, viSaoMo, XacNhan } from '../ui.tsx';
import { LOAI_LUONG } from './Luong.tsx';
import { SoNguoi } from './NhanVienNoi.tsx';
import { LinkNoi } from './Noi.tsx';

/** Các ô tiền lương bị giấu với người không có quyền xem lương. */
export type NguoiCoMuc = MaTen & MucCuaNguoi & Pick<NhanVien, 'mau_luong_id'>;
export const coMuc = (n: NhanVien): n is NhanVien & NguoiCoMuc => n.muc_luong !== undefined;

type Khoan = { ten: string; kieu: string; so: number };
function DsKhoan({ ten, ds, doi, kieu, mau }: { ten: string; ds: Khoan[]; doi: (d: Khoan[]) => void; kieu: [string, string][]; mau: string }) {
  const s = (i: number, o: Partial<Khoan>) => doi(ds.map((d, j) => (j === i ? { ...d, ...o } : d)));
  return (
    <fieldset className="o-nhom">
      <legend>{ten}</legend>
      <div className="cot" style={{ gap: 8 }}>
        {ds.map((d, i) => (
          <div key={i} className="hang-nut">
            <input
              style={{ flex: '2 1 130px', width: 'auto' }}
              aria-label={`Tên khoản ${ten.toLowerCase()}`}
              placeholder={mau}
              value={d.ten}
              onChange={(e) => s(i, { ten: e.target.value })}
            />
            <select
              style={{ flex: '1 1 140px', width: 'auto' }}
              aria-label={`Cách tính ${d.ten}`}
              value={d.kieu}
              onChange={(e) => s(i, { kieu: e.target.value })}
            >
              {kieu.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
            <OSo style={{ flex: '1 1 100px', width: 'auto' }} aria-label={`Số tiền ${d.ten}`} gt={d.so} toiDa={1e10} doi={(so) => s(i, { so })} />
            <button type="button" className="nut nguy" aria-label={`Bỏ khoản ${d.ten}`} onClick={() => doi(ds.filter((_, j) => j !== i))}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <div>
          <button type="button" className="nut" onClick={() => doi([...ds, { ten: '', kieu: kieu[0]![0], so: 0 }])}>
            <Plus size={16} />
            Thêm khoản
          </button>
        </div>
      </div>
    </fieldset>
  );
}
interface MucNhap {
  loai_luong: string;
  muc_luong: number;
  he_so_them: number;
  hoa_hong: number;
  bang_hoa_hong_id: string;
  phu_cap: Khoan[];
  giam_tru: Khoan[];
  thuong_muc: MucLuong['thuong_muc'];
}
const MUC_MOI: MucNhap = {
  loai_luong: 'cong',
  muc_luong: 0,
  he_so_them: 150,
  hoa_hong: 0,
  bang_hoa_hong_id: '',
  phu_cap: [],
  giam_tru: [],
  thuong_muc: [],
};
const nhapMuc = (n: MucCuaNguoi): MucNhap => ({
  loai_luong: n.loai_luong,
  muc_luong: n.muc_luong,
  he_so_them: n.he_so_them,
  hoa_hong: Number(n.hoa_hong),
  bang_hoa_hong_id: n.bang_hoa_hong_id ?? '',
  phu_cap: n.phu_cap.map(({ ten, kieu, so }) => ({ ten, kieu, so })),
  giam_tru: n.giam_tru.map(({ ten, kieu, so }) => ({ ten, kieu, so })),
  thuong_muc: n.thuong_muc.map(({ tu, thuong }) => ({ tu, thuong })),
});
const guiMuc = (b: MucNhap) => ({ ...b, bang_hoa_hong_id: b.bang_hoa_hong_id || null });
const THIEU_MUC = 'Khoản phụ cấp, giảm trừ nào cũng phải có tên, bậc thưởng nào cũng phải có mức doanh thu';
const duMuc = (b: MucNhap) => [...b.phu_cap, ...b.giam_tru].every((k) => k.ten.trim()) && b.thuong_muc.every((t) => t.tu > 0);

/** Các ô của một mức lương, dùng cho cả hồ sơ lẫn mẫu lương. */
function OMuc({ b, dat }: { b: MucNhap; dat: (b: MucNhap) => void }) {
  const bang = useTai<MaTen[]>('/api/hoa-hong').data;
  return (
    <>
      <div className="luoi2">
        <O ten="Cách tính lương chính">
          <select value={b.loai_luong} onChange={(e) => dat({ ...b, loai_luong: e.target.value })}>
            {Object.entries(LOAI_LUONG).map(([k, [t]]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
        <O ten={`Tiền lương ${LOAI_LUONG[b.loai_luong]![1]}`}>
          <OSo gt={b.muc_luong} toiDa={1e10} doi={(v) => dat({ ...b, muc_luong: v })} />
        </O>
        <O ten="Lương giờ làm thêm (% lương giờ thường)">
          <OSo gt={b.he_so_them} toiDa={500} doi={(v) => dat({ ...b, he_so_them: v })} />
        </O>
        <O ten="Hoa hồng bán hàng">
          <select value={b.bang_hoa_hong_id} onChange={(e) => dat({ ...b, bang_hoa_hong_id: e.target.value })}>
            <option value="">Một mức phần trăm cho mọi hàng</option>
            {bang?.map((h) => (
              <option key={h.id} value={h.id}>
                Theo bảng: {h.ten}
              </option>
            ))}
          </select>
        </O>
        {!b.bang_hoa_hong_id && (
          <O ten="Hoa hồng (% doanh thu)">
            <OSo gt={b.hoa_hong} le={2} toiDa={100} doi={(v) => dat({ ...b, hoa_hong: v })} />
          </O>
        )}
      </div>
      {b.loai_luong === 'ca' && (
        <p className="mo">Chấm đủ công của ca là một ca. Chấm một nửa thì trả nửa ca. Chấm nhiều hơn công của ca vẫn là một ca.</p>
      )}
      <DsKhoan
        ten="Phụ cấp"
        mau="Ăn trưa"
        ds={b.phu_cap}
        doi={(phu_cap) => dat({ ...b, phu_cap })}
        kieu={[
          ['thang', 'Mỗi tháng'],
          ['cong', 'Mỗi ngày công'],
        ]}
      />
      <DsKhoan
        ten="Giảm trừ"
        mau="Đi muộn"
        ds={b.giam_tru}
        doi={(giam_tru) => dat({ ...b, giam_tru })}
        kieu={[
          ['lan_muon', 'Mỗi lần đi muộn, về sớm'],
          ['phut_muon', 'Mỗi phút muộn, sớm'],
          ['thang', 'Mỗi tháng'],
        ]}
      />
      <fieldset className="o-nhom">
        <legend>Thưởng theo doanh thu bán trong tháng</legend>
        <div className="cot" style={{ gap: 8 }}>
          {b.thuong_muc.map((t, i) => {
            const s = (o: Partial<typeof t>) => dat({ ...b, thuong_muc: b.thuong_muc.map((x, j) => (j === i ? { ...x, ...o } : x)) });
            return (
              <div key={i} className="hang-nut">
                Bán từ
                <OSo style={{ width: 130 }} aria-label="Doanh thu từ" gt={t.tu} toiDa={1e12} doi={(tu) => s({ tu })} />
                thưởng
                <OSo style={{ width: 120 }} aria-label="Tiền thưởng" gt={t.thuong} toiDa={1e10} doi={(thuong) => s({ thuong })} />
                <button
                  type="button"
                  className="nut nguy"
                  aria-label="Bỏ mức thưởng"
                  onClick={() => dat({ ...b, thuong_muc: b.thuong_muc.filter((_, j) => j !== i) })}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })}
          <div>
            <button type="button" className="nut" onClick={() => dat({ ...b, thuong_muc: [...b.thuong_muc, { tu: 0, thuong: 0 }] })}>
              <Plus size={16} />
              Thêm mức thưởng
            </button>
          </div>
          {b.thuong_muc.length > 1 && (
            <p className="mo" style={{ margin: 0 }}>
              Chỉ nhận một mức cao nhất đạt được, không cộng dồn.
            </p>
          )}
        </div>
      </fieldset>
    </>
  );
}

/** Chọn mẫu để chép vào form, hoặc lưu form thành mẫu mới. */
function MauTrongForm({ b, mau, doi }: { b: MucNhap; mau: string | null; doi: (o: { b?: MucNhap; mau: string | null }) => void }) {
  const { data, lai } = useTai<MauLuong[]>('/api/mau-luong');
  const [chon, datChon] = useState('');
  const [ten, datTen] = useState<string | null>(null);
  const l = useLenh();
  const dang = data?.find((m) => m.id === mau);
  const khac = dang && JSON.stringify(nhapMuc(dang.muc)) !== JSON.stringify(b);
  const ap = data?.find((m) => m.id === chon);
  return (
    <fieldset className="o-nhom">
      <legend>Mẫu lương</legend>
      <div className="cot" style={{ gap: 8 }}>
        <div className="hang-nut">
          <select aria-label="Chọn mẫu lương" style={{ flex: '1 1 180px', width: 'auto' }} value={chon} onChange={(e) => datChon(e.target.value)}>
            <option value="">{data?.length ? 'Chọn mẫu' : 'Chưa có mẫu nào'}</option>
            {data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.ten}
              </option>
            ))}
          </select>
          <button type="button" className="nut" disabled={!ap} onClick={() => ap && doi({ b: nhapMuc(ap.muc), mau: ap.id })}>
            Áp mẫu
          </button>
          {ten === null && (
            <button type="button" className="nut" disabled={!duMuc(b)} onClick={() => datTen('')}>
              Lưu thành mẫu
            </button>
          )}
        </div>
        {ten !== null && (
          <div className="hang-nut">
            <input
              style={{ flex: '1 1 180px', width: 'auto' }}
              aria-label="Tên mẫu lương mới"
              placeholder="Tên mẫu, ví dụ: Bán hàng ca sáng"
              maxLength={100}
              value={ten}
              onChange={(e) => datTen(e.target.value)}
            />
            <button
              type="button"
              className="nut chinh"
              disabled={l.dang || !ten.trim() || !duMuc(b)}
              data-thieu={viSaoMo(!ten.trim() && 'Ghi tên mẫu', !duMuc(b) && THIEU_MUC)}
              onClick={() =>
                l.chay(async () => {
                  const r = await gui<{ id: string }>('/api/mau-luong', { ten, muc: guiMuc(b) });
                  bao(`Đã lưu mẫu ${ten.trim()}`);
                  datTen(null);
                  lai();
                  doi({ mau: r.id });
                })
              }
            >
              Lưu mẫu
            </button>
            <button type="button" className="nut" onClick={() => datTen(null)}>
              Thôi
            </button>
          </div>
        )}
        {dang && (
          <div className="hang-nut">
            <span>
              Đang theo mẫu <b>{dang.ten}</b>
              {khac && ', có chỗ khác với mẫu'}
            </span>
            <button type="button" className="nut" onClick={() => doi({ mau: null })}>
              Bỏ theo mẫu
            </button>
          </div>
        )}
        <p className="mo sat">Áp mẫu chỉ chép số vào các ô bên dưới. Xem lại rồi bấm Lưu mức lương thì mới đổi lương.</p>
      </div>
    </fieldset>
  );
}

export function FormMuc({ n, dong, xong }: { n: NguoiCoMuc; dong: () => void; xong: () => void }) {
  const [b, dat] = useState(() => nhapMuc(n));
  const [mau, datMau] = useState(n.mau_luong_id ?? null);
  const l = useLenh();
  return (
    <Hop
      rong
      ten={`Mức lương: ${n.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !duMuc(b)}
          data-thieu={viSaoMo(!duMuc(b) && THIEU_MUC)}
          onClick={() =>
            l.chay(async () => (await sua(`/api/nhan-vien/${n.id}/muc`, { ...guiMuc(b), mau_luong_id: mau }), bao('Đã lưu mức lương'), xong()))
          }
        >
          Lưu mức lương
        </button>
      }
    >
      <MauTrongForm b={b} mau={mau} doi={(o) => (datMau(o.mau), o.b && dat(o.b))} />
      <OMuc b={b} dat={dat} />
    </Hop>
  );
}

// ---------------------------------------------------------------- danh sách mẫu lương
interface MauNhap {
  id?: string;
  ten: string;
  ghi_chu: string;
  muc: MucNhap;
  so_nguoi: number;
}
function FormMau({ cu, dong, xong }: { cu: MauNhap; dong: () => void; xong: () => void }) {
  const [b, dat] = useState(cu);
  const l = useLenh();
  return (
    <Hop
      rong
      ten={cu.id ? `Sửa mẫu ${cu.ten}` : 'Thêm mẫu lương'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.ten.trim() || !duMuc(b.muc)}
          data-thieu={viSaoMo(!duMuc(b.muc) && THIEU_MUC)}
          onClick={() =>
            l.chay(async () => {
              await goi(cu.id ? 'PUT' : 'POST', `/api/mau-luong${cu.id ? `/${cu.id}` : ''}`, { ten: b.ten, ghi_chu: b.ghi_chu, muc: guiMuc(b.muc) });
              bao(cu.so_nguoi ? `Đã lưu mẫu. Lương của ${cu.so_nguoi} người chưa đổi, bấm Áp lại nếu muốn đổi` : 'Đã lưu mẫu lương');
              xong();
            })
          }
        >
          Lưu mẫu
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Tên mẫu" bat>
          <input value={b.ten} maxLength={100} onChange={(e) => dat({ ...b, ten: e.target.value })} />
        </O>
        <O ten="Ghi chú">
          <input value={b.ghi_chu} maxLength={300} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
        </O>
      </div>
      <OMuc b={b.muc} dat={(muc) => dat({ ...b, muc })} />
    </Hop>
  );
}
const cauApLai = (m: MauLuong) =>
  `Đổi lương của ${m.so_lech} người đang làm ở chi nhánh này cho đúng mẫu ${m.ten}? Chỗ đã chỉnh riêng cho từng người sẽ mất. Lương tháng chưa chốt tính theo mức mới, tháng đã chốt không đổi.${
    m.so_noi_khac ? ` Còn ${m.so_noi_khac} người ở chi nhánh khác dùng mẫu này, phải sang chi nhánh đó bấm Áp lại.` : ''
  }`;
export function MauLuongs() {
  const { data, loi, lai } = useTai<MauLuong[]>('/api/mau-luong');
  const [b, dat] = useState<MauNhap | null>(null);
  const [ap, datAp] = useState<MauLuong | null>(null);
  const [xoa, datXoa] = useState<MauLuong | null>(null);
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        <p className="mo" style={{ margin: 0, flex: '1 1 260px' }}>
          Mức lương đặt sẵn để chép cho nhiều người. Sửa mẫu không tự đổi lương của ai, muốn đổi thì bấm Áp lại.
        </p>
        <button type="button" className="nut chinh day" onClick={() => dat({ ten: '', ghi_chu: '', muc: MUC_MOI, so_nguoi: 0 })}>
          <Plus size={16} />
          Thêm mẫu lương
        </button>
      </div>
      {loi && <p className="loi">{loi}</p>}
      <Cuon>
        <table className="the-dt nhan-2">
          <thead>
            <tr>
              <th>Tên mẫu</th>
              <th className="so">Lương chính</th>
              <th>Hoa hồng</th>
              <th className="so">Người đang dùng</th>
              <th>Ghi chú</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((m) => (
              <tr key={m.id}>
                <td className="ca-dong">
                  <b>{m.ten}</b>
                </td>
                <td className="so" data-ten="Lương chính">
                  {vnd(m.muc.muc_luong)} <span className="mo nho">{LOAI_LUONG[m.muc.loai_luong]![1]}</span>
                </td>
                <td data-ten="Hoa hồng">
                  {m.bang_hoa_hong ? <LinkNoi toi="/nhan-vien/hoa-hong">Bảng {m.bang_hoa_hong}</LinkNoi> : `${soLe(m.muc.hoa_hong)}%`}
                </td>
                <td className="so" data-ten="Người đang dùng">
                  <SoNguoi so={m.so_nguoi} ten={`Người đang dùng mẫu ${m.ten}`} dung={(n) => n.mau_luong_id === m.id && n.hoat_dong} />
                  {m.so_lech > 0 && <div className="mo nho">{m.so_lech} người khác mẫu</div>}
                </td>
                <td data-ten="Ghi chú">{m.ghi_chu}</td>
                <td className="ca-dong">
                  <span className="hang-nut mot-hang">
                    <button
                      type="button"
                      className="nut"
                      onClick={() => dat({ id: m.id, ten: m.ten, ghi_chu: m.ghi_chu, muc: nhapMuc(m.muc), so_nguoi: m.so_nguoi })}
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      className="nut"
                      disabled={!m.so_lech}
                      title={m.so_lech ? 'Áp lại cho mọi người đang dùng mẫu này' : 'Không có ai ở chi nhánh này đang khác mẫu'}
                      onClick={() => datAp(m)}
                    >
                      Áp lại
                    </button>
                    <button type="button" className="nut nguy" onClick={() => datXoa(m)}>
                      Xóa
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <div className="trong-rong">Chưa có mẫu lương nào</div>}
      </Cuon>
      {b && <FormMau cu={b} dong={() => dat(null)} xong={() => (dat(null), lai())} />}
      {ap && (
        <XacNhan
          cau={cauApLai(ap)}
          nut="Áp lại cho mọi người"
          dong={() => datAp(null)}
          lam={async () => {
            const r = await gui<{ doi: string[] }>(`/api/mau-luong/${ap.id}/ap-lai`, {});
            bao(r.doi.length ? `Đã đổi lương ${r.doi.length} người` : 'Không có ai cần đổi');
            lai();
          }}
        />
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa mẫu lương ${xoa.ten}? Lương của người đang dùng mẫu vẫn giữ nguyên.`}
          nut="Xóa mẫu"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/mau-luong/${xoa.id}`), bao('Đã xóa mẫu lương'), lai())}
        />
      )}
    </section>
  );
}
