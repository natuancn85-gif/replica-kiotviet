// Bấm vào tên người ở bất cứ phiếu nào thì mở hộp này: người đó là ai, còn làm không, đã làm những gì.
import { useState } from 'react';
import type { NguoiLam } from '../../../shared/kieu-noi.ts';
import { useTai } from '../api.ts';
import { Hop, LamMoiCtx, Tab, the } from '../ui.tsx';
import { NoiDungTk, useMucTk } from './NhanVienNoi.tsx';
import { NoiDoiTac, NoiTaiKhoan } from './Noi.tsx';

export function HopNguoi({ ma: ten, dong, daDoi }: { id: string; ma: string; dong: () => void; daDoi: () => void }) {
  const { data, loi } = useTai<NguoiLam[]>(`/api/nguoi?ten=${encodeURIComponent(ten)}`);
  const [chon, dat] = useState('');
  const n = data?.find((d) => d.id === chon) ?? data?.[0];
  return (
    <Hop rong ten={ten} dong={dong}>
      <LamMoiCtx.Provider value={daDoi}>
        {loi && <p className="loi">{loi}</p>}
        {!data && !loi && <p className="mo">Đang tải</p>}
        {data?.length === 0 && <p>Không còn tài khoản nào mang tên này. Có thể tài khoản đã đổi tên hoặc đã xóa.</p>}
        {data && data.length > 1 && (
          <>
            <p className="mo">Có {data.length} người cùng tên này. Chọn đúng người cần xem.</p>
            <Tab ds={data.map((d) => [d.id, `${d.ten}, ${d.vai_tro}${d.ten_dang_nhap ? `, ${d.ten_dang_nhap}` : ''}`])} dang={n!.id} doi={dat} />
          </>
        )}
        {n && <MotNguoi key={n.id} n={n} />}
      </LamMoiCtx.Provider>
    </Hop>
  );
}

function MotNguoi({ n }: { n: NguoiLam }) {
  const muc = useMucTk(n.id);
  const [tab, datTab] = useState(muc[0]?.[0] ?? '');
  return (
    <div className="cot">
      <p style={{ margin: 0 }}>
        {n.vai_tro} {the(n.hoat_dong ? ['Đang dùng tài khoản', 'xanh'] : ['Tài khoản đã khóa', 'do'])}
        {n.ma_nv && (
          <>
            {' '}
            Hồ sơ nhân viên: <NoiDoiTac loai="nhan_vien" ma={n.ma_nv} ten={n.ma_nv} />.
          </>
        )}
        {n.ten_dang_nhap && (
          <>
            {' '}
            Tài khoản đăng nhập: <NoiTaiKhoan ten={n.ten_dang_nhap} />.
          </>
        )}
      </p>
      {muc.length > 0 ? <Tab ds={muc} dang={tab} doi={datTab} /> : <p className="mo">Tài khoản của bạn chưa xem được việc của người này.</p>}
      {tab && <NoiDungTk key={tab} tab={tab} tk={n.id} />}
    </div>
  );
}
