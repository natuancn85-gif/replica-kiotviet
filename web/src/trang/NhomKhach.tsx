import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { MaTen } from '../../../shared/kieu.ts';
import { bo, gui, soLe, sua, useDanhMuc, useTai, vnd } from '../api.ts';
import { bao, Cuon, Hop, O, OSo, useLenh, XacNhan } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { KhoiNhomDieuKien } from './NhomDieuKien.tsx';
import { cachPhay, duongUuDai, LinkNoi, NoiBangGia, NoiNhomKhach } from './Noi.tsx';

export interface NhomKhachDong {
  id: string;
  ten: string;
  giam: string;
  bang_gia_id: string | null;
  bang_gia: string | null;
  mua_tu: number;
  ghi_chu: string;
  so_khach: number;
  /** Khuyến mại, đợt voucher đang chạy hoặc sắp chạy mà chỉ nhóm này được hưởng. */
  uu_dai: { loai: 'km' | 'dot'; ma: string; ten: string }[];
}
interface FormNhom {
  id?: string;
  ten: string;
  giam: number;
  bang_gia_id: string | null;
  mua_tu: number;
  ghi_chu: string;
}

/** Nhóm khách: giảm giá, bảng giá riêng, tự xếp nhóm khi mua đủ tiền. */
export function NhomKhach() {
  const { data, loi, lai } = useTai<NhomKhachDong[]>('/api/nhom-khach');
  const bg = useDanhMuc<MaTen[]>('/api/bang-gia');
  const [b, dat] = useState<FormNhom | null>(null);
  const [xoa, datXoa] = useState<NhomKhachDong | null>(null);
  const l = useLenh();
  const luu = () =>
    l.chay(async () => {
      const gt = { ten: b!.ten, giam: Number(b!.giam), bang_gia_id: b!.bang_gia_id || null, mua_tu: b!.mua_tu, ghi_chu: b!.ghi_chu };
      await (b!.id ? sua(`/api/nhom-khach/${b!.id}`, gt) : gui('/api/nhom-khach', gt));
      bao('Đã lưu nhóm khách');
      dat(null);
      lai();
    });
  return (
    <main className="trang">
      <div className="tua">
        <h1>Nhóm khách hàng</h1>
        <button type="button" className="nut chinh day" onClick={() => dat({ ten: '', giam: 0, bang_gia_id: '', mua_tu: 0, ghi_chu: '' })}>
          <Plus size={16} />
          Thêm nhóm
        </button>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Chọn khách thuộc nhóm ở màn hình bán thì mức giảm và bảng giá của nhóm tự áp dụng.
      </p>
      {loi && <p className="loi">{loi}</p>}
      <div className="khoi" style={{ padding: 0 }}>
        <Cuon>
          <table className="the-dt du-ten">
            <thead>
              <tr>
                <th>Tên nhóm</th>
                <th className="so">Giảm giá</th>
                <th>Bảng giá</th>
                <th className="so">Tự vào nhóm khi mua đủ</th>
                <th className="so">Số khách</th>
                <th>Ưu đãi riêng</th>
                <th>Ghi chú</th>
                <th>Việc</th>
              </tr>
            </thead>
            <tbody>
              {data?.map((n) => (
                <tr key={n.id}>
                  <td className="ca-dong" data-ten="Tên nhóm">
                    <b>
                      <NoiNhomKhach ten={n.ten} />
                    </b>
                  </td>
                  <td className="so" data-ten="Giảm giá">
                    {soLe(n.giam)}%
                  </td>
                  <td data-ten="Bảng giá">
                    <NoiBangGia id={n.bang_gia_id} ten={n.bang_gia ?? 'Giá chung'} />
                  </td>
                  <td className="so" data-ten="Tự vào nhóm khi mua đủ">
                    {n.mua_tu ? vnd(n.mua_tu) : 'Không tự động'}
                  </td>
                  <td className="so" data-ten="Số khách">
                    {n.so_khach ? <LinkNoi toi={`/doi-tac/khach?nhom=${encodeURIComponent(n.ten)}`}>{vnd(n.so_khach)}</LinkNoi> : 0}
                  </td>
                  <td data-ten="Ưu đãi riêng">
                    {cachPhay(
                      n.uu_dai.map((u) => (
                        <LinkNoi key={u.loai + u.ma + u.ten} toi={duongUuDai(u.loai, u)}>
                          {u.ten}
                        </LinkNoi>
                      )),
                    )}
                  </td>
                  <td data-ten="Ghi chú">
                    <CauCoMa cau={n.ghi_chu} />
                  </td>
                  <td className="ca-dong">
                    <span className="hang-nut">
                      <button type="button" className="nut" onClick={() => dat({ ...n, giam: Number(n.giam) })}>
                        Sửa
                      </button>
                      <button type="button" className="nut nguy" onClick={() => datXoa(n)}>
                        Xóa
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cuon>
        {data?.length === 0 && <p className="trong-rong">Chưa có nhóm nào. Ví dụ: Đại lý giảm 5%, Khách quen giảm 2%.</p>}
      </div>
      <KhoiNhomDieuKien />
      {b && (
        <Hop
          ten={b.id ? 'Sửa nhóm khách' : 'Thêm nhóm khách'}
          dong={() => dat(null)}
          duoi={
            <button type="button" className="nut chinh" disabled={l.dang || !b.ten.trim()} onClick={luu}>
              Lưu
            </button>
          }
        >
          <div className="luoi2">
            <O ten="Tên nhóm" bat>
              <input value={b.ten} onChange={(e) => dat({ ...b, ten: e.target.value })} />
            </O>
            <O ten="Giảm giá (%)">
              <OSo gt={b.giam} le={2} toiDa={100} doi={(giam) => dat((x) => ({ ...x!, giam }))} />
            </O>
            <O ten="Bảng giá">
              <select value={b.bang_gia_id ?? ''} onChange={(e) => dat({ ...b, bang_gia_id: e.target.value })}>
                <option value="">Giá chung</option>
                {bg?.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.ten}
                  </option>
                ))}
              </select>
            </O>
            <O ten="Tự vào nhóm khi tổng mua từ, để 0 nếu không">
              <OSo gt={b.mua_tu} toiDa={1e12} doi={(mua_tu) => dat((x) => ({ ...x!, mua_tu }))} />
            </O>
          </div>
          <O ten="Ghi chú">
            <input value={b.ghi_chu} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
          </O>
        </Hop>
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa nhóm ${xoa.ten}? Khách trong nhóm vẫn còn, chỉ không được giảm giá theo nhóm nữa.`}
          nut="Xóa nhóm"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/nhom-khach/${xoa.id}`), bao('Đã xóa'), lai())}
        />
      )}
    </main>
  );
}
